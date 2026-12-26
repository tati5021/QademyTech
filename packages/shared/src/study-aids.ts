/**
 * The AI tutor (FR-ADV-001), lecture summaries (FR-ADV-002), and practice questions and flashcards (FR-ADV-003). What a
 * model writes and what an instructor edits go through the same checks here.
 */
export const TUTOR_LIMITS = {
  question: 1000,
  /** Earlier questions and answers sent along, so "and why?" is understood. */
  turns: 6,
  answer: 6000,
  /** Questions one learner may ask in 24 hours. */
  perDay: 40,
} as const;

export interface TutorTurn {
  question: string;
  answer: string;
}
/** Where an answer comes from: a page and, for something said in its video, when. */
export interface TutorSource {
  n: number;
  pageId: string;
  title: string;
  seconds: number | null;
}
/** What POST /learning/courses/:slug/tutor streams, one JSON object an event. */
export type TutorEvent = { type: 'text'; text: string } | { type: 'source'; source: TutorSource } | { type: 'done'; left: number } | { type: 'error'; message: string };

/** Whether this server has AI; `standIn` when a program without AI answers, for development. */
export interface AiAvailable {
  on: boolean;
  standIn: boolean;
}
/** GET /learning/courses/:slug/study: what the AI features offer this learner in the course. */
export interface CourseStudy {
  tutor: AiAvailable;
  /** Pages with approved practice. */
  practicePageIds: string[];
}

export interface LectureSummary {
  overview: string;
  points: string[];
}
export interface PracticeQuestion {
  q: string;
  options: string[];
  /** Index of the right choice. */
  answer: number;
  explain: string;
}
export interface Flashcard {
  front: string;
  back: string;
}
export const STUDY_AID_LIMITS = { overview: 600, point: 300, points: 8, q: 500, option: 200, options: 6, explain: 600, front: 300, back: 600, /** Shortest text worth a summary or practice, in characters. */ minText: 200 } as const;

export type StudyAidKind = 'SUMMARY' | 'QUESTION' | 'CARD';
/** PROPOSED: the instructor hasn't approved it, so no learner sees it. */
export type StudyAidStatus = 'PROPOSED' | 'APPROVED' | 'HIDDEN';
export type StudyAidData = LectureSummary | PracticeQuestion | Flashcard;
export type StudyAidWhat = 'summary' | 'practice';

export interface StudyAidItem {
  id: string;
  kind: StudyAidKind;
  status: StudyAidStatus;
  data: StudyAidData;
  edited: boolean;
  /** The lecture changed after this was written. */
  outdated: boolean;
  standIn: boolean;
}
export interface StudyAidRun {
  state: 'QUEUED' | 'RUNNING' | 'READY' | 'FAILED';
}
export interface StudyAidPage {
  pageId: string;
  title: string;
  lesson: string;
  hasVideo: boolean;
  /** Enough text or subtitles to work from. */
  canMake: boolean;
  summary: StudyAidItem | null;
  items: StudyAidItem[];
  runs: { summary: StudyAidRun | null; practice: StudyAidRun | null };
}
/** GET /studio/courses/:slug/study-aids */
export interface CourseStudyAids {
  slug: string;
  title: string;
  ai: AiAvailable;
  pages: StudyAidPage[];
}
/** GET /learning/courses/:slug/practice/:pageId */
export interface PagePractice {
  questions: (PracticeQuestion & { id: string })[];
  cards: (Flashcard & { id: string })[];
}

const clean = (v: unknown, max: number): string | null => {
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
  return s && s.length <= max ? s : null;
};

/** The data as this kind needs it, or null when something is missing, too long or contradictory. */
export function checkStudyAid(kind: StudyAidKind, value: unknown): StudyAidData | null {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const L = STUDY_AID_LIMITS;
  if (kind === 'SUMMARY') {
    const overview = clean(v.overview, L.overview);
    const points = Array.isArray(v.points) ? v.points.map((p) => clean(p, L.point)) : [];
    return overview && points.length && points.length <= L.points && points.every((p) => p !== null) ? { overview, points: points as string[] } : null;
  }
  if (kind === 'CARD') {
    const front = clean(v.front, L.front);
    const back = clean(v.back, L.back);
    return front && back ? { front, back } : null;
  }
  const q = clean(v.q, L.q);
  const explain = clean(v.explain, L.explain);
  const options = Array.isArray(v.options) ? v.options.map((o) => clean(o, L.option)) : [];
  if (!q || !explain || options.length < 2 || options.length > L.options || options.some((o) => o === null)) return null;
  if (new Set(options.map((o) => o!.toLowerCase())).size !== options.length) return null;
  const answer = v.answer;
  return typeof answer === 'number' && Number.isInteger(answer) && answer >= 0 && answer < options.length ? { q, options: options as string[], answer, explain } : null;
}

/** A learner's question with the turns before it, or what is wrong with it. */
export function checkTutorQuestion(body: unknown): { question: string; pageId: string | null; turns: TutorTurn[] } | { problem: string } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const question = typeof b.question === 'string' ? b.question.trim() : '';
  if (!question) return { problem: 'Type a question first.' };
  if (question.length > TUTOR_LIMITS.question) return { problem: `Keep your question to ${TUTOR_LIMITS.question} characters.` };
  const turns = (Array.isArray(b.turns) ? b.turns : [])
    .filter((t): t is TutorTurn => !!t && typeof t.question === 'string' && typeof t.answer === 'string' && !!t.question.trim() && !!t.answer.trim())
    .slice(-TUTOR_LIMITS.turns)
    .map((t) => ({ question: t.question.trim().slice(0, TUTOR_LIMITS.question), answer: t.answer.trim().slice(0, TUTOR_LIMITS.answer) }));
  return { question, pageId: typeof b.pageId === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(b.pageId) ? b.pageId : null, turns };
}
