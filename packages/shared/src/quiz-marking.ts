/**
 * Quizzes and tests are marked on the server (FR-LRN-007, finding F-12). An enrolled learner's player gets the questions
 * without their answers and explanations; it sends the learner's answers, the server marks them against the course
 * package and records the score, and only then returns the right answers and explanations for the answer review.
 *
 * The rules are the course player's own: a typed blank is right when it matches one of the accepted answers (spaces at
 * the ends and doubled spaces ignored, and letter case too unless the question says matchCase); any other question is
 * right when exactly the right options are chosen.
 */

export const QUIZ_LIMITS = {
  /** Longest typed answer accepted, in characters. */
  typedMax: 500,
  /** Seconds allowed after a time limit runs out for the answers to reach the server. */
  graceSeconds: 30,
} as const;

/** One question as the course package has it (only the parts marking needs). */
export interface MarkableQuestion {
  options?: unknown;
  answer?: unknown;
  typed?: unknown;
  accept?: unknown;
  matchCase?: unknown;
  explain?: unknown;
  [key: string]: unknown;
}

/** A learner's answer to one question: the numbers of the options chosen, or the text typed (in a list of one). */
export type QuizAnswer = number[] | string[];

/** What the answer review needs for one question, sent once the answers are marked. */
export interface QuizKey {
  answer: number[];
  accept?: string[];
  explain?: string;
}

const numbers = (v: unknown): number[] => (Array.isArray(v) ? v.filter((n): n is number => Number.isInteger(n)) : []);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);
const optionCount = (q: MarkableQuestion) => (Array.isArray(q.options) ? q.options.length : 0);

/** Why the answers can't be marked, or null when they can: one answer per question, of the question's kind. */
export function checkQuizAnswers(questions: MarkableQuestion[], answers: unknown): string | null {
  if (!Array.isArray(answers)) return 'Send one answer for each question.';
  if (answers.length !== questions.length) return `This quiz has ${questions.length} questions; ${answers.length} answers were sent.`;
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i], a = answers[i];
    if (!Array.isArray(a)) return `The answer to question ${i + 1} must be a list.`;
    if (q.typed) {
      if (a.length > 1 || a.some((s) => typeof s !== 'string')) return `Question ${i + 1} takes one typed answer.`;
      if (a.length && (a[0] as string).length > QUIZ_LIMITS.typedMax) return `The answer to question ${i + 1} is longer than ${QUIZ_LIMITS.typedMax} characters.`;
      continue;
    }
    const n = optionCount(q);
    if (a.some((x) => !Number.isInteger(x) || x < 0 || x >= n)) return `Question ${i + 1} has options 0 to ${n - 1}.`;
    if (new Set(a).size !== a.length) return `The answer to question ${i + 1} names an option twice.`;
  }
  return null;
}

const normal = (q: MarkableQuestion, s: unknown) => {
  const t = String(s ?? '').trim().replace(/\s+/g, ' ');
  return q.matchCase ? t : t.toLowerCase();
};

/** Whether one answer is right. */
export function isRightAnswer(q: MarkableQuestion, a: QuizAnswer): boolean {
  if (q.typed) return a.length === 1 && strings(q.accept).some((x) => normal(q, x) === normal(q, a[0]));
  const right = numbers(q.answer);
  return a.length === right.length && a.every((x) => right.includes(x as number));
}

/** Mark checked answers: how many are right, the score in whole percent, and which ones. */
export function markQuiz(questions: MarkableQuestion[], answers: QuizAnswer[]): { correct: number; total: number; pct: number; right: boolean[] } {
  const right = questions.map((q, i) => isRightAnswer(q, answers[i] ?? []));
  const correct = right.filter(Boolean).length;
  const total = questions.length;
  return { correct, total, pct: total ? Math.round((100 * correct) / total) : 0, right };
}

/** A question as an enrolled learner's player gets it: the same, without its answers and explanation. */
export function hideQuizAnswers<T extends MarkableQuestion>(q: T): T {
  const { answer, accept: _accept, explain: _explain, ...rest } = q;
  // The player only needs to know how many options to ask for ("Select 2 answers"), not which.
  return { ...rest, answer: numbers(answer).map(() => -1), ...(q.typed ? { accept: [] } : {}) } as unknown as T;
}

/** The right answers and explanation of a question, for the answer review once the learner's answers are marked. */
export function quizKey(q: MarkableQuestion): QuizKey {
  return {
    answer: numbers(q.answer),
    ...(q.typed ? { accept: strings(q.accept) } : {}),
    ...(typeof q.explain === 'string' && q.explain ? { explain: q.explain } : {}),
  };
}

/** POST /api/learning/player/:slug/quiz/start: when the try started, and when its time runs out (null: no limit). */
export interface QuizStartReply {
  startedAt: string;
  endsAt: string | null;
}

/** POST /api/learning/player/:slug/quiz/submit: the marked try. */
export interface QuizResultReply {
  correct: number;
  total: number;
  /** The score recorded: 0 when the answers arrived after the time limit. */
  scorePct: number;
  passPct: number;
  passed: boolean;
  /** The answers arrived after the time limit (and its grace), so the try scores 0. */
  late: boolean;
  /** The learner's best recorded score on this quiz. */
  bestPct: number;
  /** For the answer review, question by question. */
  questions: QuizKey[];
  /** The course progress, as POST progress returns it. */
  progressPct: number;
  pageCompleted: boolean;
  completedAt: string | null;
}
