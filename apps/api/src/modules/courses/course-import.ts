/**
 * Opening a published course package in the course builder, and keeping its HTML safe.
 *
 * Courses imported from lesson packages (Admin › Courses assigns them to an instructor) are written in HTML and
 * use player settings the builder doesn't edit (hints, input, extra files…). They come into the builder as they are:
 * pages and quizzes keep their HTML (format 'html'), the settings are kept in `extra`, and the ids stay the same, so
 * learners' progress stays attached when the changed course is approved.
 *
 * Instructors can change that HTML, so every piece of HTML is sanitized (an allowlist of tags and attributes) when
 * the course is written as a package, for the preview and on approval.
 */
import sanitizeHtml from 'sanitize-html';
import { pageIdOf, type PackageCourse, type PackagePage } from '@qademy/db';
import { checksOf, COURSE_EXTRAS, escapeStrayBrackets, LESSON_HTML_TAGS, MODULE_EXTRAS, PAGE_EXTRAS, QUESTION_EXTRAS, newItemId, projectOf, type CodeLanguage, type DraftContent, type DraftPage, type DraftQuestion, type DraftResource } from '@qademy/shared';

// ------------------------------------------------------------------------------------------------ sanitizing

const SVG_TAGS = ['svg', 'g', 'defs', 'marker', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan', 'title', 'desc'];
const SVG_ATTRIBUTES = [
  'viewBox', 'width', 'height', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'dx', 'dy', 'd', 'points',
  'fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'opacity',
  'text-anchor', 'dominant-baseline', 'font-size', 'font-family', 'font-weight', 'font-style', 'transform',
  'marker-start', 'marker-mid', 'marker-end', 'refX', 'refY', 'markerWidth', 'markerHeight', 'markerUnits', 'orient',
  'preserveAspectRatio', 'xmlns',
];
/** A CSS length or keyword list, nothing that can load anything. */
const CSS_VALUE = /^[-\w.%#\s,]+$/;

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: LESSON_HTML_TAGS,
  allowedAttributes: {
    '*': ['class', 'id', 'title', 'role', 'aria-label', 'aria-hidden', 'aria-describedby', 'lang', 'dir', 'style'],
    a: ['href', 'target', 'rel'],
    img: ['src', 'alt', 'width', 'height', 'loading'],
    ol: ['start', 'type', 'reversed'],
    td: ['colspan', 'rowspan', 'align'],
    th: ['colspan', 'rowspan', 'align', 'scope'],
    col: ['span'],
    pre: ['data-listing'],
    ...Object.fromEntries(SVG_TAGS.map((t) => [t, SVG_ATTRIBUTES])),
  },
  allowedStyles: {
    '*': Object.fromEntries(
      ['margin', 'margin-top', 'margin-bottom', 'margin-left', 'margin-right', 'padding', 'text-align', 'width', 'max-width', 'list-style-type', 'vertical-align', 'white-space'].map((p) => [p, [CSS_VALUE]]),
    ),
  },
  allowedSchemes: ['https', 'http', 'mailto'],
  allowedSchemesByTag: { img: ['https', 'http'] },
  allowProtocolRelative: false,
  // Links that open a new tab can't reach back into the course.
  transformTags: { a: (tagName, attribs) => ({ tagName, attribs: attribs.target ? { ...attribs, rel: 'noopener noreferrer' } : attribs }) },
  // SVG in the packages uses self-closing tags (<path … />) and camelCase attributes (viewBox).
  parser: { recognizeSelfClosing: true, lowerCaseAttributeNames: false },
};

/** HTML a learner will see: only the allowed tags and attributes, no scripts, event handlers or javascript: links. */
export const sanitizeLessonHtml = (html: string): string => sanitizeHtml(escapeStrayBrackets(html), OPTIONS);

// ------------------------------------------------------------------------------------------------ package → draft

const LANGUAGES: Record<string, CodeLanguage> = { python: 'PYTHON', c: 'C', cpp: 'CPP', 'c++': 'CPP', javascript: 'JAVASCRIPT', js: 'JAVASCRIPT' };
/** The code language of a package (packages without one are Python: that is the player's default). */
export const packageLanguage = (pkg: PackageCourse): CodeLanguage => LANGUAGES[(pkg.language ?? 'python').toLowerCase()] ?? 'PYTHON';

const PAGE_KEYS = new Set<string>(['id', 'title', 'html', 'code', 'file', 'lab', 'solution', 'checks', 'project', 'type', 'quiz', 'resources', ...PAGE_EXTRAS]);

function pick(from: object, keys: readonly string[]): Record<string, unknown> | undefined {
  const source = from as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of keys) if (source[k] !== undefined) out[k] = source[k];
  return Object.keys(out).length ? out : undefined;
}
const withExtra = (extra: Record<string, unknown> | undefined) => (extra ? { extra } : {});
const text = (v: unknown) => (typeof v === 'string' ? v : '');

function toDraftPage(p: PackagePage, id: string, unknownKeys: Set<string>): DraftPage {
  for (const k of Object.keys(p)) if (!PAGE_KEYS.has(k)) unknownKeys.add(k);
  if (p.type === 'quiz' || p.quiz) {
    const quiz = p.quiz ?? {};
    return {
      id,
      title: p.title,
      kind: 'quiz',
      markdown: '',
      quiz: {
        kind: quiz.kind === 'Test' ? 'Test' : 'Quiz',
        // No time limit in the package (missing or 0) stays no limit.
        minutes: quiz.minutes ? Math.min(240, Math.max(1, Math.round(quiz.minutes))) : 0,
        pass: Math.min(100, Math.max(1, Math.round(quiz.pass ?? 70))),
        ...(quiz.intro ? { intro: quiz.intro } : {}),
        ...(quiz.proctored === true ? { proctored: true } : {}),
        format: 'html',
        questions: (quiz.questions ?? []).map((raw): DraftQuestion => {
          const q = raw as Record<string, unknown>;
          // A "type the answer" blank (made in the builder): accepted answers, no choices.
          if (q.typed === true) {
            return {
              type: 'blank-typed',
              q: text(q.q),
              options: [],
              answer: [],
              accept: Array.isArray(q.accept) ? q.accept.map(text) : [],
              ...(q.matchCase === true ? { matchCase: true } : {}),
              ...(q.explain ? { explain: text(q.explain) } : {}),
              ...withExtra(pick(q, QUESTION_EXTRAS.filter((k) => k !== 'gap'))),
            };
          }
          return {
            q: text(q.q),
            options: Array.isArray(q.options) ? q.options.map(text) : [],
            answer: Array.isArray(q.answer) ? (q.answer as number[]) : typeof q.answer === 'number' ? [q.answer] : [],
            ...(q.explain ? { explain: text(q.explain) } : {}),
            ...withExtra(pick(q, QUESTION_EXTRAS)),
          };
        }),
      },
      ...withExtra(pick(p, PAGE_EXTRAS)),
    };
  }
  const project = projectOf(p);
  const kind = project ? 'project' : p.lab ? 'lab' : typeof p.code === 'string' ? 'code' : 'text';
  return {
    id,
    title: p.title,
    kind,
    markdown: p.html ?? '',
    format: 'html',
    ...(typeof p.file === 'string' ? { file: p.file } : {}),
    ...(typeof p.code === 'string' ? { code: p.code } : {}),
    ...(typeof p.solution === 'string' ? { solution: p.solution } : {}),
    ...(checksOf(p).length ? { checks: checksOf(p) } : {}),
    ...(project ? { project } : {}),
    ...(Array.isArray(p.resources) && p.resources.length ? { resources: p.resources as DraftResource[] } : {}),
    ...withExtra(pick(p, PAGE_EXTRAS)),
  };
}

/**
 * A published package as builder content: each module a module (same id), each section a lesson, each page a page
 * (same id). `unknownKeys` collects page settings the builder can't keep, so the caller can refuse rather than lose them.
 */
export function packageToDraft(pkg: PackageCourse): { content: DraftContent; unknownKeys: string[] } {
  const unknownKeys = new Set<string>();
  const content: DraftContent = {
    source: 'package',
    ...withExtra(pick(pkg, COURSE_EXTRAS)),
    modules: pkg.modules.map((m, mi) => ({
      id: m.id ?? `m${mi + 1}`,
      title: m.title,
      ...withExtra(pick(m, MODULE_EXTRAS)),
      lessons: m.sections.map((s, si) => ({
        id: newItemId(),
        title: s.title,
        pages: s.pages.map((p, pi) => toDraftPage(p, pageIdOf(p, mi, si, pi), unknownKeys)),
      })),
    })),
  };
  return { content, unknownKeys: [...unknownKeys] };
}
