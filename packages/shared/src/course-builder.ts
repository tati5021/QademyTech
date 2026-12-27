/**
 * The course builder (FR-INS): what an instructor writes, and its review by a moderator.
 *
 * A draft's curriculum is modules → lessons → pages. On approval it becomes a course package for Qademy's player:
 * each module a player module, each lesson a section of it, each page a page. Page ids are random and kept for good,
 * so a learner's progress stays attached when a course is edited and approved again.
 */
import { translationProblems, type CourseTranslations } from './course-translation';
import { CHECK_LIMITS, type CodeCheck } from './code-checks';
import { projectProblems, readProject, type LabProject } from './lab-projects';
import type { ReviewChecklist } from './review-checklist';
import type { UserRole, AdminRole } from './roles';
import { captionProblems, isVideoAddress, takesSubtitles, VIDEO_ADDRESS_HELP, VIDEO_LIMITS, VIDEO_URL, videoFileKind, type DraftCaption } from './video';
import { cleanResourceName, extensionOf, RESOURCE_FILE, RESOURCE_LIMITS, type DraftResource } from './resources';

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

/**
 * text: reading. code: reading with a code editor beside it. lab: an exercise with a sample solution. quiz: questions.
 * assignment: a brief for work learners hand in, graded by the instructor or by other learners (FR-INS-007, FR-LRN-008).
 */
export type DraftPageKind = 'text' | 'code' | 'lab' | 'project' | 'quiz' | 'assignment';

/**
 * Kinds of quiz question: multiple choice (one or more right choices), true or false (the choices are always True and
 * False, one of them right), a blank the learner fills by picking a choice, or a blank the learner fills by typing the
 * answer.
 */
export type QuestionType = 'choice' | 'true-false' | 'blank-choice' | 'blank-typed';

/** The two choices of a true-or-false question, in this order. */
export const TRUE_FALSE_OPTIONS = ['True', 'False'] as const;

export const QUESTION_TYPES: { value: QuestionType; label: string }[] = [
  { value: 'choice', label: 'Multiple choice' },
  { value: 'true-false', label: 'True or false' },
  { value: 'blank-choice', label: 'Fill in the blank: pick a choice' },
  { value: 'blank-typed', label: 'Fill in the blank: type the answer' },
];

/** Where the blank goes in a fill-in-the-blank question: three or more underscores (or the player's gap span). */
export const BLANK_MARK = /_{3,}|<span class="gap"><\/span>/;

/** A question's kind: imported fill-in-the-gap questions (extra.gap) are "pick a choice" blanks. */
export const questionType = (q: Pick<DraftQuestion, 'type' | 'extra'>): QuestionType => q.type ?? (q.extra?.gap ? 'blank-choice' : 'choice');

export interface DraftQuestion {
  /** Multiple choice when missing. */
  type?: QuestionType;
  /** The question, in lesson Markdown. A fill-in-the-blank question marks its blank with ___ (BLANK_MARK). */
  q: string;
  /** The choices, each one line of Markdown. */
  options: string[];
  /** Indexes of the right choices (more than one makes it a "select all that apply" question). */
  answer: number[];
  /** Shown after the quiz, in lesson Markdown. */
  explain?: string;
  /** "Type the answer" blanks: the answers that count as right (choices and answer are empty). */
  accept?: string[];
  /** "Type the answer" blanks: letter case must match (otherwise it is ignored). */
  matchCase?: boolean;
  /** Player settings kept from an imported course (QUESTION_EXTRAS), e.g. gap: the question has a gap to fill. */
  extra?: Record<string, unknown>;
}

export interface DraftQuiz {
  kind: 'Quiz' | 'Test';
  /** Time limit in minutes, 1 to 240; 0 is no limit. */
  minutes: number;
  /** Pass mark, in percent. */
  pass: number;
  intro?: string;
  /** Taken as a proctored exam (FR-ADV-005): camera photos, full screen, and a pass the instructor accepts. */
  proctored?: boolean;
  /** 'html': the questions, choices and explanations are HTML (a quiz imported from a course package). */
  format?: 'html';
  questions: DraftQuestion[];
}

/** Who grades the work handed in for an assignment: the course's instructor, or other learners on the course. */
export type AssignmentReviewer = 'instructor' | 'peers';

/** What learners hand in for an assignment: at least one of written text, a link and files. */
export interface AssignmentAccepts {
  text: boolean;
  link: boolean;
  files: boolean;
}

/** An assignment page's settings (FR-INS-007); its brief is the page's text. */
export interface DraftAssignment {
  /** The most points the work can get, 1 to 1000. */
  points: number;
  /** Pass mark, in percent of the points: a pass completes the page. */
  pass: number;
  accepts: AssignmentAccepts;
  reviewer: AssignmentReviewer;
  /** Peer grading: how many other learners grade each piece of work, 1 to 5; the grade is their average. */
  peerReviews: number;
  /** How the work is graded, in lesson Markdown: shown to learners with the brief, and to whoever grades it. */
  rubric?: string;
}

export const ASSIGNMENT_LIMITS = { points: 1000, peerReviews: 5, rubric: 10_000 } as const;

export const newAssignment = (): DraftAssignment => ({
  points: 100,
  pass: 60,
  accepts: { text: true, link: false, files: true },
  reviewer: 'instructor',
  peerReviews: 2,
  rubric: '',
});

export interface DraftPage {
  id: string;
  title: string;
  kind: DraftPageKind;
  /** The page's text, in lesson Markdown (see lesson-markdown.ts), or HTML when format is 'html'. Quiz pages don't use it. */
  markdown: string;
  /** Chosen by the instructor: true, anyone can open it; false, enrolled learners only. Left out: as DraftDetails.previewPages says. */
  preview?: boolean;
  /** 'html': the text is HTML, as written in an imported course package; it is sanitized before learners see it. */
  format?: 'html';
  /** The page's video, shown above the text: a YouTube or Vimeo link, or a video file or HLS stream (see video.ts). */
  videoUrl?: string;
  /** Captions for a video file or stream, one WebVTT file per language. */
  captions?: DraftCaption[];
  /** code and lab pages: the starting code, its file name (without extension) and, for a lab, the sample solution. */
  file?: string;
  code?: string;
  solution?: string;
  /** lab pages: what the learner's program is checked for (FR-LRN-011); passing them all completes the page. */
  checks?: CodeCheck[];
  /** project pages: the app that learners write browser tests for (FR-ADV-009). */
  project?: LabProject;
  quiz?: DraftQuiz;
  /** assignment pages: what is handed in and how it is graded; the brief is `markdown`. */
  assignment?: DraftAssignment;
  /** Files learners download from this page: PDFs, code, slides (FR-LRN-005). Not on quiz pages. */
  resources?: DraftResource[];
  /** Player settings kept from an imported course that the builder doesn't edit (PAGE_EXTRAS): hints, input, files… */
  extra?: Record<string, unknown>;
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
  /** Kept from an imported course (MODULE_EXTRAS): short, the module's label in the player's breadcrumb. */
  extra?: Record<string, unknown>;
}

export interface DraftContent {
  modules: DraftModule[];
  /** 'package': opened from a course package that was not made in the builder (it keeps its own player files). */
  source?: 'package';
  /** Course-wide values kept from an imported course (COURSE_EXTRAS). */
  extra?: Record<string, unknown>;
}

/**
 * Settings of imported course packages that the builder keeps but doesn't edit. Only these keys are accepted, so the
 * builder can't be used to slip anything else into a course.
 */
export const PAGE_EXTRAS = ['hint', 'input', 'inputs', 'args', 'files', 'showFiles', 'runner', 'crashes', 'expectError', 'codeErr', 'noCrosscheck', 'noOutputCheck', 'starterMayFail'] as const;
export const QUESTION_EXTRAS = ['gap', 'input'] as const;
export const MODULE_EXTRAS = ['short'] as const;
export const COURSE_EXTRAS = ['brand', 'idPrefix', 'ARROW', 'API_SERVER'] as const;
/** Extras that hold HTML shown to learners (sanitized like page text). */
export const HTML_EXTRAS = ['hint'] as const;

/** A category with its subcategories (two levels), as the builder and the review page pick from them. */
export interface CategoryOption {
  id: string;
  name: string;
  slug: string;
  children: { id: string; name: string; slug: string }[];
}

/** A category on Admin › Categories (FR-ADM-002), with the courses directly in it: all of them, and the published ones. */
export interface AdminCategoryRow {
  id: string;
  name: string;
  slug: string;
  courses: number;
  published: number;
}
export interface AdminCategory extends AdminCategoryRow {
  children: AdminCategoryRow[];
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
  /** How many pages at the start are free previews, apart from pages with a choice of their own (DraftPage.preview). */
  previewPages: number;
  /** The language the course is taught in, such as "en" (COURSE_LANGUAGE_OPTIONS). Left out of a save: unchanged. */
  language?: string;
  /** Title and description in the other languages of Qademy's pages (FR-ADV-008). Left out of a save: unchanged. */
  translations?: CourseTranslations;
  /** The uploaded course picture (COURSE_THUMBNAIL), or null for the drawn one. Left out of a save: unchanged. */
  thumbnailUrl?: string | null;
  /** The promo video: any address a page's video can have (isVideoAddress); kept as typed, checked when submitted. */
  promoVideoUrl?: string;
  /** The promo video's subtitles, one file per language (FR-ADV-008). Left out of a save: unchanged. */
  promoCaptions?: DraftCaption[];
  /** Suggested subcategory. */
  categoryId: string | null;
  /** When no subcategory fits: the name of a new one the instructor proposes (the reviewer creates it). */
  newCategoryName?: string | null;
  /** The top-level category the proposed subcategory goes under. */
  newCategoryParentId?: string | null;
  /** When no top-level category fits: the name of a new one (e.g. "AI") for the proposed subcategory to go under. */
  newCategoryParentName?: string | null;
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
  /** A reviewer's direct edit of a course they don't teach, which they publish themselves (FR-ADM-003). */
  staffEdit: boolean;
  /** The course was unpublished and sent back to its instructor: out of the catalog until this change is approved. */
  courseUnpublished: boolean;
  pageCount: number;
  category: { name: string; parent: string | null } | null;
  author: { name: string; email: string };
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  updatedAt: string;
  /** The reviewer who opened it (while under review) or decided it. */
  reviewer?: { name: string } | null;
  /** When a reviewer opened the submitted course; null while nobody has. */
  reviewStartedAt?: string | null;
}

/** The moderator's course review page, in this order (GET /api/admin/review/board). */
export interface ReviewBoard {
  /** Submitted and opened by a reviewer. */
  inProgress: DraftSummary[];
  /** Submitted, not opened by any reviewer yet (oldest first). */
  awaiting: DraftSummary[];
  /** Sent back: waiting for the instructor to change it and submit it again. */
  sentBack: DraftSummary[];
  /** The approved version of each published course (newest first). */
  published: DraftSummary[];
}

export interface DraftDetail extends DraftSummary, DraftDetails {
  content: DraftContent;
  /** The price of the published course this draft changes; it may be kept although it is no longer a tier. */
  coursePriceMinor: number | null;
  /** Where the approved course sits, e.g. "programming-languages/python/my-course"; null until approved. */
  contentPath: string | null;
  /** The subcategory the published course is in; it keeps its folder while it stays there, also after the category is renamed or moved. */
  courseCategoryId: string | null;
  /** Who teaches the course this draft changes; null for a new course. */
  instructorName: string | null;
  /** When the published course was replaced after this draft was started: publishing the draft would undo that change. */
  courseChangedAt: string | null;
  /** The quality checklist (FR-ADM-004): the reviewer's decision, or how far they are. An instructor doesn't see a review in progress. */
  reviewChecklist: ReviewChecklist;
  /** True when the author may change it (it is a draft or was sent back). */
  editable: boolean;
}

/** A published course an instructor teaches, for My courses (GET /api/studio/courses). */
export interface TaughtCourse {
  slug: string;
  title: string;
  status: string;
  category: { name: string; parent: string | null } | null;
  /** This instructor's change in progress, if any. */
  openDraft: { id: string; status: DraftStatus } | null;
  /** False for a course imported from a lesson package that has never been changed in the builder. */
  builtHere: boolean;
}

/** A published course and who teaches it, for Admin › Courses. */
export interface AdminCourseRow {
  slug: string;
  title: string;
  status: string;
  category: { name: string; parent: string | null } | null;
  instructor: { id: string; name: string; email: string };
  /** The instructor's change being made in the builder (by whom, and where it is). */
  openDraft: { id: string; author: string; status: DraftStatus } | null;
  /** A reviewer's direct edit that isn't published yet; `mine` when it is the viewer's. */
  staffEdit: { id: string; author: string; mine: boolean } | null;
  /** Learners enrolled (free or paid) and orders placed (any outcome): a course with either can't be deleted. */
  learners: number;
  purchases: number;
}

/** Someone a course can be assigned to. */
export interface InstructorOption {
  id: string;
  name: string;
  email: string;
}

// ------------------------------------------------------------------------------------------------ who may do what

/** A reviewer's direct edit (FR-ADM-003) is published without the review page, where a missing category is chosen or created. */
export const CATEGORY_NEEDED = 'Choose one of the existing categories for the course.';

/** Instructors build courses. */
export const canTeach = (roles: readonly UserRole[]) => roles.includes('INSTRUCTOR');

/** Admins and content moderators review courses (finance and support admins don't). */
export const canReview = (roles: readonly UserRole[], adminRole: AdminRole | null) =>
  roles.includes('ADMIN') && (adminRole === null || adminRole === 'SUPER_ADMIN' || adminRole === 'CONTENT_MODERATOR');

// ------------------------------------------------------------------------------------------------ limits and checks

/**
 * "Free preview pages: All": every page of the course is free, however many it has (a number larger than any course).
 * Otherwise the instructor chooses the number of pages, from 0 up.
 */
export const PREVIEW_ALL = 10_000;

/** The preview setting as a reader sees it: "all pages", "first 3 pages" or "none". */
export const previewLabel = (n: number) => (n >= PREVIEW_ALL ? 'all pages' : n > 0 ? `first ${n} page${n === 1 ? '' : 's'}` : 'none');

/** Whether the page at `index` (counted through the course) is a free preview: its own choice, or else one of the first pages. */
export const isFreePage = (page: Pick<DraftPage, 'preview'>, index: number, previewPages: number) => page.preview ?? index < previewPages;

/** The ids of the pages anyone can open without enrolling (FR-DSC-005, FR-INS-004). */
export const freePageIds = (content: DraftContent, previewPages: number): string[] =>
  allPages(content)
    .filter((p, i) => isFreePage(p, i, previewPages))
    .map((p) => p.id);

/** Mark a page as a free preview, or not. A choice that matches the first pages rule needs no mark of its own. */
export function setFreePage(content: DraftContent, pageId: string, free: boolean, previewPages: number): void {
  const pages = allPages(content);
  const i = pages.findIndex((p) => p.id === pageId);
  if (i < 0) return;
  if (free === i < previewPages) delete pages[i].preview;
  else pages[i].preview = free;
}

/** The free previews of a draft as a reader sees them: previewLabel, or "3 of 12 pages" when pages were chosen one by one. */
export function previewSummary(content: DraftContent, previewPages: number): string {
  const pages = allPages(content);
  if (!pages.some((p) => p.preview !== undefined)) return previewLabel(previewPages);
  const free = freePageIds(content, previewPages).length;
  return free === 0 ? 'none' : free === pages.length ? 'all pages' : `${free} of ${pages.length} pages`;
}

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

/** Course thumbnails (FR-INS-005): what is accepted, and the 16:9 size they are saved at. */
export const THUMBNAIL = { bytes: 5 * 1024 * 1024, minWidth: 640, minHeight: 360, width: 1280, height: 720 } as const;
/** The address of an uploaded thumbnail. */
export const COURSE_THUMBNAIL = /^\/media\/courses\/[a-z0-9]{1,40}-[a-f0-9]{16}\.webp$/;

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Ids of modules, lessons and pages: random ones from newItemId, or the ids of an imported package ("c1-m1-intro"). */
export const ITEM_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$/;
export const FILE_NAME = /^[A-Za-z_][A-Za-z0-9_-]{0,39}$/;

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
    .replace(/#/g, 'sharp')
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
      // Named like the lessons and pages the builder adds, so no placeholder text (such as "Welcome") reaches learners.
      lessons: [{ id: newItemId(), title: 'Lesson 1.1', pages: [{ id: newItemId(), title: 'New page', kind: 'text', markdown: '' }] }],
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
    const s = str(v, what, 48);
    if (!ITEM_ID.test(s)) fail(`${what} is not a valid id`);
    return s;
  };
  const int = (v: unknown, what: string, min: number, max: number) => {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) fail(`${what} must be a whole number from ${min} to ${max}`);
    return v as number;
  };

  /** Only the allowed keys, each a plain JSON value, within a size limit; undefined when there are none. */
  const extras = (v: unknown, what: string, keys: readonly string[], max: number): Record<string, unknown> | undefined => {
    // Anything but an object is not settings from a package: drop it, like other fields the builder doesn't use.
    if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
    const o = v as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const k of keys) if (o[k] !== undefined) out[k] = o[k];
    if (!Object.keys(out).length) return undefined;
    let json = '';
    try {
      json = JSON.stringify(out);
    } catch {
      fail(`${what} are not plain data`);
    }
    if (json.length > max) fail(`${what} are longer than ${max} characters`);
    return JSON.parse(json) as Record<string, unknown>;
  };
  const html = (v: unknown) => (v === 'html' ? { format: 'html' as const } : {});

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
      ...withExtra(extras(m.extra, `module ${mi + 1} settings`, MODULE_EXTRAS, 200)),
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
            if (kind !== 'text' && kind !== 'code' && kind !== 'lab' && kind !== 'project' && kind !== 'quiz' && kind !== 'assignment') fail(`${at} has an unknown kind`);
            const page: DraftPage = {
              id: unique(id(p.id, `${at} id`)),
              title: str(p.title, `${at} title`, LIMITS.title),
              kind: kind as DraftPageKind,
              markdown: str(p.markdown, `${at} text`, LIMITS.markdown, true),
              ...(typeof p.preview === 'boolean' ? { preview: p.preview } : {}),
              ...html(p.format),
              ...withExtra(extras(p.extra, `${at} player settings`, PAGE_EXTRAS, LIMITS.code * 4)),
            };
            const video = str(p.videoUrl, `${at} video link`, 300, true).trim();
            if (video) {
              if (!isVideoAddress(video)) fail(`${at}: the video must be a YouTube or Vimeo link, or an https address of an .m3u8 stream or an .mp4 or .webm file`);
              page.videoUrl = video;
            }
            // Captions are kept as typed, so a half-filled row still saves; the submit checks (draftProblems) ask for complete ones.
            if (p.captions !== undefined && p.captions !== null) {
              if (!Array.isArray(p.captions)) fail(`${at} captions must be a list`);
              if ((p.captions as unknown[]).length > VIDEO_LIMITS.captions) fail(`${at}: at most ${VIDEO_LIMITS.captions} captions files`);
              const captions = (p.captions as unknown[]).map((c, ci) => {
                const o = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
                return {
                  lang: str(o.lang, `${at} captions ${ci + 1} language`, 12, true).trim(),
                  label: str(o.label, `${at} captions ${ci + 1} name`, VIDEO_LIMITS.captionLabel, true),
                  url: str(o.url, `${at} captions ${ci + 1} address`, VIDEO_LIMITS.url, true).trim(),
                };
              });
              if (captions.length) page.captions = captions;
            }
            if (p.resources !== undefined && p.resources !== null && kind !== 'quiz') {
              if (!Array.isArray(p.resources)) fail(`${at} downloads must be a list`);
              if ((p.resources as unknown[]).length > RESOURCE_LIMITS.perPage) fail(`${at}: at most ${RESOURCE_LIMITS.perPage} downloads on a page`);
              const resources = (p.resources as unknown[]).map((r, ri) => {
                const o = obj(r, `${at} download ${ri + 1}`);
                const file = str(o.file, `${at} download ${ri + 1} file`, 40);
                if (!RESOURCE_FILE.test(file)) fail(`${at}: download ${ri + 1} is not a file uploaded to Qademy`);
                const size = o.size;
                if (typeof size !== 'number' || !Number.isInteger(size) || size < 0 || size > RESOURCE_LIMITS.bytes) fail(`${at}: download ${ri + 1} has a wrong size`);
                // The name keeps the file's own extension, so a download always opens as what it is.
                const ext = extensionOf(file);
                let name = cleanResourceName(str(o.name, `${at} download ${ri + 1} name`, RESOURCE_LIMITS.name * 2, true));
                if (extensionOf(name) !== ext) name = cleanResourceName(`${name.replace(/\.$/, '')}.${ext}`);
                return { id: unique(id(o.id, `${at} download ${ri + 1} id`)), name, file, size: size as number } satisfies DraftResource;
              });
              if (resources.length) page.resources = resources;
            }
            if (kind === 'code' || kind === 'lab') {
              const file = str(p.file, `${at} file name`, 40, true).trim();
              if (file && !FILE_NAME.test(file)) fail(`${at}: the file name may only use letters, digits, _ and -`);
              if (file) page.file = file;
              page.code = str(p.code, `${at} code`, LIMITS.code, true);
              // Labs have a sample solution; some imported code pages ("practice") have one too.
              const solution = str(p.solution, `${at} solution`, LIMITS.code, true);
              if (kind === 'lab' || (solution && p.format === 'html')) page.solution = solution;
              if (kind === 'lab' && p.checks !== undefined && p.checks !== null) {
                const checks = arr(p.checks, `${at} checks`, CHECK_LIMITS.perPage).map((cv, ci): CodeCheck => {
                  const c = obj(cv, `${at} check ${ci + 1}`);
                  const given = str(c.input, `${at} check ${ci + 1} input`, CHECK_LIMITS.input, true);
                  return {
                    name: str(c.name, `${at} check ${ci + 1} name`, CHECK_LIMITS.name, true),
                    ...(given ? { input: given } : {}),
                    expected: str(c.expected, `${at} check ${ci + 1} expected output`, CHECK_LIMITS.expected, true),
                    ...(c.match === 'contains' ? { match: 'contains' as const } : {}),
                    ...(c.hidden === true ? { hidden: true as const } : {}),
                  };
                });
                if (checks.length) page.checks = checks;
              }
            }
            if (kind === 'project') {
              const read = readProject(p.project);
              if (read.ok) page.project = read.project;
              else fail(`${at}: ${read.message}`);
            }
            if (kind === 'assignment') {
              const a = obj(p.assignment, `${at} assignment`);
              const accepts = obj(a.accepts, `${at} assignment: what learners hand in`);
              page.assignment = {
                points: int(a.points, `${at} points`, 1, ASSIGNMENT_LIMITS.points),
                pass: int(a.pass, `${at} pass mark`, 1, 100),
                accepts: { text: accepts.text === true, link: accepts.link === true, files: accepts.files === true },
                reviewer: a.reviewer === 'peers' ? 'peers' : 'instructor',
                peerReviews: int(a.peerReviews ?? 2, `${at} number of peer grades`, 1, ASSIGNMENT_LIMITS.peerReviews),
                rubric: str(a.rubric, `${at} grading guide`, ASSIGNMENT_LIMITS.rubric, true) || undefined,
              };
            }
            if (kind === 'quiz') {
              const q = obj(p.quiz, `${at} quiz`);
              page.quiz = {
                kind: q.kind === 'Test' ? 'Test' : 'Quiz',
                minutes: int(q.minutes, `${at} time limit`, 0, 240),
                pass: int(q.pass, `${at} pass mark`, 1, 100),
                intro: str(q.intro, `${at} introduction`, 2000, true) || undefined,
                ...(q.proctored === true ? { proctored: true } : {}),
                ...html(q.format),
                questions: arr(q.questions, `${at} questions`, LIMITS.questions).map((qv, qi) => {
                  const qq = obj(qv, `${at} question ${qi + 1}`);
                  if (qq.type !== undefined && !QUESTION_TYPES.some((t) => t.value === qq.type)) fail(`${at} question ${qi + 1} has an unknown kind`);
                  const type = qq.type as QuestionType | undefined;
                  if (type === 'blank-typed') {
                    // The learner types the answer: accepted answers instead of choices.
                    const accept = arr(qq.accept, `${at} question ${qi + 1} accepted answers`, LIMITS.options).map((a, ai) =>
                      str(a, `${at} question ${qi + 1} accepted answer ${ai + 1}`, 200, true),
                    );
                    return {
                      type,
                      q: str(qq.q, `${at} question ${qi + 1}`, 10_000),
                      options: [],
                      answer: [],
                      accept,
                      ...(qq.matchCase === true ? { matchCase: true } : {}),
                      explain: str(qq.explain, `${at} question ${qi + 1} explanation`, 10_000, true) || undefined,
                      ...withExtra(extras(qq.extra, `${at} question ${qi + 1} settings`, QUESTION_EXTRAS, 2000)),
                    };
                  }
                  if (type === 'true-false') {
                    // The choices are always True and False; one of them is right.
                    const right = arr(qq.answer, `${at} question ${qi + 1} answers`, 1).map((a) => int(a, `${at} question ${qi + 1} answer`, 0, 1));
                    return {
                      type,
                      q: str(qq.q, `${at} question ${qi + 1}`, 10_000),
                      options: [...TRUE_FALSE_OPTIONS],
                      answer: right.length ? [right[0]!] : [],
                      explain: str(qq.explain, `${at} question ${qi + 1} explanation`, 10_000, true) || undefined,
                      ...withExtra(extras(qq.extra, `${at} question ${qi + 1} settings`, QUESTION_EXTRAS, 2000)),
                    };
                  }
                  const options = arr(qq.options, `${at} question ${qi + 1} choices`, LIMITS.options).map((o, oi) =>
                    str(o, `${at} question ${qi + 1} choice ${oi + 1}`, 1000),
                  );
                  const answer = arr(qq.answer, `${at} question ${qi + 1} answers`, LIMITS.options).map((a) =>
                    int(a, `${at} question ${qi + 1} answer`, 0, Math.max(0, options.length - 1)),
                  );
                  return {
                    ...(type ? { type } : {}),
                    q: str(qq.q, `${at} question ${qi + 1}`, 10_000),
                    options,
                    answer: [...new Set(answer)].sort((a, b) => a - b),
                    explain: str(qq.explain, `${at} question ${qi + 1} explanation`, 10_000, true) || undefined,
                    ...withExtra(extras(qq.extra, `${at} question ${qi + 1} settings`, QUESTION_EXTRAS, 2000)),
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
  return {
    modules,
    ...(root.source === 'package' ? { source: 'package' as const } : {}),
    ...withExtra(extras(root.extra, 'course settings', COURSE_EXTRAS, LIMITS.code)),
  };
}

const withExtra = (extra: Record<string, unknown> | undefined) => (extra ? { extra } : {});

/** The fewest pages (lessons, exercises or quizzes, of any kind) a course can be submitted or published with. */
export const MIN_PAGES = 1;
export const MIN_PAGES_PROBLEM = 'A course needs at least one page.';
/** Why the course can't be submitted or published for its size, or null when it has enough pages. */
export const pageCountProblem = (content: DraftContent): string | null => (allPages(content).length < MIN_PAGES ? MIN_PAGES_PROBLEM : null);

/** What still stops a draft from being submitted for review (empty when it is ready). */
export function draftProblems(details: DraftDetails, content: DraftContent): string[] {
  const out: string[] = [];
  if (!details.title.trim()) out.push('Give the course a title.');
  if (!SLUG.test(details.slug)) out.push('The web address may only use lowercase letters, digits and single dashes.');
  if (!details.subtitle.trim()) out.push('Add a subtitle: one sentence shown on the course card.');
  if (details.description.trim().length < 50) out.push('Add a description of at least 50 characters for the course page.');
  if (!details.outcomes.some((o) => o.trim())) out.push('List at least one thing learners will be able to do.');
  if (details.promoVideoUrl?.trim() && !isVideoAddress(details.promoVideoUrl.trim())) out.push(`Promo video: ${VIDEO_ADDRESS_HELP}`);
  if (details.promoCaptions?.length) {
    if (!takesSubtitles(details.promoVideoUrl)) out.push('Promo video: subtitles need a hosted video file or stream (YouTube and Vimeo show their own).');
    for (const problem of captionProblems(details.promoCaptions, 'Promo video')) out.push(`${problem}.`);
  }
  out.push(...translationProblems(details.translations, details.language ?? 'en'));
  const tooSmall = pageCountProblem(content);
  if (tooSmall) out.push(tooSmall);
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
        if (p.kind === 'assignment') {
          if (!p.markdown.trim()) add(`${at}: write the brief: what learners should do and hand in.`);
          const a = p.assignment;
          if (!a || !(a.accepts.text || a.accepts.link || a.accepts.files)) add(`${at}: choose what learners hand in: text, a link or files.`);
        } else if (p.kind !== 'quiz' && !p.markdown.trim() && !p.videoUrl) add(`${at}: the page is empty.`);
        if (p.captions?.length) {
          if (!p.videoUrl || VIDEO_URL.test(p.videoUrl) || !videoFileKind(p.videoUrl)) add(`${at}: captions need a hosted video file or stream (YouTube and Vimeo show their own).`);
          for (const problem of captionProblems(p.captions, at)) add(`${problem}.`);
        }
        if ((p.kind === 'code' || p.kind === 'lab') && details.codeLanguage === 'NONE') add(`${at}: the course has no code language, so it can't have code pages.`);
        // Imported pages may give the code as several files (extra.files) instead.
        const files = Array.isArray(p.extra?.files) || (p.extra?.files && typeof p.extra.files === 'object');
        if ((p.kind === 'code' || p.kind === 'lab') && !p.code?.trim() && !files) add(`${at}: add the starting code.`);
        if (p.kind === 'lab' && !p.solution?.trim() && !files) add(`${at}: add a sample solution for the lab.`);
        if (p.kind === 'lab' && p.checks?.length) {
          if (files) add(`${at}: a lab with several code files can't have checks.`);
          p.checks.forEach((c, ci) => {
            if (!c.expected.trim()) add(`${at}, check ${ci + 1}: say what the program should print.`);
          });
        }
        if (p.kind === 'project') for (const problem of p.project ? projectProblems(p.project) : ['add the app.']) add(`${at}: ${problem}`);
        if (p.kind === 'quiz') {
          const qs = p.quiz?.questions ?? [];
          if (!qs.length) add(`${at}: add at least one question.`);
          if (p.quiz?.proctored && !p.quiz.minutes) add(`${at}: a proctored exam needs a time limit.`);
          qs.forEach((q, qi) => {
            const type = questionType(q);
            const where = `${at}, question ${qi + 1}`;
            if (!q.q.trim()) add(`${where}: write the question.`);
            else if ((type === 'blank-choice' || type === 'blank-typed') && !BLANK_MARK.test(q.q)) add(`${where}: mark the blank with ___ (three underscores).`);
            if (type === 'blank-typed') {
              if (!(q.accept ?? []).some((a) => a.trim())) add(`${where}: give at least one accepted answer.`);
            } else if (type === 'true-false') {
              if (q.answer.length !== 1) add(`${where}: say whether the statement is true or false.`);
            } else {
              if (q.options.filter((o) => o.trim()).length < 2 || q.options.some((o) => !o.trim())) add(`${where}: give at least two choices, none of them empty.`);
              if (!q.answer.length) add(`${where}: mark the right answer.`);
              else if (type === 'blank-choice' && q.answer.length > 1) add(`${where}: mark only the one choice that fills the blank.`);
            }
          });
        }
      });
    });
  });
  return out;
}
