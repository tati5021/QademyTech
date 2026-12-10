/**
 * The course builder (FR-INS): what an instructor writes, and its review by a moderator.
 *
 * A draft's curriculum is modules → lessons → pages. On approval it becomes a course package for Qademy's player:
 * each module a player module, each lesson a section of it, each page a page. Page ids are random and kept for good,
 * so a learner's progress stays attached when a course is edited and approved again.
 */
import type { UserRole, AdminRole } from './roles';

export type CodeLanguage = 'NONE' | 'PYTHON' | 'C' | 'CPP' | 'JAVASCRIPT';
export const CODE_LANGUAGES: { value: CodeLanguage; label: string }[] = [
  { value: 'PYTHON', label: 'Python' },
  { value: 'C', label: 'C' },
  { value: 'CPP', label: 'C++' },
  { value: 'JAVASCRIPT', label: 'JavaScript' },
  { value: 'NONE', label: 'No code pages' },
];

export type CourseLevelValue = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'ALL_LEVELS';
export const COURSE_LEVELS: { value: CourseLevelValue; label: string }[] = [
  { value: 'BEGINNER', label: 'Beginner' },
  { value: 'INTERMEDIATE', label: 'Intermediate' },
  { value: 'ADVANCED', label: 'Advanced' },
  { value: 'ALL_LEVELS', label: 'All levels' },
];

export type DraftStatus = 'DRAFT' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED';

/** text: reading. code: reading with a code editor beside it. lab: an exercise with a sample solution. quiz: questions. */
export type DraftPageKind = 'text' | 'code' | 'lab' | 'quiz';

export interface DraftQuestion {
  /** The question, in lesson Markdown. */
  q: string;
  /** The choices, each one line of Markdown. */
  options: string[];
  /** Indexes of the right choices (more than one makes it a "select all that apply" question). */
  answer: number[];
  /** Shown after the quiz, in lesson Markdown. */
  explain?: string;
}

export interface DraftQuiz {
  kind: 'Quiz' | 'Test';
  minutes: number;
  /** Pass mark, in percent. */
  pass: number;
  intro?: string;
  questions: DraftQuestion[];
}

export interface DraftPage {
  id: string;
  title: string;
  kind: DraftPageKind;
  /** The page's text, in lesson Markdown (see lesson-markdown.ts). Quiz pages don't use it. */
  markdown: string;
  /** A YouTube or Vimeo link, shown above the text. */
  videoUrl?: string;
  /** code and lab pages: the starting code, its file name (without extension) and, for a lab, the sample solution. */
  file?: string;
  code?: string;
  solution?: string;
  quiz?: DraftQuiz;
}

export interface DraftLesson {
  id: string;
  title: string;
  /** Locked in the builder: its title and pages can't be changed, and it can't be moved or deleted, until unlocked. */
  locked?: boolean;
  pages: DraftPage[];
}

export interface DraftModule {
  id: string;
  title: string;
  /** Locked in the builder: the module and everything in it can't be changed, moved or deleted until unlocked. */
  locked?: boolean;
  lessons: DraftLesson[];
}

export interface DraftContent {
  modules: DraftModule[];
}

/** A category with its subcategories (two levels), as the builder and the review page pick from them. */
export interface CategoryOption {
  id: string;
  name: string;
  slug: string;
  children: { id: string; name: string; slug: string }[];
}

/** Everything the builder edits apart from the curriculum. */
export interface DraftDetails {
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  level: CourseLevelValue;
  outcomes: string[];
  requirements: string[];
  priceMinor: number;
  codeLanguage: CodeLanguage;
  previewPages: number;
  /** Suggested subcategory. */
  categoryId: string | null;
}

export interface DraftSummary {
  id: string;
  slug: string;
  title: string;
  status: DraftStatus;
  /** The published course this draft creates or updates (its slug), once it has been approved. */
  courseSlug: string | null;
  /** True when this draft changes a course that is already published. */
  isUpdate: boolean;
  pageCount: number;
  category: { name: string; parent: string | null } | null;
  author: { name: string; email: string };
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  updatedAt: string;
}

export interface DraftDetail extends DraftSummary, DraftDetails {
  content: DraftContent;
  /** Where the approved course sits, e.g. "programming-languages/python/my-course"; null until approved. */
  contentPath: string | null;
  /** True when the author may change it (it is a draft or was sent back). */
  editable: boolean;
}

// ------------------------------------------------------------------------------------------------ who may do what

/** Instructors build courses. */
export const canTeach = (roles: readonly UserRole[]) => roles.includes('INSTRUCTOR');

/** Admins and content moderators review courses (finance and support admins don't). */
export const canReview = (roles: readonly UserRole[], adminRole: AdminRole | null) =>
  roles.includes('ADMIN') && (adminRole === null || adminRole === 'SUPER_ADMIN' || adminRole === 'CONTENT_MODERATOR');

// ------------------------------------------------------------------------------------------------ limits and checks

export const LIMITS = {
  title: 120,
  subtitle: 200,
  description: 4000,
  listItem: 300,
  listItems: 20,
  slug: 80,
  modules: 60,
  lessonsPerModule: 60,
  pagesPerLesson: 60,
  pages: 1500,
  markdown: 100_000,
  code: 50_000,
  questions: 100,
  options: 8,
  reviewNote: 2000,
  categoryName: 60,
} as const;

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const ITEM_ID = /^[a-z0-9]{6,24}$/;
export const FILE_NAME = /^[A-Za-z_][A-Za-z0-9_-]{0,39}$/;
/** YouTube and Vimeo links (shown as an embedded player). */
export const VIDEO_URL = /^https:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=[\w-]{6,}|youtu\.be\/[\w-]{6,}|vimeo\.com\/\d+)/;

/** A random id for a module, lesson or page. */
export function newItemId(): string {
  let id = '';
  while (id.length < 12) id += Math.random().toString(36).slice(2);
  return id.slice(0, 12);
}

/** "Intro to SQL & Data!" → "intro-to-sql-data". */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\+\+/g, 'pp')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, LIMITS.slug)
    .replace(/-+$/, '');
}

export const emptyContent = (): DraftContent => ({
  modules: [
    {
      id: newItemId(),
      title: 'Module 1',
      lessons: [{ id: newItemId(), title: 'Welcome', pages: [{ id: newItemId(), title: 'Welcome', kind: 'text', markdown: '' }] }],
    },
  ],
});

export const allPages = (content: DraftContent) => content.modules.flatMap((m) => m.lessons.flatMap((l) => l.pages));

/**
 * Reads a curriculum sent by the builder: keeps only known fields with the right types and within the limits, and
 * throws an Error naming the first problem. Used by the API on every save.
 */
export function parseDraftContent(input: unknown): DraftContent {
  const fail = (msg: string): never => {
    throw new Error(msg);
  };
  const obj = (v: unknown, what: string) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : fail(`${what} is not an object`));
  const arr = (v: unknown, what: string, max: number) => {
    if (!Array.isArray(v)) fail(`${what} is not a list`);
    if ((v as unknown[]).length > max) fail(`${what} has more than ${max} items`);
    return v as unknown[];
  };
  const str = (v: unknown, what: string, max: number, optional = false): string => {
    if (v === undefined || v === null) return optional ? '' : fail(`${what} is missing`);
    if (typeof v !== 'string') fail(`${what} is not text`);
    if ((v as string).length > max) fail(`${what} is longer than ${max} characters`);
    return v as string;
  };
  const id = (v: unknown, what: string) => {
    const s = str(v, what, 24);
    if (!ITEM_ID.test(s)) fail(`${what} is not a valid id`);
    return s;
  };
  const int = (v: unknown, what: string, min: number, max: number) => {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) fail(`${what} must be a whole number from ${min} to ${max}`);
    return v as number;
  };

  const seen = new Set<string>();
  const unique = (s: string) => {
    if (seen.has(s)) fail(`the id ${s} is used twice`);
    seen.add(s);
    return s;
  };
  let pageTotal = 0;
  const root = obj(input, 'content');
  const modules = arr(root.modules, 'modules', LIMITS.modules).map((mv, mi) => {
    const m = obj(mv, `module ${mi + 1}`);
    return {
      id: unique(id(m.id, `module ${mi + 1} id`)),
      title: str(m.title, `module ${mi + 1} title`, LIMITS.title),
      ...(m.locked === true ? { locked: true } : {}),
      lessons: arr(m.lessons, `module ${mi + 1} lessons`, LIMITS.lessonsPerModule).map((lv, li) => {
        const l = obj(lv, `lesson ${mi + 1}.${li + 1}`);
        const where = `lesson ${mi + 1}.${li + 1}`;
        return {
          id: unique(id(l.id, `${where} id`)),
          title: str(l.title, `${where} title`, LIMITS.title),
          ...(l.locked === true ? { locked: true } : {}),
          pages: arr(l.pages, `${where} pages`, LIMITS.pagesPerLesson).map((pv, pi) => {
            if (++pageTotal > LIMITS.pages) fail(`a course can have at most ${LIMITS.pages} pages`);
            const p = obj(pv, `${where} page ${pi + 1}`);
            const at = `${where} page ${pi + 1}`;
            const kind = p.kind;
            if (kind !== 'text' && kind !== 'code' && kind !== 'lab' && kind !== 'quiz') fail(`${at} has an unknown kind`);
            const page: DraftPage = {
              id: unique(id(p.id, `${at} id`)),
              title: str(p.title, `${at} title`, LIMITS.title),
              kind: kind as DraftPageKind,
              markdown: str(p.markdown, `${at} text`, LIMITS.markdown, true),
            };
            const video = str(p.videoUrl, `${at} video link`, 300, true).trim();
            if (video) {
              if (!VIDEO_URL.test(video)) fail(`${at}: the video link must be a YouTube or Vimeo address`);
              page.videoUrl = video;
            }
            if (kind === 'code' || kind === 'lab') {
              const file = str(p.file, `${at} file name`, 40, true).trim();
              if (file && !FILE_NAME.test(file)) fail(`${at}: the file name may only use letters, digits, _ and -`);
              if (file) page.file = file;
              page.code = str(p.code, `${at} code`, LIMITS.code, true);
              if (kind === 'lab') page.solution = str(p.solution, `${at} solution`, LIMITS.code, true);
            }
            if (kind === 'quiz') {
              const q = obj(p.quiz, `${at} quiz`);
              page.quiz = {
                kind: q.kind === 'Test' ? 'Test' : 'Quiz',
                minutes: int(q.minutes, `${at} time limit`, 1, 240),
                pass: int(q.pass, `${at} pass mark`, 1, 100),
                intro: str(q.intro, `${at} introduction`, 2000, true) || undefined,
                questions: arr(q.questions, `${at} questions`, LIMITS.questions).map((qv, qi) => {
                  const qq = obj(qv, `${at} question ${qi + 1}`);
                  const options = arr(qq.options, `${at} question ${qi + 1} choices`, LIMITS.options).map((o, oi) =>
                    str(o, `${at} question ${qi + 1} choice ${oi + 1}`, 1000),
                  );
                  const answer = arr(qq.answer, `${at} question ${qi + 1} answers`, LIMITS.options).map((a) =>
                    int(a, `${at} question ${qi + 1} answer`, 0, Math.max(0, options.length - 1)),
                  );
                  return {
                    q: str(qq.q, `${at} question ${qi + 1}`, 10_000),
                    options,
                    answer: [...new Set(answer)].sort((a, b) => a - b),
                    explain: str(qq.explain, `${at} question ${qi + 1} explanation`, 5000, true) || undefined,
                  };
                }),
              };
            }
            return page;
          }),
        };
      }),
    };
  });
  return { modules };
}

/** What still stops a draft from being submitted for review (empty when it is ready). */
export function draftProblems(details: DraftDetails, content: DraftContent): string[] {
  const out: string[] = [];
  if (!details.title.trim()) out.push('Give the course a title.');
  if (!SLUG.test(details.slug)) out.push('The web address may only use lowercase letters, digits and single dashes.');
  if (!details.subtitle.trim()) out.push('Add a subtitle: one sentence shown on the course card.');
  if (details.description.trim().length < 50) out.push('Add a description of at least 50 characters for the course page.');
  if (details.outcomes.filter((o) => o.trim()).length < 2) out.push('List at least two things learners will be able to do.');
  const pages = allPages(content);
  if (pages.length < 3) out.push('A course needs at least three pages.');
  content.modules.forEach((m, mi) => {
    // A locked item can't be edited, so say so: otherwise the fix looks impossible.
    const moduleLock = m.locked ? ' The module is locked: unlock it first.' : '';
    if (!m.title.trim()) out.push(`Module ${mi + 1} has no title.${moduleLock}`);
    if (!m.lessons.length) out.push(`Module ${mi + 1} has no lessons.${moduleLock}`);
    m.lessons.forEach((l, li) => {
      const where = `${m.title.trim() || `Module ${mi + 1}`} › ${l.title.trim() || `lesson ${li + 1}`}`;
      const lock = m.locked ? moduleLock : l.locked ? ' The lesson is locked: unlock it first.' : '';
      if (!l.title.trim()) out.push(`${where}: the lesson has no title.${lock}`);
      if (!l.pages.length) out.push(`${where}: the lesson has no pages.${lock}`);
      l.pages.forEach((p, pi) => {
        const at = `${where} › ${p.title.trim() || `page ${pi + 1}`}`;
        const add = (problem: string) => out.push(problem + lock);
        if (!p.title.trim()) add(`${at}: the page has no title.`);
        if (p.kind !== 'quiz' && !p.markdown.trim() && !p.videoUrl) add(`${at}: the page is empty.`);
        if ((p.kind === 'code' || p.kind === 'lab') && details.codeLanguage === 'NONE') add(`${at}: the course has no code language, so it can't have code pages.`);
        if ((p.kind === 'code' || p.kind === 'lab') && !p.code?.trim()) add(`${at}: add the starting code.`);
        if (p.kind === 'lab' && !p.solution?.trim()) add(`${at}: add a sample solution for the lab.`);
        if (p.kind === 'quiz') {
          const qs = p.quiz?.questions ?? [];
          if (!qs.length) add(`${at}: add at least one question.`);
          qs.forEach((q, qi) => {
            if (!q.q.trim()) add(`${at}, question ${qi + 1}: write the question.`);
            if (q.options.filter((o) => o.trim()).length < 2 || q.options.some((o) => !o.trim())) add(`${at}, question ${qi + 1}: give at least two choices, none of them empty.`);
            if (!q.answer.length) add(`${at}, question ${qi + 1}: mark the right answer.`);
          });
        }
      });
    });
  });
  return out;
}
