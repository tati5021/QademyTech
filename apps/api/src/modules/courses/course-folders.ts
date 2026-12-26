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
import { HTML_EXTRAS, questionType, TRUE_FALSE_OPTIONS, type DraftAssignment, renderInlineMarkdown, renderLessonMarkdown, renderPageHtml, escapeHtml, type CodeLanguage, type DraftContent, type DraftPage } from '@qademy/shared';
import { sanitizeLessonHtml } from './course-import';

const notConfigured = () =>
  new InternalServerErrorException({ code: 'COURSES_DIR_NOT_SET', message: 'The course folders are not set up on this server (COURSES_DIR).' });

export function coursesDir(): string {
  const dir = process.env.COURSES_DIR;
  if (!dir) throw notConfigured();
  return resolve(dir);
}
export const templatesDir = () => resolve(process.env.COURSE_TEMPLATES_DIR || join(coursesDir(), '..', 'templates'));
export const previewsDir = () => resolve(process.env.COURSE_PREVIEWS_DIR || join(coursesDir(), '..', 'previews'));
/** Earlier versions of hand-made course packages, kept when the course builder first replaces them. */
export const archiveDir = () => resolve(process.env.COURSE_ARCHIVE_DIR || join(coursesDir(), '..', 'archive'));

/** Whether the package in `dir` was written by the course builder (its course.js says so). */
export function builtByBuilder(dir: string): boolean {
  const file = join(dir, 'content', 'course.js');
  return existsSync(file) && readFileSync(file, 'utf8').slice(0, 300).includes("written by Qademy's course builder");
}

/** `path` inside `root`, or an error: folder names come from slugs, but never trust that alone. */
export function inside(root: string, path: string): string {
  const full = resolve(root, path);
  const rel = relative(root, full);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new InternalServerErrorException({ code: 'BAD_PATH', message: 'That course folder is outside the courses folder.' });
  return full;
}

/** The player's language name (QADEMY.language) and template folder for a course's code language. */
const LANGUAGE: Record<CodeLanguage, string> = { PYTHON: 'python', C: 'c', CPP: 'cpp', JAVASCRIPT: 'javascript', NONE: 'python' };

/** Settings kept from an imported package, with the ones that hold HTML sanitized. */
function extrasOf(extra: Record<string, unknown> | undefined): Record<string, unknown> {
  const out = { ...extra };
  for (const k of HTML_EXTRAS) if (typeof out[k] === 'string') out[k] = sanitizeLessonHtml(out[k]);
  return out;
}

/** Stands in for a question's blank while its text is rendered (letters only, so Markdown and escaping leave it alone). */
const GAP_TOKEN = 'QADEMYBLANKGAP7F3';

/** A fill-in-the-blank question's text, rendered, with its first ___ as the player's gap. */
function withGap(text: string, render: (s: string) => string): string {
  if (text.includes('<span class="gap"></span>')) return render(text);
  return render(text.replace(/_{3,}/, GAP_TOKEN)).replace(GAP_TOKEN, '<span class="gap"></span>');
}

/**
 * Under an assignment's brief: what it is worth, what to hand in and where, who grades it, and the grading guide. The
 * work is handed in in the Assignment panel beside the player (FR-LRN-008).
 */
function assignmentBox(a: DraftAssignment, rubricHtml: string | null): string {
  const forms = [a.accepts.text && 'your written answer', a.accepts.link && 'a link', a.accepts.files && 'files'].filter(Boolean) as string[];
  const what = forms.length > 1 ? `${forms.slice(0, -1).join(', ')} or ${forms.at(-1)}` : (forms[0] ?? 'your work');
  const passPoints = Math.ceil((a.pass * a.points) / 100);
  const by = a.reviewer === 'peers' ? `${a.peerReviews} other ${a.peerReviews === 1 ? 'learner grades' : 'learners grade'} it, and your grade is their average` : 'the instructor grades it, with feedback';
  return (
    `\n<div class="qademy-assignment" style="margin-top:1.5em;padding:1em 1.25em;border:1px solid #0d6b63;border-radius:10px">` +
    `<h3 style="margin-top:0">Hand in your work</h3>` +
    `<p>This assignment is worth <strong>${a.points} points</strong>; you pass with ${a.pass}% (${passPoints} ${passPoints === 1 ? 'point' : 'points'}), which completes this page. ` +
    `Hand in ${escapeHtml(what)} with the <strong>Assignment</strong> button above the player: ${escapeHtml(by)}.</p>` +
    (rubricHtml ? `<h4>How your work is graded</h4>${rubricHtml}` : '') +
    `</div>\n`
  );
}

/** A lab's checks (FR-LRN-011), each with a name; nothing when it has none. */
const packageChecks = (page: DraftPage) => (page.checks?.length ? { checks: page.checks.map((c, i) => ({ ...c, name: c.name.trim() || `Check ${i + 1}` })) } : {});

/** A draft page as a player page. */
function toPackagePage(page: DraftPage): PackagePage {
  const extra = extrasOf(page.extra);
  if (page.kind === 'quiz') {
    const quiz = page.quiz!;
    // Quizzes imported from a package are HTML; the builder's own are Markdown.
    const html = quiz.format === 'html';
    const block = html ? sanitizeLessonHtml : renderLessonMarkdown;
    const inline = html ? sanitizeLessonHtml : renderInlineMarkdown;
    return {
      id: page.id,
      title: page.title,
      ...extra,
      type: 'quiz',
      quiz: {
        kind: quiz.kind,
        // No time limit: no minutes, so the player runs no countdown and the catalog estimates the quiz's length.
        ...(quiz.minutes > 0 ? { minutes: quiz.minutes } : {}),
        pass: quiz.pass,
        ...(quiz.proctored ? { proctored: true } : {}),
        ...(quiz.intro ? { intro: html ? sanitizeLessonHtml(quiz.intro) : escapeHtml(quiz.intro) } : {}),
        questions: quiz.questions.map((q) => {
          const type = questionType(q);
          const { gap: _gap, ...rest } = extrasOf(q.extra);
          const explain = q.explain ? { explain: block(q.explain) } : {};
          if (type === 'choice') return { q: block(q.q), ...rest, options: q.options.map(inline), answer: q.answer, ...explain };
          // True or false: a choice between the two, one of them right.
          if (type === 'true-false') return { q: block(q.q), ...rest, options: [...TRUE_FALSE_OPTIONS], answer: q.answer.slice(0, 1), ...explain };
          // A blank: its ___ becomes the player's gap, which shows the picked or typed answer.
          const text = withGap(q.q, block);
          if (type === 'blank-choice') return { q: text, ...rest, gap: true, options: q.options.map(inline), answer: q.answer.slice(0, 1), ...explain };
          return {
            q: text,
            ...rest,
            typed: true,
            accept: (q.accept ?? []).map((a) => a.trim()).filter(Boolean),
            ...(q.matchCase ? { matchCase: true } : {}),
            options: [],
            answer: [],
            ...explain,
          };
        }),
      },
    };
  }
  if (page.kind === 'assignment' && page.assignment) {
    const a = page.assignment;
    const rubricHtml = a.rubric?.trim() ? renderLessonMarkdown(a.rubric) : null;
    const out: PackagePage = {
      id: page.id,
      title: page.title,
      ...extra,
      html: renderPageHtml(page) + assignmentBox(a, rubricHtml),
      assignment: { points: a.points, pass: a.pass, accepts: a.accepts, reviewer: a.reviewer, peerReviews: a.peerReviews, rubricHtml },
    };
    if (page.resources?.length) out.resources = page.resources.map(({ id, name, file, size }) => ({ id, name, file, size }));
    return out;
  }
  const html =
    page.format === 'html'
      ? (page.videoUrl ? renderPageHtml({ markdown: '', videoUrl: page.videoUrl, captions: page.captions, title: page.title }) : '') + sanitizeLessonHtml(page.markdown)
      : renderPageHtml(page);
  const out: PackagePage = { id: page.id, title: page.title, html, ...extra };
  // Downloads (FR-LRN-005): the player lists them under the page, for learners who may open it.
  if (page.resources?.length) out.resources = page.resources.map(({ id, name, file, size }) => ({ id, name, file, size }));
  if (page.kind === 'project' && page.project) out.project = page.project;
  if (page.format === 'html') {
    // An imported page keeps exactly the fields it had: the player has its own defaults for the others.
    // Pages whose code comes as several files (extra.files) have no code or solution of their own.
    const files = page.extra?.files !== undefined;
    if (page.file) out.file = page.file;
    if ((page.kind === 'code' || page.kind === 'lab') && (page.code || !files)) out.code = page.code ?? '';
    if (page.kind === 'lab') Object.assign(out, { lab: true }, packageChecks(page));
    if (page.kind === 'lab' ? page.solution || !files : page.kind === 'code' && page.solution) out.solution = page.solution ?? '';
    return out;
  }
  if (page.kind === 'code' || page.kind === 'lab') {
    out.file = page.file || 'main';
    out.code = page.code ?? '';
  }
  if (page.kind === 'lab') {
    out.lab = true;
    out.solution = page.solution ?? '';
    Object.assign(out, packageChecks(page));
  }
  return out;
}

/** A draft as the course the player shows: each module a module, each lesson a section of it. */
export function draftToPackage(draft: { title: string; codeLanguage: CodeLanguage; content: DraftContent }): PackageCourse & { language: string } {
  return {
    title: draft.title,
    brand: 'Qademy',
    language: LANGUAGE[draft.codeLanguage],
    // Course-wide values of an imported package (they are plain data, used by its pages and player).
    ...draft.content.extra,
    modules: draft.content.modules.map((m, mi) => ({
      id: m.id,
      title: m.title,
      // The label in the player's breadcrumb and module progress: always the module's own title, so what the instructor
      // calls it shows there. An imported package's own label (e.g. "Module 2") is not used: it hid the title.
      short: m.title.trim() || `Module ${mi + 1}`,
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
  // Put ours where the first content script tag was and drop the others, by position: replacing by text would find
  // our own new tags (module1.js…) before the template's old ones and scramble the order.
  let html = '';
  let from = 0;
  for (const [i, m] of scripts.entries()) {
    html += template.slice(from, m.index) + (i === 0 ? tags : '');
    from = m.index! + m[0].length;
  }
  html += template.slice(from);
  return html.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`);
}

/**
 * Write the course as a package into `dir`, replacing what is there only once the new files are complete:
 * the package is written next to it first and then swapped in. The caller then commits (the old version is removed)
 * or rolls back (the old version is put back), depending on whether saving to the database worked.
 */
export function writePackage(
  dir: string,
  course: PackageCourse & { language: string },
  readme: string,
  options: { template?: string; archiveTo?: string } = {},
): { commit(): void; rollback(): void } {
  // A course imported from a hand-made package keeps its own player files (options.template: its folder).
  const template = options.template ?? join(templatesDir(), course.language);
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
      if (!had) return;
      if (options.archiveTo) {
        // The hand-made version is kept, not deleted, the first time the builder replaces it.
        mkdirSync(dirname(options.archiveTo), { recursive: true });
        renameSync(previous, options.archiveTo);
      } else rmSync(previous, { recursive: true, force: true });
    },
    rollback: () => {
      rmSync(dir, { recursive: true, force: true });
      if (had) renameSync(previous, dir);
    },
  };
}
