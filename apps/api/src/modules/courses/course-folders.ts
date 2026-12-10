/**
 * Where course packages live on disk, and writing a course builder draft as a package for Qademy's player.
 *
 *   COURSES_DIR            published/: <category>/<subcategory>/<course>/ — only approved courses, served to learners
 *   COURSE_TEMPLATES_DIR   templates/<language>/: the player files copied into each package (default: next to COURSES_DIR)
 *   COURSE_PREVIEWS_DIR    previews/<draft id>/: drafts rendered for the builder's and the reviewer's preview
 *
 * A package is index.html, css/, img/ and js/ from the template, plus content/course.js and one content file per
 * module, which register the course in window.QADEMY the way hand-written packages do.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { InternalServerErrorException } from '@nestjs/common';
import type { PackageCourse, PackagePage } from '@qademy/db';
import { renderInlineMarkdown, renderLessonMarkdown, renderPageHtml, escapeHtml, type CodeLanguage, type DraftContent, type DraftPage } from '@qademy/shared';

const notConfigured = () =>
  new InternalServerErrorException({ code: 'COURSES_DIR_NOT_SET', message: 'The course folders are not set up on this server (COURSES_DIR).' });

export function coursesDir(): string {
  const dir = process.env.COURSES_DIR;
  if (!dir) throw notConfigured();
  return resolve(dir);
}
export const templatesDir = () => resolve(process.env.COURSE_TEMPLATES_DIR || join(coursesDir(), '..', 'templates'));
export const previewsDir = () => resolve(process.env.COURSE_PREVIEWS_DIR || join(coursesDir(), '..', 'previews'));

/** `path` inside `root`, or an error: folder names come from slugs, but never trust that alone. */
export function inside(root: string, path: string): string {
  const full = resolve(root, path);
  const rel = relative(root, full);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new InternalServerErrorException({ code: 'BAD_PATH', message: 'That course folder is outside the courses folder.' });
  return full;
}

/** The player's language name (QADEMY.language) and template folder for a course's code language. */
const LANGUAGE: Record<CodeLanguage, string> = { PYTHON: 'python', C: 'c', CPP: 'cpp', JAVASCRIPT: 'javascript', NONE: 'python' };

/** A draft page as a player page. */
function toPackagePage(page: DraftPage): PackagePage {
  if (page.kind === 'quiz') {
    const quiz = page.quiz!;
    return {
      id: page.id,
      title: page.title,
      type: 'quiz',
      quiz: {
        kind: quiz.kind,
        minutes: quiz.minutes,
        pass: quiz.pass,
        ...(quiz.intro ? { intro: escapeHtml(quiz.intro) } : {}),
        questions: quiz.questions.map((q) => ({
          q: renderLessonMarkdown(q.q),
          options: q.options.map(renderInlineMarkdown),
          answer: q.answer,
          ...(q.explain ? { explain: renderLessonMarkdown(q.explain) } : {}),
        })),
      },
    };
  }
  const out: PackagePage = { id: page.id, title: page.title, html: renderPageHtml(page) };
  if (page.kind === 'code' || page.kind === 'lab') {
    out.file = page.file || 'main';
    out.code = page.code ?? '';
  }
  if (page.kind === 'lab') {
    out.lab = true;
    out.solution = page.solution ?? '';
  }
  return out;
}

/** A draft as the course the player shows: each module a module, each lesson a section of it. */
export function draftToPackage(draft: { title: string; codeLanguage: CodeLanguage; content: DraftContent }): PackageCourse & { language: string } {
  return {
    title: draft.title,
    brand: 'Qademy',
    language: LANGUAGE[draft.codeLanguage],
    modules: draft.content.modules.map((m, mi) => ({
      id: m.id,
      title: m.title,
      short: `Module ${mi + 1}`,
      sections: m.lessons.map((l) => ({ title: l.title, pages: l.pages.map(toPackagePage) })),
    })),
  };
}

/** index.html of the template with the course's title and content files. */
function indexHtml(template: string, title: string, contentFiles: string[]): string {
  const scripts = [...template.matchAll(/[ \t]*<script[^>]*\ssrc="content\/[^"]+\.js"[^>]*><\/script>\r?\n?/g)];
  if (!scripts.length || !template.includes('<script src="js/player.js"></script>')) {
    throw new InternalServerErrorException({ code: 'TEMPLATE_BROKEN', message: 'The player template has no content scripts or no js/player.js.' });
  }
  const tags = contentFiles.map((f) => `<script src="content/${f}"></script>\n`).join('');
  let html = template;
  // Replace the first content script tag with ours and drop the others.
  for (const [i, m] of scripts.entries()) html = html.replace(m[0], i === 0 ? tags : '');
  return html.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`);
}

/**
 * Write the course as a package into `dir`, replacing what is there only once the new files are complete:
 * the package is written next to it first and then swapped in. The caller then commits (the old version is removed)
 * or rolls back (the old version is put back), depending on whether saving to the database worked.
 */
export function writePackage(dir: string, course: PackageCourse & { language: string }, readme: string): { commit(): void; rollback(): void } {
  const template = join(templatesDir(), course.language);
  if (!existsSync(join(template, 'index.html'))) {
    throw new InternalServerErrorException({ code: 'TEMPLATE_MISSING', message: `There is no player template for ${course.language} in ${templatesDir()}.` });
  }
  const stamp = `${process.pid}-${Date.now()}`;
  const incoming = `${dir}.incoming-${stamp}`;
  const previous = `${dir}.previous-${stamp}`;
  mkdirSync(dirname(dir), { recursive: true });
  try {
    mkdirSync(join(incoming, 'content'), { recursive: true });
    for (const sub of ['css', 'img', 'js']) if (existsSync(join(template, sub))) cpSync(join(template, sub), join(incoming, sub), { recursive: true });

    const { modules, ...head } = course;
    const files = ['course.js'];
    const banner = `/* ${course.title}: written by Qademy's course builder. Edit the course in the builder, not here. */\n`;
    writeFileSync(join(incoming, 'content', 'course.js'), `${banner}window.QADEMY = ${JSON.stringify({ ...head, modules: [] }, null, 1)};\n`);
    modules.forEach((m, i) => {
      const name = `module${i + 1}.js`;
      files.push(name);
      writeFileSync(join(incoming, 'content', name), `${banner}QADEMY.modules.push(${JSON.stringify(m, null, 1)});\n`);
    });
    writeFileSync(join(incoming, 'index.html'), indexHtml(readFileSync(join(template, 'index.html'), 'utf8'), course.title, files));
    writeFileSync(join(incoming, 'README.md'), readme);
  } catch (err) {
    rmSync(incoming, { recursive: true, force: true });
    throw err;
  }

  const had = existsSync(dir);
  if (had) renameSync(dir, previous);
  try {
    renameSync(incoming, dir);
  } catch (err) {
    if (had) renameSync(previous, dir);
    rmSync(incoming, { recursive: true, force: true });
    throw err;
  }
  return {
    commit: () => {
      if (had) rmSync(previous, { recursive: true, force: true });
    },
    rollback: () => {
      rmSync(dir, { recursive: true, force: true });
      if (had) renameSync(previous, dir);
    },
  };
}
