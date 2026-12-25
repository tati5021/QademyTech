/**
 * Reporting and moderation (FR-COM-006, FR-ADM-005). Anyone who can see a review, question or answer may report it once,
 * with a reason; content moderators and super admins see the reports in Admin › Reported content and hide the post
 * (which can be undone), remove it for good, or dismiss the reports. The author is told of each, with the reason.
 */

/** What can be reported: a review, an instructor's reply to one (FR-INS-014), a question, an answer, or a study group or a message in one (FR-COM-004). */
export const REPORT_TARGETS = ['review', 'reply', 'question', 'answer', 'group', 'message'] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];

export const REPORT_TARGET_LABEL: Record<ReportTarget, string> = { review: 'Review', reply: 'Instructor’s reply', question: 'Question', answer: 'Answer', group: 'Study group', message: 'Group message' };

export const REPORT_REASONS = ['spam', 'abuse', 'inappropriate', 'off-topic', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** How a reason reads to the reporter, and in the moderation queue. */
export const REPORT_REASON_LABEL: Record<ReportReason, string> = {
  spam: 'Spam or advertising',
  abuse: 'Harassment or hate',
  inappropriate: 'Inappropriate or offensive',
  'off-topic': 'Off-topic or not about the course',
  other: 'Something else',
};

/** How a reason reads to the author whose post was hidden or removed: "… because it was …". */
export const MODERATION_REASON_TEXT: Record<ReportReason, string> = {
  spam: 'spam or advertising',
  abuse: 'harassment or hate',
  inappropriate: 'inappropriate or offensive',
  'off-topic': 'off-topic, not about the course',
  other: 'against Qademy’s community rules',
};

export const MODERATION_LIMITS = {
  /** Most characters of a report's details; required for "Something else". */
  detailsMax: 500,
  detailsMin: 10,
  /** Most characters in a moderator's note to the author. */
  noteMax: 500,
  /** Most posts in each list of the moderation page. */
  pageSize: 100,
} as const;

export interface NewReport {
  reason: ReportReason;
  details?: string | null;
}

export const ModerationErrorCode = {
  INVALID: 'REPORT_INVALID',
  OWN_POST: 'REPORT_OWN_POST',
  ALREADY_REPORTED: 'ALREADY_REPORTED',
  NOT_FOUND: 'POST_NOT_FOUND',
  BAD_ACTION: 'MODERATION_INVALID',
} as const;

const clean = (s: unknown) =>
  typeof s === 'string'
    ? s
        .replace(/\r\n?/g, '\n')
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
    : '';

/** The cleaned report, or what is wrong with it. */
export function checkReport(input: unknown): { ok: true; reason: ReportReason; details: string | null } | { ok: false; field: 'reason' | 'details'; message: string } {
  const v = (input ?? {}) as Record<string, unknown>;
  if (typeof v.reason !== 'string' || !(REPORT_REASONS as readonly string[]).includes(v.reason)) return { ok: false, field: 'reason', message: 'Choose why you are reporting it.' };
  if (v.details !== undefined && v.details !== null && typeof v.details !== 'string') return { ok: false, field: 'details', message: 'Write the details as text.' };
  const details = clean(v.details);
  if (details.length > MODERATION_LIMITS.detailsMax) return { ok: false, field: 'details', message: `Keep the details to ${MODERATION_LIMITS.detailsMax} characters.` };
  if (v.reason === 'other' && details.length < MODERATION_LIMITS.detailsMin) return { ok: false, field: 'details', message: `Say what is wrong, in at least ${MODERATION_LIMITS.detailsMin} characters.` };
  return { ok: true, reason: v.reason as ReportReason, details: details || null };
}

/** What a moderator does to a reported or hidden post. */
export const MODERATION_ACTIONS = ['hide', 'remove', 'dismiss', 'restore'] as const;
export type ModerationAction = (typeof MODERATION_ACTIONS)[number];

export interface ModerationInput {
  action: ModerationAction;
  /** Required to hide or remove: told to the author. */
  reason?: ReportReason | null;
  /** An optional note to the author, with a hide or remove. */
  note?: string | null;
}

/** The cleaned action, or what is wrong with it. */
export function checkModeration(input: unknown): { ok: true; action: ModerationAction; reason: ReportReason | null; note: string | null } | { ok: false; field: 'action' | 'reason' | 'note'; message: string } {
  const v = (input ?? {}) as Record<string, unknown>;
  if (typeof v.action !== 'string' || !(MODERATION_ACTIONS as readonly string[]).includes(v.action)) return { ok: false, field: 'action', message: 'Choose what to do with it.' };
  const action = v.action as ModerationAction;
  const needsReason = action === 'hide' || action === 'remove';
  if (needsReason && (typeof v.reason !== 'string' || !(REPORT_REASONS as readonly string[]).includes(v.reason))) return { ok: false, field: 'reason', message: 'Choose the reason the author will be told.' };
  if (v.note !== undefined && v.note !== null && typeof v.note !== 'string') return { ok: false, field: 'note', message: 'Write the note as text.' };
  const note = needsReason ? clean(v.note) : '';
  if (note.length > MODERATION_LIMITS.noteMax) return { ok: false, field: 'note', message: `Keep the note to ${MODERATION_LIMITS.noteMax} characters.` };
  return { ok: true, action, reason: needsReason ? (v.reason as ReportReason) : null, note: note || null };
}

/** A reported or hidden post, as the moderation page shows it. */
export interface ModerationItem {
  type: ReportTarget;
  id: string;
  course: { slug: string; title: string };
  /** Null for a deleted account. */
  author: { name: string } | null;
  /** A question's title, or for an answer the title of its question; a study group's name, also for its messages. */
  title: string | null;
  /** The text; a review may be stars alone. */
  body: string | null;
  /** A review's stars. */
  rating: number | null;
  createdAt: string;
  /** Where it is on the site (the course page's reviews, or the question in the player). */
  link: string;
  hiddenAt: string | null;
  hiddenReason: ReportReason | null;
  /** Open reports (for a hidden post, those that led to it being hidden). */
  reports: {
    total: number;
    byReason: { reason: ReportReason; count: number }[];
    /** The newest few, with their details. */
    latest: { reason: ReportReason; details: string | null; at: string }[];
    firstAt: string | null;
  };
}

export interface ModerationQueue {
  /** Visible posts with open reports, most reported first, then the longest waiting. */
  open: ModerationItem[];
  /** Hidden posts, most recently hidden first. */
  hidden: ModerationItem[];
  counts: { open: number; hidden: number };
}
