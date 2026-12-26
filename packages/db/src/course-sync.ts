/**
 * Turning a course package into catalog rows: its counts (stats) and its modules and pages as Sections and Lectures.
 * Shared by the importer (import-courses.ts) and by the API, which publishes courses approved in the course builder.
 *
 * Sections and lectures are matched by a stable key ("<course slug>/<id in the package>"), so they are updated in place
 * (learners' progress stays attached) and rows that left the package are removed.
 */
import type { LectureType, Prisma } from '@prisma/client';
import { pageIdOf, type PackageCourse, type PackagePage } from './course-package';

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', trade: '™', hellip: '…' };
/** Visible text of an HTML fragment. */
export function textOf(html: string): string {
  return html
    .replace(/<(script|style|svg|pre)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#\d+|[a-z]+);/gi, (m, e: string) => (e.startsWith('#') ? String.fromCodePoint(Number(e.slice(1))) : (ENTITIES[e.toLowerCase()] ?? m)))
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?)])/g, '$1')
    .replace(/\(\s+/g, '(')
    .trim();
}
const words = (html: string) => textOf(html).split(' ').filter(Boolean).length;

/** The lengths of uploaded videos in seconds, by video id (FR-INS-003). */
export type VideoLengths = ReadonlyMap<string, number>;

/** The ids of the uploaded videos a page shows. */
const uploadedVideos = (page: PackagePage) => [...new Set([...(page.html ?? '').matchAll(/\/media\/videos\/([a-f0-9]{24})\/master\.m3u8/g)].map((m) => m[1]))];

/** The lengths of the uploaded videos in a package. Videos on other sites (YouTube, Vimeo, hosted files) have no known length. */
export async function videoLengths(db: Pick<Prisma.TransactionClient, 'videoAsset'>, pkg: PackageCourse): Promise<VideoLengths> {
  const ids = pkg.modules.flatMap((m) => m.sections.flatMap((s) => s.pages.flatMap(uploadedVideos)));
  if (!ids.length) return new Map();
  const rows = await db.videoAsset.findMany({ where: { id: { in: ids }, durationSeconds: { not: null } }, select: { id: true, durationSeconds: true } });
  return new Map(rows.map((r) => [r.id, r.durationSeconds!]));
}

/**
 * Estimated minutes for one page: reading at 180 words a minute, its uploaded video, and time to try code, do a lab or
 * sit a quiz.
 */
export function minutesFor(page: PackagePage, videos: VideoLengths = new Map()): number {
  if (page.quiz) return page.quiz.minutes ?? Math.max(5, (page.quiz.questions?.length ?? 0) * 1.5);
  let minutes = words(page.html ?? '') / 180;
  for (const id of uploadedVideos(page)) minutes += (videos.get(id) ?? 0) / 60;
  if (page.code !== undefined) minutes += 3;
  if (page.lab) minutes += 12;
  if (page.project) minutes += 30;
  if (page.assignment) minutes += 30;
  return Math.max(1, Math.round(minutes));
}

const lectureType = (page: PackagePage): LectureType => (page.quiz ? 'QUIZ' : page.lab || page.project || page.assignment ? 'ASSIGNMENT' : 'ARTICLE');

/**
 * The lesson videos in a package, and how many of them have subtitles in each language (FR-ADV-008), most first. Only
 * Qademy's own player shows them; YouTube and Vimeo videos count as videos, and their own subtitles aren't known.
 */
export function subtitleCounts(pkg: PackageCourse): { videos?: number; subtitles?: { lang: string; videos: number }[] } {
  let videos = 0;
  const langs = new Map<string, number>();
  for (const page of pkg.modules.flatMap((m) => m.sections.flatMap((s) => s.pages))) {
    const html = page.html ?? '';
    if (page.quiz || !(/<figure class="qv"/.test(html) || /<iframe[^>]*\ssrc="https:\/\/(?:www\.youtube-nocookie\.com\/embed|player\.vimeo\.com\/video)\//.test(html))) continue;
    videos += 1;
    const figure = /<figure class="qv"[\s\S]*?<\/figure>/.exec(html)?.[0] ?? '';
    for (const lang of new Set([...figure.matchAll(/<track [^>]*srclang="([^"]+)"/g)].map((m) => m[1]))) langs.set(lang, (langs.get(lang) ?? 0) + 1);
  }
  if (!langs.size) return {};
  return { videos, subtitles: [...langs].map(([lang, n]) => ({ lang, videos: n })).sort((a, b) => b.videos - a.videos || a.lang.localeCompare(b.lang)) };
}

/** The counts shown on the course page. `modules` counts the package's modules whose title starts with "Module" unless allModules is set. */
export function packageStats(pkg: PackageCourse, allModules = false, videos: VideoLengths = new Map()) {
  const pages = pkg.modules.flatMap((m) => m.sections.flatMap((s) => s.pages));
  const quizzes = pages.filter((p) => p.quiz);
  return {
    modules: allModules ? pkg.modules.length : pkg.modules.filter((m) => /^module\b/i.test(m.title)).length,
    pages: pages.length,
    labs: pages.filter((p) => p.lab || p.project).length,
    codePages: pages.filter((p) => p.code !== undefined).length,
    quizzes: quizzes.length,
    assignments: pages.filter((p) => p.assignment).length,
    questions: quizzes.reduce((n, p) => n + (p.quiz?.questions?.length ?? 0), 0),
    minutes: pages.reduce((n, p) => n + minutesFor(p, videos), 0),
    ...subtitleCounts(pkg),
  };
}

/**
 * Create, update or remove the course's Sections (one per package module) and Lectures (one per page), with a Quiz row
 * for each quiz page and a Resource row for each download. `previewPages` says which become free
 * previews: that many at the start, or the pages with these ids. Run inside the caller's transaction.
 */
export async function syncCurriculum(tx: Prisma.TransactionClient, args: { courseId: string; slug: string; pkg: PackageCourse; previewPages: number | ReadonlySet<string> }) {
  const { courseId, slug, pkg, previewPages } = args;
  const sectionKeys: string[] = [];
  const lectureKeys: string[] = [];
  const videos = await videoLengths(tx, pkg);
  for (const [mi, module] of pkg.modules.entries()) {
    const sectionKey = `${slug}/${module.id ?? `m${mi + 1}`}`;
    sectionKeys.push(sectionKey);
    const section = await tx.section.upsert({
      where: { sourceKey: sectionKey },
      update: { courseId, title: module.title, position: mi },
      create: { courseId, title: module.title, position: mi, sourceKey: sectionKey },
    });
    let position = 0;
    for (const [si, part] of module.sections.entries()) {
      for (const [pi, page] of part.pages.entries()) {
        const pageId = pageIdOf(page, mi, si, pi);
        const key = `${slug}/${pageId}`;
        lectureKeys.push(key);
        const fields = {
          sectionId: section.id,
          title: page.title,
          topic: part.title,
          type: lectureType(page),
          position: position++,
          durationSeconds: minutesFor(page, videos) * 60,
          isFreePreview: typeof previewPages === 'number' ? lectureKeys.length <= previewPages : previewPages.has(pageId),
        };
        const lecture = await tx.lecture.upsert({ where: { sourceKey: key }, update: fields, create: { ...fields, sourceKey: key } });
        // A quiz's pass mark, so the API can tell when a learner has passed it.
        if (page.quiz) {
          const passPct = page.quiz.pass ?? 70;
          await tx.quiz.upsert({ where: { lectureId: lecture.id }, update: { passPct }, create: { lectureId: lecture.id, passPct } });
        } else {
          await tx.quiz.deleteMany({ where: { lectureId: lecture.id } });
        }
        // An assignment's settings (FR-INS-007), so the API can take and grade the work handed in for it.
        const a = page.assignment;
        if (a) {
          const data = {
            points: a.points,
            passPct: a.pass,
            acceptsText: a.accepts.text,
            acceptsLink: a.accepts.link,
            acceptsFiles: a.accepts.files,
            reviewer: a.reviewer,
            peerReviews: a.peerReviews,
            rubricHtml: a.rubricHtml ?? null,
          };
          await tx.assignment.upsert({ where: { lectureId: lecture.id }, update: data, create: { lectureId: lecture.id, ...data } });
        } else {
          await tx.assignment.deleteMany({ where: { lectureId: lecture.id } });
        }
        // Its downloads (FR-LRN-005), as the package lists them: replaced as a whole, the files themselves stay stored.
        await tx.resource.deleteMany({ where: { lectureId: lecture.id } });
        const resources = Array.isArray(page.resources) ? (page.resources as { name?: unknown; file?: unknown; size?: unknown }[]) : [];
        const rows = resources
          .filter((r) => typeof r?.file === 'string' && typeof r.name === 'string')
          .map((r) => ({ lectureId: lecture.id, name: r.name as string, fileKey: r.file as string, sizeBytes: typeof r.size === 'number' ? r.size : 0 }));
        if (rows.length) await tx.resource.createMany({ data: rows });
      }
    }
  }
  // Remove what is no longer in the package.
  await tx.lecture.deleteMany({ where: { section: { courseId }, OR: [{ sourceKey: null }, { sourceKey: { notIn: lectureKeys } }] } });
  await tx.section.deleteMany({ where: { courseId, OR: [{ sourceKey: null }, { sourceKey: { notIn: sectionKeys } }] } });
}
