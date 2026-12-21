/**
 * The quality checklist reviewers go through before they decide on a submitted course (FR-ADM-004). A course is approved
 * only when every point that applies to it is OK; a point that needs changes goes back to the instructor with what to
 * change. The builder shows instructors the same list, so they know what is checked.
 *
 * What a computer can check (missing titles, empty pages, quizzes without answers) is already checked when the course is
 * submitted (draftProblems); these are the points that need a person.
 */
import { allPages, type DraftContent } from './course-builder';

export const REVIEW_ITEMS = [
  { key: 'details', title: 'Title and details', help: 'The title, description, outcomes, level and language say honestly what the course teaches and who it is for.' },
  { key: 'content', title: 'Accurate and complete', help: 'The lessons are correct and up to date, and cover everything the outcomes promise.' },
  { key: 'structure', title: 'Structure', help: 'Modules and lessons build on each other in a sensible order, with titles that say what is in them.' },
  { key: 'language', title: 'Clear writing', help: 'The text is easy to follow in the course’s language, without distracting spelling or grammar mistakes.' },
  { key: 'media', title: 'Pictures, videos and files', help: 'Pictures and text are readable, videos play with clear sound, and links and downloads open.' },
  { key: 'practice', title: 'Code, labs and quizzes', help: 'Examples and sample solutions run, quiz questions are clear and marked with the right answers, and assignments say what to hand in and how it is graded.' },
  { key: 'offer', title: 'Price and free previews', help: 'The price suits the length and depth of the course, and the free pages give a fair idea of it.' },
  { key: 'rights', title: 'Original work', help: 'The content is the instructor’s own or used with permission: nothing copied from books, sites or other courses.' },
  { key: 'safety', title: 'Safe and respectful', help: 'Nothing offensive, misleading or illegal, no advertising, and no one’s personal details or passwords.' },
] as const;

export type ReviewItemKey = (typeof REVIEW_ITEMS)[number]['key'];

export interface ReviewItemState {
  /** Not checked yet when left out. */
  result?: 'ok' | 'fix';
  /** What the instructor should change, for `fix`. */
  note?: string;
  /** What the reviewer asked for on this point the last time the course was sent back. */
  last?: string;
}
export type ReviewChecklist = Partial<Record<ReviewItemKey, ReviewItemState>>;

export const REVIEW_NOTE_LIMITS = { min: 10, max: 500 } as const;

/** The points that apply to a course: one without code, labs or quizzes has nothing to check there. */
export function reviewItems(content: DraftContent) {
  const practice = allPages(content).some((p) => p.kind !== 'text');
  return REVIEW_ITEMS.filter((i) => i.key !== 'practice' || practice);
}

/** A checklist from outside, or from the database: only known points and values. Throws on anything else. */
export function parseChecklist(raw: unknown): ReviewChecklist {
  if (raw === null || raw === undefined) return {};
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new Error('the checklist is not an object');
  const out: ReviewChecklist = {};
  for (const [key, value] of Object.entries(raw)) {
    const item = REVIEW_ITEMS.find((i) => i.key === key);
    if (!item) throw new Error(`there is no point called “${key.slice(0, 40)}”`);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(`“${item.title}” is not an object`);
    const { result, note, last } = value as Record<string, unknown>;
    if (result !== undefined && result !== 'ok' && result !== 'fix') throw new Error(`“${item.title}” must be ok or fix`);
    for (const text of [note, last]) if (text !== undefined && typeof text !== 'string') throw new Error(`the note on “${item.title}” is not text`);
    const clean = ((note as string | undefined) ?? '').trim();
    if (clean.length > REVIEW_NOTE_LIMITS.max) throw new Error(`the note on “${item.title}” is longer than ${REVIEW_NOTE_LIMITS.max} characters`);
    out[item.key] = { ...(result ? { result } : {}), ...(clean ? { note: clean } : {}), ...(last ? { last: last as string } : {}) };
  }
  return out;
}

/** Why a course can't be approved with this checklist yet; null when every point is OK. */
export function checklistProblem(content: DraftContent, checklist: ReviewChecklist): string | null {
  const items = reviewItems(content);
  const fix = items.filter((i) => checklist[i.key]?.result === 'fix');
  if (fix.length) return `${fix.map((i) => `“${i.title}”`).join(', ')} need${fix.length === 1 ? 's' : ''} changes: send the course back, or mark ${fix.length === 1 ? 'it' : 'them'} OK.`;
  const left = items.filter((i) => checklist[i.key]?.result !== 'ok').length;
  return left ? `Go through the quality checklist first: ${left} of ${items.length} points ${left === 1 ? 'is' : 'are'} not checked yet.` : null;
}

/** Why a course can't be sent back yet: every point that needs changes says what, and there is a point or a note. */
export function rejectionProblem(content: DraftContent, checklist: ReviewChecklist, note: string): string | null {
  const fix = reviewItems(content).filter((i) => checklist[i.key]?.result === 'fix');
  const silent = fix.find((i) => (checklist[i.key]?.note ?? '').trim().length < REVIEW_NOTE_LIMITS.min);
  if (silent) return `Say what to change for “${silent.title}” (at least ${REVIEW_NOTE_LIMITS.min} characters).`;
  const length = note.trim().length;
  if (length < 10 && (!fix.length || length > 0)) return 'Tell the instructor what to change (at least 10 characters).';
  return null;
}

/** The reason an instructor gets: the reviewer's note, then each point that needs changes. */
export function rejectionReason(content: DraftContent, checklist: ReviewChecklist, note: string): string {
  const points = reviewItems(content).filter((i) => checklist[i.key]?.result === 'fix').map((i) => `${i.title}: ${checklist[i.key]!.note!.trim()}`);
  return [note.trim(), ...points].filter(Boolean).join('\n\n');
}

/** The checklist of a course submitted again: nothing is checked yet, and what was asked for last time is kept to compare. */
export function resubmitted(checklist: ReviewChecklist): ReviewChecklist {
  const out: ReviewChecklist = {};
  for (const { key } of REVIEW_ITEMS) {
    const state = checklist[key];
    const last = state?.result === 'fix' ? state.note : state?.result === undefined ? state?.last : undefined;
    if (last) out[key] = { last };
  }
  return out;
}

/** A review stopped half-way (the instructor took the course back): what was checked so far no longer counts. */
export function unfinished(checklist: ReviewChecklist): ReviewChecklist {
  const out: ReviewChecklist = {};
  for (const { key } of REVIEW_ITEMS) if (checklist[key]?.last) out[key] = { last: checklist[key]!.last };
  return out;
}
