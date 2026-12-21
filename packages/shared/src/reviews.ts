/**
 * Course reviews (FR-COM-002): learners enrolled in a course rate it from 1 to 5 stars and can write a review. One
 * review per learner per course, which they can change or delete. The course's rating (FR-DSC-004) is the average of
 * its reviews, and its instructor is told of each new one (FR-NOT-002).
 */

export const REVIEW_LIMITS = {
  /** Most characters in a written review. */
  body: 2000,
  /** Most characters in an instructor's reply to a review (FR-INS-014). */
  reply: 2000,
  /** Reviews per page on the course page. */
  pageSize: 10,
} as const;

export interface ReviewInput {
  rating: number;
  /** Optional: a rating alone is a review too. */
  body?: string | null;
}

/** The cleaned review, or the problem with it: a whole number of stars from 1 to 5, and text within the limit. */
export function checkReview(
  input: unknown,
): { ok: true; rating: number; body: string | null } | { ok: false; message: string } {
  const v = (input ?? {}) as Record<string, unknown>;
  const rating = v.rating;
  if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { ok: false, message: 'Choose from 1 to 5 stars.' };
  }
  if (v.body !== undefined && v.body !== null && typeof v.body !== 'string')
    return { ok: false, message: 'Write the review as text.' };
  // Same cleaning as profile text: no control characters, at most two blank lines in a row, trimmed.
  const body = (typeof v.body === 'string' ? v.body : '')
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (body.length > REVIEW_LIMITS.body)
    return {
      ok: false,
      message: `Keep your review to ${REVIEW_LIMITS.body.toLocaleString('en-IN')} characters.`,
    };
  return { ok: true, rating, body: body || null };
}

/**
 * An instructor's public reply to a review (FR-INS-014), cleaned like a review: plain text of 1 to 2,000 characters.
 */
export function checkReply(input: unknown): { ok: true; body: string } | { ok: false; message: string } {
  const v = (input ?? {}) as Record<string, unknown>;
  if (typeof v.body !== 'string') return { ok: false, message: 'Write your reply.' };
  const body = v.body
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!body) return { ok: false, message: 'Write your reply.' };
  if (body.length > REVIEW_LIMITS.reply) return { ok: false, message: `Keep your reply to ${REVIEW_LIMITS.reply.toLocaleString('en-IN')} characters.` };
  return { ok: true, body };
}

export const ReviewReplyErrorCode = {
  INVALID: 'REPLY_INVALID',
  NOT_YOURS: 'NOT_YOUR_COURSE',
  NO_REPLY: 'NO_REPLY',
  HIDDEN: 'REPLY_HIDDEN',
} as const;

/** The instructor's reply under a review (FR-INS-014). */
export interface ReviewReply {
  body: string;
  /** The instructor who wrote it; null if their account was deleted. */
  author: { name: string } | null;
  createdAt: string;
  editedAt: string | null;
  /** Only for the course's instructor, when a moderator hid the reply (FR-ADM-005): why. Others don't see it at all. */
  hidden?: { reason: import('./moderation').ReportReason } | null;
}

/** How a reviewer is named in public: first name and the initial of the last, e.g. "Priya S.". */
export function reviewerName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'Qademy learner';
  if (parts.length === 1) return parts[0]!;
  return `${parts[0]} ${parts.at(-1)!.charAt(0).toUpperCase()}.`;
}

export interface CourseReview {
  id: string;
  rating: number;
  body: string | null;
  createdAt: string;
  /** Set when the review was changed after it was first written. */
  editedAt: string | null;
  author: { name: string; avatarUrl: string | null };
  /** Only on the person's own review, when a moderator hid it (FR-ADM-005): why. Others don't see it. */
  hidden?: { reason: import('./moderation').ReportReason } | null;
  /** The instructor's public reply (FR-INS-014), or null. */
  reply: ReviewReply | null;
}

/** Why someone can't review a course: not logged in, not enrolled, or it's their own course. */
export type ReviewBlocker = 'sign-in' | 'enrol' | 'own-course';

export interface CourseReviews {
  ratingAvg: number;
  ratingCount: number;
  /** How many reviews give each number of stars: index 0 is 1 star, index 4 is 5 stars. */
  breakdown: [number, number, number, number, number];
  /** Newest first, a page at a time; the person's own review is in `mine`, not here. */
  reviews: CourseReview[];
  /** Pass as ?cursor= for the next page; null when there are no more. */
  nextCursor: string | null;
  mine: CourseReview | null;
  canReview: boolean;
  blocker: ReviewBlocker | null;
  /** True for the course's own instructor, who may reply to its reviews (FR-INS-014). */
  canReply: boolean;
}

/** One review on Instructor › Reviews (FR-INS-014). */
export interface InstructorReview extends CourseReview {
  course: { slug: string; title: string };
}

/** GET /api/studio/reviews: the reviews of the instructor's courses, those without a reply first, then newest. */
export interface InstructorReviews {
  reviews: InstructorReview[];
  nextCursor: string | null;
  /** Reviews still without a reply, of all their courses (or the one chosen). */
  unreplied: number;
  courses: { slug: string; title: string; reviews: number; unreplied: number }[];
}
