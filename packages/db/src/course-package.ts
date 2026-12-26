/**
 * Reading published course packages (Qademy Lesson Player format): a folder with index.html, content/*.js that
 * registers the course in window.QADEMY, and the player's own js/, css/ and img/ folders.
 * Used by the importer (import-courses.ts) and by the API, which serves the player (apps/api learning module).
 *
 * The content files are run in a separate vm context with no require, process or file access. They are our own
 * course files; vm is not a security boundary, so never point this at packages from an untrusted source.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import vm from 'node:vm';

export interface PackageQuiz {
  kind?: string;
  minutes?: number;
  pass?: number;
  intro?: string;
  /** Taken as a proctored exam, on a page of its own (FR-ADV-005). */
  proctored?: boolean;
  questions?: unknown[];
}
export interface PackagePage {
  id?: string;
  title: string;
  html?: string;
  code?: unknown;
  lab?: boolean;
  type?: string;
  quiz?: PackageQuiz;
  /** An assignment page (written by the course builder, FR-INS-007): its brief is `html`. */
  assignment?: PackageAssignment;
  /** A lab's automatic checks (FR-LRN-011): read with checksOf. */
  checks?: unknown;
  /** A hands-on lab's app, planted bugs and sample tests (FR-ADV-009): read with projectOf. */
  project?: unknown;
  [key: string]: unknown;
}
export interface PackageAssignment {
  points: number;
  pass: number;
  accepts: { text: boolean; link: boolean; files: boolean };
  reviewer: 'instructor' | 'peers';
  peerReviews: number;
  rubricHtml: string | null;
}
export interface PackageModule {
  id?: string;
  title: string;
  short?: string;
  sections: { title: string; pages: PackagePage[] }[];
}
export interface PackageCourse {
  title: string;
  brand?: string;
  language?: string;
  modules: PackageModule[];
}

/** The content scripts index.html loads, in order (e.g. content/course.js, content/module1.js, …). */
export function contentScripts(indexHtml: string): string[] {
  return [...indexHtml.matchAll(/<script[^>]*\ssrc="(content\/[^"]+\.js)"/g)].map((m) => m[1]);
}

/** Run a package's content files in an empty context and return its course as plain data (helper functions dropped). */
export function loadCoursePackage(dir: string): PackageCourse {
  const index = readFileSync(join(dir, 'index.html'), 'utf8');
  const files = contentScripts(index);
  if (!files.length) throw new Error('index.html loads no content/*.js files');
  const context: Record<string, unknown> = { console: { log() {}, warn() {}, error() {} } };
  context.window = context;
  vm.createContext(context);
  for (const file of files) vm.runInContext(readFileSync(join(dir, file), 'utf8'), context, { filename: file, timeout: 5000 });
  const course = context.QADEMY as PackageCourse | undefined;
  if (!course?.title || !Array.isArray(course.modules)) throw new Error('the content files did not define window.QADEMY with a title and modules');
  // A JSON round trip leaves plain objects of this realm, without the authoring helpers (R, X, WEB, …).
  return JSON.parse(JSON.stringify(course)) as PackageCourse;
}

/** Every page in order, with its module and section. */
export function packagePages(course: PackageCourse) {
  return course.modules.flatMap((module, mi) =>
    module.sections.flatMap((section, si) => section.pages.map((page, pi) => ({ page, module, section, mi, si, pi }))),
  );
}

/** A page's stable id inside its course: the package's own id, or its position when it has none. */
export const pageIdOf = (page: PackagePage, mi: number, si: number, pi: number) => page.id ?? `${mi + 1}-${si + 1}-${pi + 1}`;

/** The folder of a course package, from COURSES_DIR and the course's contentPath; null if it isn't there. */
export function packageDir(contentPath: string, coursesDir = process.env.COURSES_DIR): string | null {
  if (!coursesDir) return null;
  const root = resolve(coursesDir);
  const dir = resolve(root, contentPath);
  const rel = relative(root, dir);
  if (rel.startsWith('..') || isAbsolute(rel)) return null;
  return existsSync(join(dir, 'index.html')) ? dir : null;
}

/** The content files each index.html names, kept until that file changes. */
const contentFiles = new Map<string, { mtimeMs: number; size: number; files: string[] }>();

/** Newest modification time (ms) of index.html and the content files: changes when the course is edited. */
export function contentVersion(dir: string): number {
  const index = join(dir, 'index.html');
  const { mtimeMs, size } = statSync(index);
  let known = contentFiles.get(dir);
  if (!known || known.mtimeMs !== mtimeMs || known.size !== size) {
    known = { mtimeMs, size, files: contentScripts(readFileSync(index, 'utf8')).map((f) => join(dir, f)) };
    contentFiles.set(dir, known);
  }
  return Math.max(mtimeMs, ...known.files.map((f) => statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? 0));
}
