/**
 * Assignments: instructors set them in the course builder (FR-INS-007), learners enrolled in the course hand in their
 * work in the player (FR-LRN-008), and the instructor, or other learners when the assignment says so, grade it with
 * written feedback (FR-INS-016). A pass (the score at or above the pass mark) completes the page.
 *
 * One piece of work per learner per assignment. It can be changed until it is graded; work the instructor sends back
 * for changes can be handed in again. With peer grading, each piece of work is graded by `peerReviews` other learners
 * who have handed in their own; its grade is the average of theirs, and the instructor can still grade it instead.
 */
import type { AssignmentAccepts, AssignmentReviewer } from './course-builder';
import { extensionOf, RESOURCE_TYPES } from './resources';

export const SUBMISSION_LIMITS = {
  /** Characters of written work. */
  text: 20_000,
  /** Characters of a link. */
  link: 500,
  /** Files handed in with one piece of work. */
  files: 5,
  /** Largest file, in bytes (20 MB). */
  bytes: 20 * 1024 * 1024,
  /** Characters of feedback. */
  feedback: 5000,
  /** Pieces of work in each page of the grading list. */
  pageSize: 25,
} as const;

/** The file types learners can hand in: the same as the files instructors give out (RESOURCE_TYPES). */
export const SUBMISSION_ACCEPT = Object.keys(RESOURCE_TYPES).map((e) => `.${e}`).join(',');
export const isSubmissionType = (name: string) => extensionOf(name) in RESOURCE_TYPES;

/** A stored file of handed-in work: 24 hex characters and an allowed extension. */
export const SUBMISSION_FILE = new RegExp(`^[a-f0-9]{24}\\.(${Object.keys(RESOURCE_TYPES).join('|')})$`);

/**
 * SUBMITTED: handed in, waiting for a grade. GRADED: graded (passed or not). RETURNED: the instructor sent it back
 * for changes, so the learner can hand it in again.
 */
export type SubmissionStatus = 'SUBMITTED' | 'GRADED' | 'RETURNED';

/** Plain text as people write it: no control characters, Unix line ends, at most two blank lines in a row, trimmed. */
const clean = (text: string) =>
  text
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();

type Checked<T> = ({ ok: true } & T) | { ok: false; message: string };

/**
 * The work as handed in: text, a link and the ids of files already uploaded, each only if the assignment takes it,
 * and at least one of them. Files are checked against the uploads by the API.
 */
export function checkSubmission(
  input: unknown,
  accepts: AssignmentAccepts,
): Checked<{ text: string | null; link: string | null; fileIds: string[] }> {
  const v = (input ?? {}) as Record<string, unknown>;
  for (const k of ['text', 'link'] as const)
    if (v[k] !== undefined && v[k] !== null && typeof v[k] !== 'string') return { ok: false, message: `Give the ${k} as text.` };
  const text = clean(typeof v.text === 'string' ? v.text : '');
  const link = (typeof v.link === 'string' ? v.link : '').trim();
  const files = v.fileIds ?? [];
  if (!Array.isArray(files) || files.some((f) => typeof f !== 'string')) return { ok: false, message: 'Give the files as a list.' };
  const fileIds = [...new Set(files as string[])];

  if (text && !accepts.text) return { ok: false, message: 'This assignment doesn’t take written work.' };
  if (link && !accepts.link) return { ok: false, message: 'This assignment doesn’t take a link.' };
  if (fileIds.length && !accepts.files) return { ok: false, message: 'This assignment doesn’t take files.' };
  if (text.length > SUBMISSION_LIMITS.text)
    return { ok: false, message: `Keep your written work to ${SUBMISSION_LIMITS.text.toLocaleString('en-IN')} characters.` };
  if (link) {
    if (link.length > SUBMISSION_LIMITS.link) return { ok: false, message: `Keep the link to ${SUBMISSION_LIMITS.link} characters.` };
    let url: URL | null = null;
    try {
      url = new URL(link);
    } catch {
      /* not a link */
    }
    if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:') || !url.hostname.includes('.'))
      return { ok: false, message: 'Give a full web address, starting with https://.' };
  }
  if (fileIds.length > SUBMISSION_LIMITS.files) return { ok: false, message: `Hand in at most ${SUBMISSION_LIMITS.files} files.` };
  if (!text && !link && !fileIds.length) return { ok: false, message: 'Add your work before handing it in.' };
  return { ok: true, text: text || null, link: link || null, fileIds };
}

/** A grade: a whole number of points from 0 to the assignment's points, and feedback (required when sending work back). */
export function checkGrade(
  input: unknown,
  points: number,
  { feedbackRequired = false, scoreRequired = true } = {},
): Checked<{ score: number | null; feedback: string | null }> {
  const v = (input ?? {}) as Record<string, unknown>;
  let score: number | null = null;
  if (scoreRequired) {
    if (typeof v.score !== 'number' || !Number.isInteger(v.score) || v.score < 0 || v.score > points)
      return { ok: false, message: `Give a whole number of points from 0 to ${points}.` };
    score = v.score;
  }
  if (v.feedback !== undefined && v.feedback !== null && typeof v.feedback !== 'string')
    return { ok: false, message: 'Write the feedback as text.' };
  const feedback = clean(typeof v.feedback === 'string' ? v.feedback : '');
  if (feedback.length > SUBMISSION_LIMITS.feedback)
    return { ok: false, message: `Keep the feedback to ${SUBMISSION_LIMITS.feedback.toLocaleString('en-IN')} characters.` };
  if (feedbackRequired && !feedback) return { ok: false, message: 'Say what to change.' };
  return { ok: true, score, feedback: feedback || null };
}

/** Whether a score passes: at least `pass` percent of the points. */
export const passes = (score: number, points: number, pass: number) => score * 100 >= pass * points;

/** The average of peer grades, rounded to whole points. */
export const peerGrade = (scores: number[]) => (scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0);

// ------------------------------------------------------------------------------------------------ API shapes

export interface SubmissionFileInfo {
  id: string;
  /** The name it was handed in as. */
  name: string;
  size: number;
  /** Where to download it (signed-in, for those allowed to see the work). */
  url: string;
}

/** An assignment as learners and graders see it. */
export interface AssignmentInfo {
  pageId: string;
  title: string;
  points: number;
  pass: number;
  accepts: AssignmentAccepts;
  reviewer: AssignmentReviewer;
  peerReviews: number;
  /** The grading guide, as HTML (rendered from the builder's Markdown), or null. */
  rubricHtml: string | null;
}

/** A peer's grade of a piece of work, as its author and the instructor see it (without the peer's name). */
export interface PeerGradeInfo {
  score: number;
  feedback: string;
  createdAt: string;
}

/** A learner's own work on an assignment. */
export interface MySubmission {
  id: string;
  status: SubmissionStatus;
  text: string | null;
  link: string | null;
  files: SubmissionFileInfo[];
  submittedAt: string;
  /** Set once graded. */
  score: number | null;
  passed: boolean | null;
  /** The instructor's feedback (for a grade or for changes asked for). */
  feedback: string | null;
  gradedAt: string | null;
  /** Graded by the instructor or by peers. */
  gradedBy: AssignmentReviewer | null;
  /** Peer grading: the grades given so far. */
  peerGrades: PeerGradeInfo[];
  /** It can still be changed and handed in again. */
  canEdit: boolean;
}

/** Peer grading, as one learner sees it. */
export interface PeerReviewState {
  /** They have handed in their own work, so may grade others'. */
  canReview: boolean;
  /** How many pieces of work they have graded. */
  given: number;
  /** Pieces of work waiting for a peer grade that they haven't graded. */
  waiting: number;
}

/** GET /api/learning/courses/:slug/assignments/:pageId */
export interface AssignmentView {
  assignment: AssignmentInfo;
  mine: MySubmission | null;
  peer: PeerReviewState | null;
}

/** A piece of work to grade, as a peer sees it: no author's name. */
export interface PeerTask {
  submissionId: string;
  text: string | null;
  link: string | null;
  files: SubmissionFileInfo[];
  submittedAt: string;
}

/** A piece of work in the instructor's grading list. */
export interface SubmissionSummary {
  id: string;
  status: SubmissionStatus;
  course: { slug: string; title: string };
  assignment: { pageId: string; title: string; points: number; reviewer: AssignmentReviewer };
  /** The learner's full name; instructors don't see learners' email addresses. */
  learner: { name: string };
  submittedAt: string;
  score: number | null;
  peerGrades: number;
}

export interface SubmissionList {
  submissions: SubmissionSummary[];
  /** Counts by status, over all the instructor's courses (or the chosen one). */
  counts: Record<SubmissionStatus, number>;
  courses: { slug: string; title: string }[];
  nextCursor: string | null;
}

/** One piece of work, as its grader sees it. */
export interface SubmissionDetail extends SubmissionSummary {
  assignmentInfo: AssignmentInfo;
  text: string | null;
  link: string | null;
  files: SubmissionFileInfo[];
  feedback: string | null;
  gradedAt: string | null;
  passed: boolean | null;
  peerGradesGiven: PeerGradeInfo[];
}

/** Filters of the grading list: work to grade (handed in), graded, sent back, or all. */
export type SubmissionFilter = 'to-grade' | 'graded' | 'returned' | 'all';
export const SUBMISSION_FILTERS: { key: SubmissionFilter; label: string }[] = [
  { key: 'to-grade', label: 'To grade' },
  { key: 'returned', label: 'Sent back' },
  { key: 'graded', label: 'Graded' },
  { key: 'all', label: 'All' },
];
export const STATUS_LABELS: Record<SubmissionStatus, string> = {
  SUBMITTED: 'Waiting for a grade',
  GRADED: 'Graded',
  RETURNED: 'Sent back for changes',
};
