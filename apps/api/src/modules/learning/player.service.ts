import { existsSync, readFileSync, statSync } from 'node:fs';
import { openNow } from './access';
import { createRequire } from 'node:module';
import { extname, isAbsolute, join, relative, resolve } from 'node:path';
import { Injectable, NotFoundException } from '@nestjs/common';
import { contentScripts, contentVersion, loadCoursePackage, minutesFor, packageDir, packagePages, pageIdOf, prisma, videoLengths, type PackageCourse, type PackagePage, type PackageQuiz } from '@qademy/db';
import { pageSource, type PageSource } from '@qademy/ai';
import { checksOf, projectOf, type LabProject, extensionOf, formatBytes, formatDuration, hasLessonVideo, hideExpected, hideQuizAnswers, RESOURCE_FILE, RESOURCE_TYPES, SUBTITLE_FILE, uploadedVideoId, uploadedVideoUrl, VIDEO_ID, type CodeCheck, type CourseLearningState, type MarkableQuestion, type LectureSummary, type SiteLanguage, type AppOfflinePage, type AppPage, type AppPageKind } from '@qademy/shared';
import { resourcePath, subtitlesPath } from '../media/media-store';
import { BRAND_LINKS, brandFileFor } from './player-brand';
import { patchPlayerQuiz } from './player-quiz';
import { PLAYER_SEALED, sealPlayer, sealTryIt } from './player-sealed';
import { PLAYER_BRIDGE } from './player-bridge';
import { playerLanguageJs, playerLanguageTag } from './player-language';
import { PLAYER_CHECKS } from './player-checks';
import { PLAYER_VIDEO } from './player-video';

/** hls.js (Apache-2.0), for HLS streams in browsers that can't play them themselves; read once. */
let hls: string | null = null;
const hlsJs = () => (hls ??= readFileSync(createRequire(__filename).resolve('hls.js/dist/hls.min.js'), 'utf8'));

/** A file the player needs: its bytes, type and how long browsers may keep it. */
export interface PlayerFile {
  body: string | Buffer;
  contentType: string;
  cacheControl: string;
}

/** Package scripts replaced by the site: the old localStorage sign-in gate and dashboard links. */
const DROPPED_SCRIPTS = ['js/access-gate.js', 'js/dashboard-return.js', 'js/learning-record.js'];
/** Folders of a package that are served as they are. content/ is never served: content.js is built per learner. */
const STATIC_DIRS = new Set(['css', 'img', 'js']);
const TYPES: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8',
};
export const PRIVATE = 'private, no-store';
const STATIC_CACHE = 'public, max-age=3600';

/** Who is asking for a course's content: everything for an enrolled learner, otherwise only the preview pages. */
export interface ContentAccess {
  enrolled: boolean;
  free: boolean;
  previewPageIds: string[];
  completedPageIds: string[];
  /** Best recorded quiz scores by page id, so the player sends a better score kept in the browser. */
  quizBest?: Record<string, number>;
  /** The signed-in learner's id, so the player keeps quiz scores apart when several people use one browser. */
  learnerId?: string | null;
  /** Where the learner is in each page's video, so it carries on there on any device (FR-LRN-002). */
  videoPositions?: CourseLearningState['videoPositions'];
  /** Pages with a video, and what the learner has watched of those not complete yet (FR-LRN-003). */
  videoPageIds?: string[];
  watched?: CourseLearningState['watched'];
  /** Each page's length in seconds, for the contents list (FR-LRN-004). */
  durations?: Record<string, number>;
  /** What each lecture teaches, written by AI (FR-ADV-002): shown under the video of a page they may open. */
  summaries?: Record<string, LectureSummary>;
  resumePageId: string | null;
  /**
   * Quizzes are marked on the server (FR-LRN-007): the questions come without their answers and explanations, and the
   * player sends the learner's answers to be marked. Only for an enrolled learner; a preview marks in the browser.
   */
  markOnServer?: boolean;
  /** A draft's preview, for its author and reviewers: a lab's hidden checks are shown and run too (FR-LRN-011). */
  draft?: boolean;
}

const kindOf = (page: PackagePage): AppPageKind => (page.quiz ? 'quiz' : page.assignment ? 'assignment' : page.lab || page.project || typeof page.code === 'string' || checksOf(page).length ? 'lab' : 'text');
/** The id of the video uploaded to Qademy that a page shows, or null. */
const uploadedOn = (page: PackagePage) => uploadedVideoId(/<figure class="qv" [^>]*data-src="([^"]+)"/.exec(page.html ?? '')?.[1]);

/** YouTube's and Vimeo's frames get no address: the player's script gives it, once the person allows them (NFR-005). */
const OUTSIDE_FRAME = /(<iframe\b[^>]*?)\ssrc=(?="https:\/\/(?:www\.youtube-nocookie\.com\/embed|player\.vimeo\.com\/video)\/)/g;

/**
 * Serves a course package's own player (index.html, js/, css/, img/) under /api/learning/player/:slug/,
 * with the package's old browser-side gate removed and two files added:
 *  - content.js: the course for this learner. Pages they may not open are replaced by a short "locked" page,
 *    so the full lesson text, code and quiz answers never reach someone who isn't enrolled.
 *  - qademy-site.js: the bridge that reports progress to the API and talks to the /learn page around the player.
 */
@Injectable()
export class PlayerService {
  private cache = new Map<string, { version: number; course: PackageCourse }>();
  /** Worked out once for each version of a course: every page a learner opens asks (NFR-009). */
  private videoPages = new WeakMap<PackageCourse, Set<string>>();
  private checkPages = new WeakMap<PackageCourse, Map<string, CodeCheck[]>>();
  /** The package scripts changed as they are served, kept until the file changes. */
  private changed = new Map<string, { mtimeMs: number; size: number; body: string }>();

  /** The package folder of a published course, or of an unpublished one this user is enrolled in; otherwise 404. */
  async locate(slug: string, userId: string | null): Promise<{ courseId: string; slug: string; title: string; dir: string; priceMinor: number }> {
    const course = await prisma.course.findFirst({
      where: {
        slug,
        OR: [{ status: 'PUBLISHED' }, ...(userId ? [{ status: 'UNPUBLISHED' as const, enrollments: { some: { userId, ...openNow() } } }] : [])],
      },
      select: { id: true, slug: true, title: true, contentPath: true, priceMinor: true },
    });
    const dir = course?.contentPath ? packageDir(course.contentPath) : null;
    if (!course || !dir) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no course player at this address.' });
    return { courseId: course.id, slug: course.slug, title: course.title, dir, priceMinor: course.priceMinor };
  }

  /** The package's course, re-read only when its content files change. */
  private course(dir: string): PackageCourse {
    const version = contentVersion(dir);
    const hit = this.cache.get(dir);
    if (hit && hit.version === version) return hit.course;
    const course = loadCoursePackage(dir);
    this.cache.set(dir, { version, course });
    return course;
  }

  /** A page's quiz as the course's package has it, with its answers: for marking on the server (FR-LRN-007). */
  quizOf(contentPath: string | null, pageId: string): PackageQuiz | null {
    const dir = contentPath ? packageDir(contentPath) : null;
    if (!dir) return null;
    const found = packagePages(this.course(dir)).find(({ page, mi, si, pi }) => pageIdOf(page, mi, si, pi) === pageId);
    return found?.page.quiz && Array.isArray(found.page.quiz.questions) ? found.page.quiz : null;
  }

  /** The ids of the pages that show a video (FR-LRN-003), read from the course's package; quiz pages and labs with checks never count. */
  videoPageIds(contentPath: string | null): ReadonlySet<string> {
    const dir = contentPath ? packageDir(contentPath) : null;
    if (!dir) return new Set();
    const course = this.course(dir);
    let ids = this.videoPages.get(course);
    if (!ids) {
      const pages = packagePages(course).filter(({ page }) => !page.quiz && !checksOf(page).length && hasLessonVideo(page.html));
      ids = new Set(pages.map(({ page, mi, si, pi }) => pageIdOf(page, mi, si, pi)));
      this.videoPages.set(course, ids);
    }
    return ids;
  }

  /** The labs with checks (FR-LRN-011) and their checks, by page id. */
  private checkedLabs(contentPath: string | null): ReadonlyMap<string, CodeCheck[]> {
    const dir = contentPath ? packageDir(contentPath) : null;
    if (!dir) return new Map();
    const course = this.course(dir);
    let labs = this.checkPages.get(course);
    if (!labs) {
      labs = new Map(packagePages(course).flatMap(({ page, mi, si, pi }) => (checksOf(page).length ? [[pageIdOf(page, mi, si, pi), checksOf(page)] as const] : [])));
      this.checkPages.set(course, labs);
    }
    return labs;
  }

  private projectPages = new WeakMap<PackageCourse, Map<string, { title: string; html: string; project: LabProject }>>();
  /** A hands-on lab's instructions and project (FR-ADV-009), or null when the page is something else. */
  projectAt(contentPath: string | null, pageId: string): { title: string; html: string; project: LabProject } | null {
    return this.projects(contentPath).get(pageId) ?? null;
  }
  private projects(contentPath: string | null) {
    const dir = contentPath ? packageDir(contentPath) : null;
    if (!dir) return new Map<string, never>();
    const course = this.course(dir);
    let found = this.projectPages.get(course);
    if (!found) {
      found = new Map(
        packagePages(course).flatMap(({ page, mi, si, pi }) => {
          const project = projectOf(page);
          return project ? [[pageIdOf(page, mi, si, pi), { title: page.title, html: page.html ?? '', project }] as const] : [];
        }),
      );
      this.projectPages.set(course, found);
    }
    return found;
  }

  /** The pages that complete only when the learner's code passes: labs with checks, and hands-on labs. */
  checkPageIds(contentPath: string | null): { has(pageId: string): boolean } {
    const labs = this.checkedLabs(contentPath);
    const projects = this.projects(contentPath);
    return { has: (pageId) => labs.has(pageId) || projects.has(pageId) };
  }

  /** A page's checks with the output they expect, for comparing on the server; none for other pages. */
  checksFor(contentPath: string | null, pageId: string): CodeCheck[] {
    return this.checkedLabs(contentPath).get(pageId) ?? [];
  }

  /** Each page's estimated length in seconds, worked out as when a course is published: for the preview of a draft. */
  async durations(dir: string): Promise<Record<string, number>> {
    const course = this.course(dir);
    const videos = await videoLengths(prisma, course);
    return Object.fromEntries(packagePages(course).map(({ page, mi, si, pi }) => [pageIdOf(page, mi, si, pi), minutesFor(page, videos) * 60]));
  }

  /** index.html without the old gate, loading content.js and the bridge instead of the content files, its own words in `language`. */
  indexHtml(dir: string, language: SiteLanguage): PlayerFile {
    let html = readFileSync(join(dir, 'index.html'), 'utf8');
    for (const src of DROPPED_SCRIPTS) html = html.replace(new RegExp(`[ \\t]*<script src="${src}"></script>\\r?\\n?`), '');
    const scripts = contentScripts(html);
    let first = true;
    for (const src of scripts) {
      html = html.replace(new RegExp(`<script[^>]*\\ssrc="${src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*></script>\\r?\\n?`), () => {
        const out = first ? '<script src="content.js"></script>\n' : '';
        first = false;
        return out;
      });
    }
    const playerTag = '<script src="js/player.js"></script>';
    if (!scripts.length || !html.includes(playerTag)) throw new NotFoundException({ code: 'PLAYER_NOT_FOUND', message: 'This course package has no player.' });
    html = html.replace(playerTag, `${playerLanguageTag(language)}<script src="qademy-site.js"></script>\n<script src="qademy-sealed.js"></script>\n${playerTag}`);
    // Qademy's video player (FR-LRN-001) after the package's player, which renders the pages it works on.
    html = html.replace(playerTag, `${playerTag}\n<script src="qademy-video.js"></script>\n<script src="qademy-checks.js"></script>`);
    // The brand is "Qademy" (the packages still say Qademy.tech in the title and the logo's alt text).
    html = html.replace(/Qademy\.tech/g, 'Qademy');
    // The brand layer goes after the package's own stylesheet, so it wins.
    const sheet = /<link rel="stylesheet" href="css\/qademy\.css">/.exec(html);
    html = sheet ? html.replace(sheet[0], `${sheet[0]}\n${BRAND_LINKS}`) : html.replace('</head>', `${BRAND_LINKS}\n</head>`);
    return { body: html, contentType: 'text/html; charset=utf-8', cacheControl: PRIVATE };
  }

  /** content.js for this learner: the course, with pages they may not open replaced by a locked notice. */
  contentJs(dir: string, slug: string, access: ContentAccess, priceLabel: string): PlayerFile {
    const course = structuredClone(this.course(dir));
    const open = access.enrolled ? null : new Set(access.previewPageIds);
    const pages = packagePages(course);
    const locked: string[] = [];
    const times = contentsTimes(course, access.durations ?? {});
    for (const { page, mi, si, pi } of pages) {
      const id = pageIdOf(page, mi, si, pi);
      page.id = id;
      if (open && !open.has(id)) {
        locked.push(id);
        lockPage(page, slug, pages.length, access, priceLabel);
      } else {
        addDownloads(page);
        // A draft's author and reviewers see the questions; learners get them only when they start the exam.
        if (projectOf(page)) projectPage(page, slug, id, !!access.enrolled, !!access.draft);
        if (page.quiz?.proctored && !access.draft) examPage(page, slug, id, !!access.enrolled);
        // An uploaded video's own address plays nothing (NFR-002): its player asks for a signed one.
        if (typeof page.html === 'string') page.html = page.html.replace(/<source src="\/media\/videos\/[^>]*>/g, '').replace(OUTSIDE_FRAME, '$1 data-outside-src=');
        const summary = access.summaries?.[id];
        if (summary && typeof page.html === 'string') page.html = page.html.replace(AFTER_VIDEO, (video) => video + summaryHtml(summary));
        const checks = checksOf(page);
        if (checks.length) {
          // The server compares for an enrolled learner, whose hidden checks come without the output they expect. In a
          // free preview the browser compares, so a visitor gets only the checks that aren't hidden.
          page.checks = access.markOnServer ? checks.map(hideExpected) : access.draft ? checks : checks.filter((c) => !c.hidden);
          if (!access.markOnServer && !access.draft) page.moreChecks = checks.filter((c) => c.hidden).length;
        }
        if (access.markOnServer && page.quiz && Array.isArray(page.quiz.questions)) {
          page.quiz.questions = (page.quiz.questions as MarkableQuestion[]).map((q) => (q && typeof q === 'object' ? hideQuizAnswers(q) : q));
        }
      }
    }
    const site = {
      slug,
      enrolled: access.enrolled,
      free: access.free,
      locked,
      times,
      completed: access.completedPageIds,
      best: access.quizBest ?? {},
      learner: access.enrolled ? (access.learnerId ?? null) : null,
      markOnServer: !!access.markOnServer,
      resume: access.resumePageId,
      positions: access.videoPositions ?? {},
      videos: access.videoPageIds ?? [],
      watched: access.watched ?? {},
      now: Date.now(), // lets the video player date what it keeps by the server's clock
      courseUrl: `/courses/${slug}`,
    };
    const body = `window.QADEMY = ${JSON.stringify(course)};\nwindow.QADEMY_SITE = ${JSON.stringify(site)};\n`;
    return { body, contentType: TYPES['.js'], cacheControl: PRIVATE };
  }

  /**
   * A download from a page this learner may open (FR-LRN-005): every page when `openPageIds` is null (enrolled, or a
   * draft's preview), otherwise only those pages. Null when the file is on no such page, or is not stored.
   */
  resource(dir: string, file: string, openPageIds: Set<string> | null): { path: string; name: string; contentType: string } | null {
    if (!RESOURCE_FILE.test(file)) return null;
    for (const { page, mi, si, pi } of packagePages(this.course(dir))) {
      if (openPageIds && !openPageIds.has(pageIdOf(page, mi, si, pi))) continue;
      const found = resourcesOf(page).find((r) => r.file === file);
      if (!found) continue;
      const path = resourcePath(file);
      if (!existsSync(path)) return null;
      return { path, name: found.name, contentType: RESOURCE_TYPES[extensionOf(file)] ?? 'application/octet-stream' };
    }
    return null;
  }

  /** Whether an uploaded video is on a page this learner may open: any page when `openPageIds` is null, otherwise only those. */
  hasVideo(dir: string, videoId: string, openPageIds: Set<string> | null): boolean {
    if (!VIDEO_ID.test(videoId)) return false;
    const src = `data-src="${uploadedVideoUrl(videoId)}"`;
    return packagePages(this.course(dir)).some(({ page, mi, si, pi }) => (!openPageIds || openPageIds.has(pageIdOf(page, mi, si, pi))) && typeof page.html === 'string' && page.html.includes(src));
  }

  /** The stored file of uploaded subtitles (FR-ADV-008) on a page this learner may open (any page when `openPageIds` is null); null otherwise. */
  subtitles(dir: string, file: string, openPageIds: Set<string> | null): string | null {
    if (!SUBTITLE_FILE.test(file)) return null;
    const src = `src="subtitles/${file}"`;
    const on = packagePages(this.course(dir)).some(({ page, mi, si, pi }) => (!openPageIds || openPageIds.has(pageIdOf(page, mi, si, pi))) && typeof page.html === 'string' && page.html.includes(src));
    const path = subtitlesPath(file);
    return on && existsSync(path) ? path : null;
  }

  private read = new WeakMap<PackageCourse, PageSource[]>();
  /** What the AI features read of the course (FR-ADV-001 to 003): its lectures' subtitles and text, never quizzes or solutions. */
  sources(dir: string, language: string): PageSource[] {
    const course = this.course(dir);
    let pages = this.read.get(course);
    if (!pages) {
      pages = packagePages(course)
        .filter(({ page }) => !page.quiz && !page.assignment)
        .map(({ page, section, mi, si, pi }) =>
          pageSource({ pageId: pageIdOf(page, mi, si, pi), title: page.title, lesson: section.title, html: page.html ?? '' }, language, (file) => {
            const path = SUBTITLE_FILE.test(file) ? subtitlesPath(file) : null;
            return path && existsSync(path) ? readFileSync(path, 'utf8') : null;
          }),
        );
      this.read.set(course, pages);
    }
    return pages;
  }

  // ---------------------------------------------------------------------------------------- the mobile app (FR-LRN-012)

  private pageAt(dir: string, pageId: string): PackagePage | null {
    return packagePages(this.course(dir)).find(({ page, mi, si, pi }) => pageIdOf(page, mi, si, pi) === pageId)?.page ?? null;
  }

  /** The course's contents, with what the app can keep on the phone. */
  contentsForApp(dir: string): { title: string; lessons: { title: string; pages: Omit<AppPage, 'seconds' | 'completed'>[] }[] }[] {
    return this.course(dir).modules.map((m, mi) => ({
      title: m.title,
      lessons: m.sections.map((s, si) => ({
        title: s.title,
        pages: s.pages.map((page, pi) => {
          const kind = kindOf(page);
          const video = kind !== 'text' || !hasLessonVideo(page.html) ? null : uploadedOn(page) ? ('offline' as const) : ('online' as const);
          return { id: pageIdOf(page, mi, si, pi), title: page.title, kind, video, offline: kind === 'text' && video !== 'online' };
        }),
      })),
    }));
  }

  /** The uploaded video on a page, or null. */
  uploadedVideoOn(dir: string, pageId: string): string | null {
    const page = this.pageAt(dir, pageId);
    return page ? uploadedOn(page) : null;
  }

  /** A reading page to keep: its text without the video, and the video's subtitles that Qademy stores. Null for pages that need a connection. */
  offlinePage(dir: string, pageId: string): AppOfflinePage | null {
    const page = this.pageAt(dir, pageId);
    if (!page || kindOf(page) !== 'text' || (hasLessonVideo(page.html) && !uploadedOn(page))) return null;
    const html = page.html ?? '';
    const captions = [...html.matchAll(/<track kind="subtitles" src="subtitles\/([^"]+)" srclang="([^"]*)" label="([^"]*)"/g)].flatMap(([, file, lang, label]) => {
      const path = SUBTITLE_FILE.test(file) ? subtitlesPath(file) : null;
      return path && existsSync(path) ? [{ lang, label, vtt: readFileSync(path, 'utf8') }] : [];
    });
    return { id: pageId, title: page.title, html: html.replace(/<figure class="qv"[\s\S]*?<\/figure>/g, ''), captions };
  }

  bridgeJs(): PlayerFile {
    return { body: PLAYER_BRIDGE, contentType: TYPES['.js'], cacheControl: PRIVATE };
  }

  /** Qademy's own files in the player, other than content.js: the bridge, the video player and hls.js; null for others. */
  siteFile(file: string): PlayerFile | null {
    if (file === 'qademy-site.js') return this.bridgeJs();
    if (file === 'qademy-sealed.js') return { body: PLAYER_SEALED, contentType: TYPES['.js'], cacheControl: PRIVATE };
    if (file === 'qademy-video.js') return { body: PLAYER_VIDEO, contentType: TYPES['.js'], cacheControl: PRIVATE };
    if (file === 'qademy-checks.js') return { body: PLAYER_CHECKS, contentType: TYPES['.js'], cacheControl: PRIVATE };
    const words = playerLanguageJs(file); // FR-ADV-008
    if (words) return { body: words, contentType: TYPES['.js'], cacheControl: PRIVATE };
    if (file === 'qademy-hls.js') return { body: hlsJs(), contentType: TYPES['.js'], cacheControl: STATIC_CACHE };
    return null;
  }

  /** A package script with Qademy's changes made to it. */
  private changedScript(file: string, change: (source: string) => string): string {
    const { mtimeMs, size } = statSync(file);
    const known = this.changed.get(file);
    if (known && known.mtimeMs === mtimeMs && known.size === size) return known.body;
    const body = change(readFileSync(file, 'utf8'));
    this.changed.set(file, { mtimeMs, size, body });
    return body;
  }

  /** A brand file (stylesheet, logos, watermark, fonts), else a file from the package's css/, img/ or js/ folder, or 404. */
  staticFile(dir: string, path: string): PlayerFile {
    const brand = brandFileFor(path);
    if (brand) return { ...brand, cacheControl: STATIC_CACHE };
    const parts = path.split('/').filter(Boolean);
    const notFound = () => new NotFoundException({ code: 'FILE_NOT_FOUND', message: 'There is no such file in this course.' });
    if (!parts.length || !STATIC_DIRS.has(parts[0]) || parts.some((p) => p === '..' || p.includes('\\'))) throw notFound();
    const rel = parts.join('/');
    if (DROPPED_SCRIPTS.includes(rel)) throw notFound();
    const file = resolve(dir, rel);
    const inside = relative(dir, file);
    if (inside.startsWith('..') || isAbsolute(inside) || !existsSync(file) || !statSync(file).isFile()) throw notFound();
    const contentType = TYPES[extname(file).toLowerCase()];
    if (!contentType) throw notFound();
    // The package's player sends quiz answers to the server to be marked (FR-LRN-007), when the bridge says so.
    // Its Python, and the programs of "Try it" boxes, run sealed off from the site (NFR-004).
    if (rel === 'js/player.js') return { body: this.changedScript(file, (source) => sealPlayer(patchPlayerQuiz(source))), contentType, cacheControl: STATIC_CACHE };
    if (rel === 'js/try-it.js') return { body: this.changedScript(file, sealTryIt), contentType, cacheControl: STATIC_CACHE };
    return { body: readFileSync(file), contentType, cacheControl: STATIC_CACHE };
  }
}

/**
 * What the contents list says about lengths (FR-LRN-004): a label for each page, lesson and module. A video on another
 * site has no known length, so its page says "+ video" after the time for the rest, and so do the totals over it.
 */
function contentsTimes(course: PackageCourse, durations: Record<string, number>) {
  const pages: Record<string, string> = {};
  const label = (seconds: number, more: boolean) => (seconds ? formatDuration(seconds) + (more ? ' + video' : '') : '');
  const modules = course.modules.map((module, mi) => {
    let moduleSeconds = 0;
    let moduleMore = false;
    const lessons = module.sections.map((section, si) => {
      let seconds = 0;
      let more = false;
      section.pages.forEach((page, pi) => {
        const id = pageIdOf(page, mi, si, pi);
        const own = durations[id] ?? 0;
        const video = !page.quiz && hasLessonVideo(page.html) && !/\/media\/videos\/[a-f0-9]{24}\/master\.m3u8/.test(page.html ?? '');
        pages[id] = label(own, video);
        seconds += own;
        more ||= video;
      });
      moduleSeconds += seconds;
      moduleMore ||= more;
      return label(seconds, more);
    });
    return { time: label(moduleSeconds, moduleMore), lessons };
  });
  return { pages, modules };
}

/** Send subtitles to the player. The address is the same for everyone but is checked each time, so only this browser may keep them. */
export function sendSubtitles(res: { setHeader(name: string, value: string): void; sendFile(path: string): void }, path: string) {
  res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(path);
}

/** Send a lecture download as an attachment, under the name the instructor gave it. */
export function sendResource(res: { setHeader(name: string, value: string): void; sendFile(path: string): void }, r: { path: string; name: string; contentType: string }) {
  const ascii = r.name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  res.setHeader('Content-Type', r.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(r.name)}`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(r.path);
}

/** A page's downloads as the package lists them (only well-formed entries). */
function resourcesOf(page: PackagePage): { name: string; file: string; size: number }[] {
  if (!Array.isArray(page.resources)) return [];
  return (page.resources as Record<string, unknown>[]).filter((r) => typeof r?.name === 'string' && typeof r.file === 'string' && RESOURCE_FILE.test(r.file)).map((r) => ({
    name: r.name as string,
    file: r.file as string,
    size: typeof r.size === 'number' ? r.size : 0,
  }));
}

/** The video at the top of a page: Qademy's own player, or YouTube's or Vimeo's frame. */
const AFTER_VIDEO = /<figure class="qv"[\s\S]*?<\/figure>|<iframe\b[^>]*(?:youtube-nocookie\.com|player\.vimeo\.com)[^>]*><\/iframe>\s*(?:<\/div>)?/;
const summaryHtml = ({ overview, points }: LectureSummary) =>
  `<details class="qademy-summary" open><summary>Summary</summary><p>${escapeHtml(overview)}</p><ul>${points.map((p) => `<li>${escapeHtml(p)}</li>`).join('')}</ul><p class="qademy-summary-note">Written by AI from this lecture. It can have mistakes.</p></details>`;

/** List a page's downloads under its text, as links the player's own address serves (resources/<file>). */
function addDownloads(page: PackagePage) {
  const list = resourcesOf(page);
  delete page.resources;
  if (!list.length) return;
  const items = list
    .map((r) => {
      const kind = extensionOf(r.file).toUpperCase();
      return `<li><a href="resources/${r.file}" download="${escapeHtml(r.name)}">${escapeHtml(r.name)}</a> <span class="qademy-downloads-meta">${kind}, ${formatBytes(r.size)}</span></li>`;
    })
    .join('');
  page.html =
    (typeof page.html === 'string' ? page.html : '') +
    `<section class="qademy-downloads" aria-label="Downloads"><h3>Downloads</h3><ul>${items}</ul></section>`;
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** A proctored exam's page in the player (FR-ADV-005): no questions, only the way to the exam, which has a page of its own. */
function examPage(page: PackagePage, slug: string, id: string, enrolled: boolean) {
  const { minutes = 0, pass = 0, questions = [] } = page.quiz!;
  for (const key of Object.keys(page)) if (key !== 'id' && key !== 'title') delete page[key];
  page.exam = true;
  page.html =
    `<div class="callout"><div><p><b>This is a proctored exam.</b></p>` +
    `<p>${questions.length} questions · ${minutes} minutes · pass mark ${pass}%</p>` +
    `<p>You take it in full screen, on a computer with a camera. The site takes a photo every 30 seconds, and the instructor looks at the photos before a pass counts.</p>` +
    (enrolled ? `<p><a href="/learn/${escapeHtml(slug)}/exam/${escapeHtml(encodeURIComponent(id))}" target="_top">Go to the exam</a></p>` : `<p>Enrol in the course to take it.</p>`) +
    `</div></div>`;
}

/**
 * A hands-on lab's page in the player (FR-ADV-009): its instructions, and the way to the lab, which has a page of its own.
 * A draft's author and reviewers see the files here.
 */
function projectPage(page: PackagePage, slug: string, id: string, enrolled: boolean, draft: boolean) {
  const project = projectOf(page)!;
  const file = (name: string, text: string) => `<details><summary>${escapeHtml(name)}</summary><pre><code>${escapeHtml(text)}</code></pre></details>`;
  const html = page.html ?? '';
  const { resources } = page;
  for (const key of Object.keys(page)) if (key !== 'id' && key !== 'title') delete page[key];
  if (resources) page.resources = resources;
  page.project = true;
  page.html =
    html +
    `<div class="callout"><div><p><b>This is a hands-on lab.</b> You write browser tests for a small web app and run them here, with nothing to install.</p>` +
    (draft
      ? ''
      : enrolled
        ? `<p><a href="/learn/${escapeHtml(slug)}/lab/${escapeHtml(encodeURIComponent(id))}" target="_top">Open the lab</a></p>`
        : `<p>Enrol in the course to do it.</p>`) +
    `</div></div>` +
    (draft
      ? `<h3>Files</h3>${project.files.map((f) => file(f.path, f.text)).join('')}${file('Sample tests', project.solution)}` +
        (project.bugs.length ? `<h3>Planted bugs</h3><ul>${project.bugs.map((b) => `<li>${escapeHtml(b.name)} (${escapeHtml(b.file)})</li>`).join('')}</ul>` : '')
      : '');
}

/** Replace a page's content with a short notice; its title stays so the contents list still shows the whole course. */
function lockPage(page: PackagePage, slug: string, totalPages: number, access: ContentAccess, priceLabel: string) {
  const how = access.free
    ? `Enrol for free to open all ${totalPages} pages and keep track of your progress.`
    : `Buy the course (${escapeHtml(priceLabel)}) to open all ${totalPages} pages and keep track of your progress.`;
  for (const key of Object.keys(page)) if (key !== 'id' && key !== 'title') delete page[key];
  page.html =
    `<div class="callout lock-note"><div><p><b>This page is part of the full course.</b> ${how}</p>` +
    `<p><a href="/courses/${escapeHtml(slug)}" target="_top">Go to the course page</a></p></div></div>` +
    (access.previewPageIds.length ? `<p>The pages without a lock in the contents list are free to read, so you can try the course before you enrol.</p>` : '');
}
