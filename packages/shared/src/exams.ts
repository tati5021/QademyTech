/**
 * Proctored exams (FR-ADV-005): a quiz page whose author turned on "Proctored exam" is taken on a page of its own, in full
 * screen, with the learner's camera on. The site keeps a photo every so often and what happened (the learner left the
 * exam, the camera stopped, they tried to copy). Leaving too often hands the exam in. A pass counts only once the
 * course's instructor has looked at the photos and accepted it.
 *
 * A website can't lock a computer: other screens and phones are out of its reach, which is why a person reviews.
 */

export const EXAM_LIMITS = {
  /** Seconds between two photos. */
  photoEvery: 30,
  /** Largest photo accepted, in bytes: the page sends about 30 KB. */
  photoBytes: 300_000,
  /** Leaving the exam this many times hands it in. */
  leaves: 3,
  /** Exams a learner can start on one page in 24 hours. */
  startsPerDay: 3,
  /** Events kept for one exam, so a page can't fill the database. */
  events: 200,
  /** Days photos are kept after the exam was reviewed or ended without a pass, and at most after it started. */
  keepPhotosDays: 30,
  keepPhotosAtMostDays: 90,
  note: 1000,
  pageSize: 20,
} as const;

export const EXAM_PHOTO_FILE = /^[a-f0-9]{24}\.jpg$/;

/** OPEN: being taken. FAILED: below the pass mark, or handed in too late. REVIEW: passed, waiting for the instructor. */
export type ExamStatus = 'OPEN' | 'FAILED' | 'REVIEW' | 'ACCEPTED' | 'REJECTED';
export type ExamEnd = 'learner' | 'time' | 'leaving';

export const EXAM_STATUS_LABELS: Record<ExamStatus, string> = {
  OPEN: 'Being taken',
  FAILED: 'Not passed',
  REVIEW: 'Waiting for review',
  ACCEPTED: 'Accepted',
  REJECTED: 'Not accepted',
};

/** What the exam page reports. `left`: another tab, window or app, or full screen closed. */
export const EXAM_EVENTS = ['left', 'camera-off', 'camera-on', 'copy', 'reloaded'] as const;
export type ExamEventKind = (typeof EXAM_EVENTS)[number];
export const EXAM_EVENT_LABELS: Record<ExamEventKind, string> = {
  left: 'Left the exam (another window, or full screen closed)',
  'camera-off': 'The camera stopped',
  'camera-on': 'The camera came back',
  copy: 'Tried to copy, paste or print',
  reloaded: 'Opened the exam page again',
};
export const isExamEvent = (v: unknown): v is ExamEventKind => EXAM_EVENTS.includes(v as ExamEventKind);

/** The photos an exam of this length should have; fewer than two thirds of them is worth a look. */
export const photosExpected = (seconds: number) => Math.floor(Math.max(0, seconds) / EXAM_LIMITS.photoEvery) + 1;
export const photosMissing = (taken: number, seconds: number) => taken < Math.ceil((photosExpected(seconds) * 2) / 3);

/** What the instructor should look at first. */
export function examFlags(e: { events: { kind: string }[]; photos: number; seconds: number }): string[] {
  const count = (kind: ExamEventKind) => e.events.filter((x) => x.kind === kind).length;
  const flags: string[] = [];
  if (count('left')) flags.push('Left the exam');
  if (count('camera-off')) flags.push('The camera stopped');
  if (photosMissing(e.photos, e.seconds)) flags.push('Photos are missing');
  if (count('copy')) flags.push('Tried to copy');
  if (count('reloaded')) flags.push('Opened the page again');
  return flags;
}

export const EXAM_FILTERS = [
  { key: 'review', label: 'To review' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'rejected', label: 'Not accepted' },
  { key: 'failed', label: 'Not passed' },
] as const;
export type ExamFilter = (typeof EXAM_FILTERS)[number]['key'];
export const EXAM_FILTER_STATUS: Record<ExamFilter, ExamStatus> = { review: 'REVIEW', accepted: 'ACCEPTED', rejected: 'REJECTED', failed: 'FAILED' };

/** The instructor's decision: a reason is needed when the exam isn't accepted. */
export function checkExamDecision(body: unknown): { ok: true; accept: boolean; note: string | null } | { ok: false; message: string } {
  const b = (body ?? {}) as { accept?: unknown; note?: unknown };
  if (typeof b.accept !== 'boolean') return { ok: false, message: 'Say whether you accept this exam.' };
  if (b.note !== undefined && b.note !== null && typeof b.note !== 'string') return { ok: false, message: 'The note must be text.' };
  const note = (b.note ?? '').trim();
  if (note.length > EXAM_LIMITS.note) return { ok: false, message: `Keep the note under ${EXAM_LIMITS.note} characters.` };
  if (!b.accept && note.length < 10) return { ok: false, message: 'Tell the learner why, in at least 10 characters.' };
  return { ok: true, accept: b.accept, note: note || null };
}

/** A question as the exam page shows it: HTML from the course package, without its answer. */
export interface ExamQuestion {
  q: string;
  options: string[];
  typed: boolean;
  /** How many options are right; 0 for a typed answer. */
  choose: number;
}
/** One earlier exam, for the learner. */
export interface ExamTry {
  id: string;
  status: ExamStatus;
  startedAt: string;
  scorePct: number | null;
  endedBy: ExamEnd | null;
  note: string | null;
}
/** GET /api/learning/courses/:slug/exams/:pageId */
export interface ExamView {
  course: { slug: string; title: string };
  pageId: string;
  title: string;
  introHtml: string | null;
  questions: number;
  minutes: number;
  passPct: number;
  /** An exam started and not handed in yet: starting carries on with it. */
  open: boolean;
  /** Why a new exam can't be started now, or null. */
  blocked: 'review' | 'accepted' | 'limit' | null;
  tries: ExamTry[];
}
/** POST …/start */
export interface ExamPaper {
  id: string;
  endsAt: string;
  now: string;
  leavesLeft: number;
  questions: ExamQuestion[];
}
/** POST /api/learning/exams/:id/submit */
export interface ExamResult {
  status: ExamStatus;
  scorePct: number;
  passPct: number;
  correct: number;
  total: number;
  late: boolean;
  endedBy: ExamEnd;
}
export interface ExamSummary {
  id: string;
  learner: string;
  course: { slug: string; title: string };
  title: string;
  status: ExamStatus;
  startedAt: string;
  scorePct: number | null;
  flags: string[];
}
export interface ExamList {
  exams: ExamSummary[];
  counts: Record<ExamFilter, number>;
  nextCursor: string | null;
}
export interface ExamDetail extends ExamSummary {
  endedAt: string | null;
  endedBy: ExamEnd | null;
  passPct: number;
  correct: number | null;
  total: number | null;
  events: { kind: ExamEventKind; at: string }[];
  /** Empty once they were deleted. */
  photos: { file: string; at: string }[];
  photosDeleted: boolean;
  note: string | null;
  reviewedAt: string | null;
}
