/**
 * Lecture Q&A (FR-COM-001): learners post questions on a page of a course they are enrolled in; other learners and the
 * course's instructor reply, and everyone taking part upvotes the questions and answers that help. One vote per person
 * on each question or answer, never on their own. Authors change or delete what they wrote; a question someone else has
 * answered can be changed but not deleted, because the answers belong to the people who wrote them. The author of a
 * question is told of each new answer (topic "qa-replies", FR-NOT-007). Questions and answers are plain text.
 */

export const QA_LIMITS = {
  /** Characters in a question's title (its one-line summary). */
  titleMin: 5,
  title: 150,
  /** Characters in a question's details (optional) and in an answer. */
  body: 5000,
  /** Questions in each page of the list. */
  pageSize: 20,
  /** Characters of a search. */
  search: 100,
} as const;

/** How the list is ordered: most upvoted first, or newest first. */
export type QaSort = 'top' | 'new';
export const QA_SORTS: { key: QaSort; label: string }[] = [
  { key: 'top', label: 'Most upvoted' },
  { key: 'new', label: 'Newest' },
];

/** Plain text as people write it: no control characters, Unix line ends, at most one blank line in a row, trimmed. */
export function cleanQaText(text: string): string {
  return (
    text
      .replace(/\r\n?/g, '\n')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  );
}

type Checked<T> = ({ ok: true } & T) | { ok: false; message: string };

/** A question: a title of 5 to 150 characters on one line, and optional details of up to 5,000. */
export function checkQuestion(input: unknown): Checked<{ title: string; body: string }> {
  const v = (input ?? {}) as Record<string, unknown>;
  if (typeof v.title !== 'string') return { ok: false, message: 'Write your question.' };
  if (v.body !== undefined && v.body !== null && typeof v.body !== 'string')
    return { ok: false, message: 'Write the details as text.' };
  const title = cleanQaText(v.title).replace(/\s+/g, ' ');
  if (title.length < QA_LIMITS.titleMin)
    return { ok: false, message: `Write your question in at least ${QA_LIMITS.titleMin} characters.` };
  if (title.length > QA_LIMITS.title)
    return { ok: false, message: `Keep the question to ${QA_LIMITS.title} characters; add more in the details.` };
  const body = cleanQaText(typeof v.body === 'string' ? v.body : '');
  if (body.length > QA_LIMITS.body)
    return { ok: false, message: `Keep the details to ${QA_LIMITS.body.toLocaleString('en-IN')} characters.` };
  return { ok: true, title, body };
}

/** An answer: 1 to 5,000 characters. */
export function checkAnswer(input: unknown): Checked<{ body: string }> {
  const v = (input ?? {}) as Record<string, unknown>;
  if (typeof v.body !== 'string') return { ok: false, message: 'Write your answer.' };
  const body = cleanQaText(v.body);
  if (!body) return { ok: false, message: 'Write your answer.' };
  if (body.length > QA_LIMITS.body)
    return { ok: false, message: `Keep your answer to ${QA_LIMITS.body.toLocaleString('en-IN')} characters.` };
  return { ok: true, body };
}

/** The sort asked for, or the default (most upvoted). */
export const parseQaSort = (v: unknown): QaSort => (v === 'new' ? 'new' : 'top');

/** Who wrote a question or answer, as others see it: first name and last initial, with a badge for the instructor. */
export interface QaAuthor {
  name: string;
  avatarUrl: string | null;
  /** The course's instructor. */
  instructor: boolean;
}

/** What the person reading can do with a question or answer. */
export interface QaMine {
  /** They wrote it, so may change it (and delete it, when `canDelete`). */
  own: boolean;
  /** They have upvoted it. */
  voted: boolean;
}

export interface QaQuestionSummary extends QaMine {
  id: string;
  title: string;
  /** The details, possibly empty. */
  body: string;
  upvotes: number;
  answerCount: number;
  /** The instructor has answered it. */
  instructorAnswered: boolean;
  createdAt: string;
  editedAt: string | null;
  author: QaAuthor;
  /** The page it was asked on. */
  page: { pageId: string; title: string };
}

export interface QaAnswer extends QaMine {
  id: string;
  body: string;
  upvotes: number;
  createdAt: string;
  editedAt: string | null;
  author: QaAuthor;
}

export interface QaQuestion extends QaQuestionSummary {
  /** Most upvoted first, then oldest first. */
  answers: QaAnswer[];
  /** Only when it has no answers from anyone else. */
  canDelete: boolean;
}

/** Why someone can't ask a question: they teach the course (they answer instead). */
export type QaAskBlocker = 'own-course';

export interface QaQuestionList {
  questions: QaQuestionSummary[];
  /** Pass as ?cursor= for the next page; null when there are no more. */
  nextCursor: string | null;
  /** Questions that match, over all pages of the list. */
  total: number;
  /** The page asked about (?page=), or null for the whole course. */
  page: { pageId: string; title: string } | null;
  canAsk: boolean;
  askBlocker: QaAskBlocker | null;
}
