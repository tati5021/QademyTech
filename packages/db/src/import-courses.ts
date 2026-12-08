/**
 * Import published course packages (Qademy Lesson Player format) into the catalog.
 *
 *   npm run import:courses -w @qademy/db                 uses COURSES_DIR from .env
 *   npm run import:courses -w @qademy/db -- <folder>     or a folder given here
 *
 * The catalog file (catalog/programming-languages.json) lists which package folders to import, with the details the
 * packages don't hold (slug, subcategory, level, subtitle, prerequisites, price). Everything else comes from the
 * package: its title; its description, outcomes and "Before you start" note from the welcome pages; and its modules
 * and pages, which become the course's sections and lectures.
 *
 * Re-running is safe: courses are matched by slug and sections/lectures by a stable key ("<slug>/<id in the package>"),
 * so rows are updated in place (progress stays attached) and rows that left the package are removed.
 *
 * Packages are JavaScript that registers the course in window.QADEMY. Their content files are run in a separate
 * vm context with no require, process or file access. They are our own course files; vm is not a security boundary,
 * so never point this at packages from an untrusted source.
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import vm from 'node:vm';
import type { CourseLevel, LectureType, Prisma } from '@prisma/client';
import { prisma } from './index';

// ------------------------------------------------------------------------------------------------ catalog file

interface CatalogEntry {
  slug: string;
  subcategory: string;
  level: CourseLevel;
  position: number;
  subtitle: string;
  prerequisites?: string[];
  priceMinor?: number;
  /** Old slugs of this course: an existing course under one of them is moved to `slug`, keeping its rows. */
  formerSlugs?: string[];
}
interface CatalogFile {
  category: { name: string; slug: string };
  subcategories: { name: string; slug: string }[];
  instructor: { email: string; name: string; headline: string; bio: string };
  defaults: { priceMinor: number; currency: string; requirements: string[] };
  courses: Record<string, CatalogEntry>;
}

// ------------------------------------------------------------------------------------------------ package format

interface PackagePage {
  id?: string;
  title: string;
  html?: string;
  code?: unknown;
  lab?: boolean;
  type?: string;
  quiz?: { kind?: string; minutes?: number; questions?: unknown[] };
}
interface PackageModule {
  id?: string;
  title: string;
  sections: { title: string; pages: PackagePage[] }[];
}
interface PackageCourse {
  title: string;
  language?: string;
  modules: PackageModule[];
}

/** Run a package's content files (in index.html order) in an empty context and return its window.QADEMY. */
function loadPackage(dir: string): PackageCourse {
  const index = readFileSync(join(dir, 'index.html'), 'utf8');
  const files = [...index.matchAll(/<script[^>]*\ssrc="(content\/[^"]+\.js)"/g)].map((m) => m[1]);
  if (!files.length) throw new Error('index.html loads no content/*.js files');
  const context: Record<string, unknown> = { console: { log() {}, warn() {}, error() {} } };
  context.window = context;
  vm.createContext(context);
  for (const file of files) vm.runInContext(readFileSync(join(dir, file), 'utf8'), context, { filename: file, timeout: 5000 });
  const course = context.QADEMY as PackageCourse | undefined;
  if (!course?.title || !Array.isArray(course.modules)) throw new Error('the content files did not define window.QADEMY with a title and modules');
  return course;
}

// ------------------------------------------------------------------------------------------------ text helpers

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', trade: '™', hellip: '…' };
/** Visible text of an HTML fragment. */
function textOf(html: string): string {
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
const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The welcome page's opening paragraphs (before its first heading or table), as plain text. */
function description(welcomeHtml: string): string {
  const intro = welcomeHtml.split(/<h2|<table|<div class="callout/i)[0];
  return [...intro.matchAll(/<p>([\s\S]*?)<\/p>/gi)].map((m) => textOf(m[1])).filter(Boolean).join('\n\n');
}

/** "You will learn" rows of the welcome page's course map table, as "Module name: topics" (the final test row is skipped). */
function outcomes(welcomeHtml: string): string[] {
  const table = /<table>([\s\S]*?)<\/table>/i.exec(welcomeHtml)?.[1];
  if (!table) return [];
  const rows = [...table.matchAll(/<tr>([\s\S]*?)<\/tr>/gi)].map((r) => [...r[1].matchAll(/<t[dh]>([\s\S]*?)<\/t[dh]>/gi)].map((c) => textOf(c[1])));
  return rows
    .filter((r) => r.length >= 2 && /^\d/.test(r[0]))
    .map(([module, topics]) => `${module.replace(/^\d+\s*/, '')}: ${upperFirst(topics)}`);
}

/** The text of a "Before you start" note on the first pages, if there is one. */
function beforeYouStart(pages: PackagePage[]): string | undefined {
  for (const page of pages) {
    const m = /Before you start\s*<\/b>([\s\S]*?)<\/div>/i.exec(page.html ?? '') ?? /<h[23]>\s*Before you start\s*<\/h[23]>\s*<p>([\s\S]*?)<\/p>/i.exec(page.html ?? '');
    if (m) return textOf(m[1]);
  }
  return undefined;
}

// ------------------------------------------------------------------------------------------------ study time

/** Estimated minutes for one page: reading at 180 words a minute, plus time to try code, do a lab or sit a quiz. */
function minutesFor(page: PackagePage): number {
  if (page.quiz) return page.quiz.minutes ?? Math.max(5, (page.quiz.questions?.length ?? 0) * 1.5);
  let minutes = words(page.html ?? '') / 180;
  if (page.code !== undefined) minutes += 3;
  if (page.lab) minutes += 12;
  return Math.max(1, Math.round(minutes));
}

const lectureType = (page: PackagePage): LectureType => (page.quiz ? 'QUIZ' : page.lab ? 'ASSIGNMENT' : 'ARTICLE');

/** Newest modification time of any file in the package's content folder. */
function contentUpdatedAt(dir: string): Date {
  const contentDir = join(dir, 'content');
  let newest = statSync(join(dir, 'index.html')).mtimeMs;
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      const st = statSync(p);
      if (st.isDirectory()) walk(p);
      else newest = Math.max(newest, st.mtimeMs);
    }
  };
  if (existsSync(contentDir)) walk(contentDir);
  return new Date(Math.round(newest));
}

// ------------------------------------------------------------------------------------------------ import

interface Prepared {
  path: string;
  entry: CatalogEntry;
  pkg: PackageCourse;
  updatedAt: Date;
}

async function main() {
  const root = resolve(process.argv[2] ?? process.env.COURSES_DIR ?? '');
  if (!process.argv[2] && !process.env.COURSES_DIR) {
    throw new Error('Give the courses folder: set COURSES_DIR in .env, or run npm run import:courses -w @qademy/db -- <folder>');
  }
  if (!existsSync(root)) throw new Error(`Courses folder not found: ${root}`);
  const catalog = JSON.parse(readFileSync(join(__dirname, '..', 'catalog', 'programming-languages.json'), 'utf8')) as CatalogFile;

  // Read every package first, so one broken package stops the import before anything is written.
  const prepared: Prepared[] = [];
  const problems: string[] = [];
  for (const [path, entry] of Object.entries(catalog.courses)) {
    const dir = join(root, path);
    if (!existsSync(join(dir, 'index.html'))) {
      problems.push(`${path}: no index.html in ${dir}`);
      continue;
    }
    try {
      prepared.push({ path, entry, pkg: loadPackage(dir), updatedAt: contentUpdatedAt(dir) });
    } catch (err) {
      problems.push(`${path}: ${(err as Error).message}`);
    }
  }
  if (problems.length) throw new Error(`Nothing was imported. Fix these packages first:\n  ${problems.join('\n  ')}`);
  const titleOf = new Map(prepared.map((p) => [p.entry.slug, p.pkg.title]));
  for (const p of prepared) {
    for (const pre of p.entry.prerequisites ?? []) if (!titleOf.has(pre)) throw new Error(`${p.path}: prerequisite "${pre}" is not in the catalog file`);
  }

  // Categories: one top-level category with a subcategory per language.
  const top = await prisma.category.upsert({
    where: { slug: catalog.category.slug },
    update: { name: catalog.category.name },
    create: { name: catalog.category.name, slug: catalog.category.slug },
  });
  const subIds = new Map<string, string>();
  for (const [position, sub] of catalog.subcategories.entries()) {
    const row = await prisma.category.upsert({
      where: { slug: sub.slug },
      update: { name: sub.name, parentId: top.id, position },
      create: { name: sub.name, slug: sub.slug, parentId: top.id, position },
    });
    subIds.set(sub.slug, row.id);
  }

  // The instructor shown on these courses: a Qademy account with no password, so nobody can log in as it.
  const { instructor } = catalog;
  const teacher = await prisma.user.upsert({
    where: { email: instructor.email },
    update: { name: instructor.name, headline: instructor.headline, bio: instructor.bio, roles: ['INSTRUCTOR'] },
    create: { email: instructor.email, name: instructor.name, headline: instructor.headline, bio: instructor.bio, roles: ['INSTRUCTOR'], emailVerifiedAt: new Date() },
  });

  // Renamed courses: move each one to its new slug, with its sections' and lectures' keys, before the upserts below.
  for (const { entry } of prepared) {
    for (const old of entry.formerSlugs ?? []) {
      const moved = await renameCourse(old, entry.slug);
      if (moved) console.log(`Moved ${old} to ${entry.slug}`);
    }
  }

  const summary: string[] = [];
  for (const { path, entry, pkg, updatedAt } of prepared) {
    const categoryId = subIds.get(entry.subcategory);
    if (!categoryId) throw new Error(`${path}: subcategory "${entry.subcategory}" is not in the catalog file`);
    const allPages = pkg.modules.flatMap((m) => m.sections.flatMap((s) => s.pages));
    const welcome = allPages[0]?.html ?? '';
    const before = beforeYouStart(allPages.slice(0, 3));
    // Prerequisite courses are kept in stats.prerequisites and shown as links, so they are not repeated here.
    const requirements = [...(before ? [before] : []), ...catalog.defaults.requirements];
    const quizzes = allPages.filter((p) => p.quiz);
    const stats = {
      modules: pkg.modules.filter((m) => /^module\b/i.test(m.title)).length,
      pages: allPages.length,
      labs: allPages.filter((p) => p.lab).length,
      codePages: allPages.filter((p) => p.code !== undefined).length,
      quizzes: quizzes.length,
      questions: quizzes.reduce((n, p) => n + (p.quiz?.questions?.length ?? 0), 0),
      minutes: allPages.reduce((n, p) => n + minutesFor(p), 0),
    };

    const data = {
      title: pkg.title,
      subtitle: entry.subtitle,
      description: description(welcome),
      level: entry.level,
      outcomes: outcomes(welcome),
      requirements,
      priceMinor: entry.priceMinor ?? catalog.defaults.priceMinor,
      currency: catalog.defaults.currency,
      status: 'PUBLISHED' as const,
      contentPath: path,
      contentUpdatedAt: updatedAt,
      stats: { ...stats, position: entry.position, prerequisites: entry.prerequisites ?? [] } as Prisma.InputJsonValue,
      instructorId: teacher.id,
      categoryId,
    };

    await prisma.$transaction(
      async (tx) => {
        const existing = await tx.course.findUnique({ where: { slug: entry.slug }, select: { publishedAt: true } });
        const course = await tx.course.upsert({
          where: { slug: entry.slug },
          update: { ...data, publishedAt: existing?.publishedAt ?? new Date() },
          create: { ...data, slug: entry.slug, publishedAt: new Date() },
        });

        const sectionKeys: string[] = [];
        const lectureKeys: string[] = [];
        for (const [mi, module] of pkg.modules.entries()) {
          const sectionKey = `${entry.slug}/${module.id ?? `m${mi + 1}`}`;
          sectionKeys.push(sectionKey);
          const section = await tx.section.upsert({
            where: { sourceKey: sectionKey },
            update: { courseId: course.id, title: module.title, position: mi },
            create: { courseId: course.id, title: module.title, position: mi, sourceKey: sectionKey },
          });
          let position = 0;
          for (const [si, part] of module.sections.entries()) {
            for (const [pi, page] of part.pages.entries()) {
              const key = `${entry.slug}/${page.id ?? `${mi + 1}-${si + 1}-${pi + 1}`}`;
              lectureKeys.push(key);
              const fields = { sectionId: section.id, title: page.title, topic: part.title, type: lectureType(page), position: position++, durationSeconds: minutesFor(page) * 60 };
              await tx.lecture.upsert({ where: { sourceKey: key }, update: fields, create: { ...fields, sourceKey: key } });
            }
          }
        }
        // Remove what is no longer in the package.
        await tx.lecture.deleteMany({ where: { section: { courseId: course.id }, OR: [{ sourceKey: null }, { sourceKey: { notIn: lectureKeys } }] } });
        await tx.section.deleteMany({ where: { courseId: course.id, OR: [{ sourceKey: null }, { sourceKey: { notIn: sectionKeys } }] } });
      },
      { timeout: 120_000 },
    );
    summary.push(
      `${entry.slug.padEnd(42)} ${String(stats.modules).padStart(2)} modules ${String(stats.pages).padStart(4)} pages ${String(stats.labs).padStart(3)} labs ${String(stats.questions).padStart(4)} questions ~${Math.round(stats.minutes / 60)} h`,
    );
  }

  console.log(`Imported ${prepared.length} courses from ${root}:\n  ${summary.join('\n  ')}`);
}

/**
 * Move a course from slug `from` to slug `to`, rewriting its sections' and lectures' source keys to match.
 * Does nothing if no course has slug `from`; refuses if a course already has slug `to`.
 */
async function renameCourse(from: string, to: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const course = await tx.course.findUnique({ where: { slug: from }, select: { id: true } });
    if (!course) return false;
    if (await tx.course.findUnique({ where: { slug: to }, select: { id: true } })) {
      throw new Error(`Cannot move ${from} to ${to}: a course with slug ${to} already exists`);
    }
    await tx.course.update({ where: { id: course.id }, data: { slug: to } });
    const prefix = `${from}/`;
    const rekey = (key: string | null) => (key?.startsWith(prefix) ? `${to}/${key.slice(prefix.length)}` : key);
    for (const s of await tx.section.findMany({ where: { courseId: course.id }, select: { id: true, sourceKey: true } })) {
      await tx.section.update({ where: { id: s.id }, data: { sourceKey: rekey(s.sourceKey) } });
    }
    for (const l of await tx.lecture.findMany({ where: { section: { courseId: course.id } }, select: { id: true, sourceKey: true } })) {
      await tx.lecture.update({ where: { id: l.id }, data: { sourceKey: rekey(l.sourceKey) } });
    }
    // Other courses that list it as a prerequisite are rewritten by their own upsert in this import.
    return true;
  }, { timeout: 120_000 });
}

main()
  .catch((err) => {
    console.error((err as Error).message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
