/**
 * Course announcements (FR-INS-015, FR-COM-003). An instructor posts an announcement to one of their courses; every
 * learner enrolled in it gets it on Qademy and by email, as they choose (topic "course-announcements"), and reads it on
 * the course page. At most 3 per course in any 7 days, counting deleted ones. Announcements can't be edited, only
 * deleted, which takes them off the course; emails already sent stay sent.
 */

export const ANNOUNCEMENT_LIMITS = {
  titleMin: 5,
  titleMax: 120,
  bodyMin: 10,
  bodyMax: 5000,
  /** Announcements a course may have in any window of `windowDays`. */
  perWindow: 3,
  windowDays: 7,
  /** Announcements per page on the course page. */
  pageSize: 10,
} as const;

export const AnnouncementErrorCode = {
  INVALID: 'ANNOUNCEMENT_INVALID',
  TOO_MANY: 'TOO_MANY_ANNOUNCEMENTS',
  NOT_FOUND: 'ANNOUNCEMENT_NOT_FOUND',
} as const;

export interface NewAnnouncement {
  title: string;
  body: string;
}
export type AnnouncementField = keyof NewAnnouncement;

const clean = (s: unknown, oneLine: boolean) => {
  if (typeof s !== 'string') return '';
  let v = s
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '');
  v = oneLine ? v.replace(/\s+/g, ' ') : v.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
  return v.trim();
};

/** The cleaned announcement, or what is wrong with each field. */
export function checkAnnouncement(input: unknown): { ok: true; value: NewAnnouncement } | { ok: false; problems: Partial<Record<AnnouncementField, string>> } {
  const v = (input ?? {}) as Record<string, unknown>;
  const title = clean(v.title, true);
  const body = clean(v.body, false);
  const L = ANNOUNCEMENT_LIMITS;
  const problems: Partial<Record<AnnouncementField, string>> = {};
  if (title.length < L.titleMin) problems.title = `Give it a title of at least ${L.titleMin} characters.`;
  else if (title.length > L.titleMax) problems.title = `Keep the title to ${L.titleMax} characters.`;
  if (body.length < L.bodyMin) problems.body = `Write the announcement in at least ${L.bodyMin} characters.`;
  else if (body.length > L.bodyMax) problems.body = `Keep the announcement to ${L.bodyMax.toLocaleString('en-IN')} characters.`;
  return Object.keys(problems).length ? { ok: false, problems } : { ok: true, value: { title, body } };
}

/**
 * When the course may next have an announcement, given when its recent ones were sent (deleted ones too): null when it
 * may now, else the moment the oldest of the last `perWindow` in the window leaves it.
 */
export function nextAnnouncementAt(sentAt: Date[], now = new Date()): Date | null {
  const L = ANNOUNCEMENT_LIMITS;
  const windowMs = L.windowDays * 86_400_000;
  const recent = sentAt.filter((d) => now.getTime() - d.getTime() < windowMs).sort((a, b) => a.getTime() - b.getTime());
  if (recent.length < L.perWindow) return null;
  return new Date(recent[recent.length - L.perWindow]!.getTime() + windowMs);
}

/** An announcement as learners read it. */
export interface CourseAnnouncement {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  /** The instructor who sent it; null if their account was deleted. */
  author: { name: string } | null;
}

/** GET /api/learning/courses/:slug/announcements: newest first, a page at a time. */
export interface CourseAnnouncements {
  announcements: CourseAnnouncement[];
  nextCursor: string | null;
}

/** One of the instructor's courses on Instructor › Announcements. */
export interface AnnouncementCourse {
  slug: string;
  title: string;
  /** Learners enrolled now: who a new announcement goes to. */
  learners: number;
  sent: number;
  lastSentAt: string | null;
}

/** GET /api/studio/announcements/:slug: one course's announcements, and whether another can be sent now. */
export interface InstructorAnnouncements {
  course: AnnouncementCourse;
  announcements: (CourseAnnouncement & { recipients: number })[];
  /** Null when one can be sent now. */
  nextAllowedAt: string | null;
  /** Sent in the last 7 days, deleted ones included. */
  sentThisWeek: number;
}
