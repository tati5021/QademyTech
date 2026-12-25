/**
 * Study groups for a course (FR-COM-004). A learner enrolled in a course starts a small group, or joins one; its
 * instructor can start one too, as a cohort. A group may have a day to start and a day to finish by, which gives it a
 * plan to keep up with. Members write to each other and see how far each has come in the course; nobody else but the
 * course's instructor and Qademy's moderators can.
 */

export const STUDY_GROUP_LIMITS = {
  nameMin: 3,
  name: 60,
  about: 500,
  message: 2000,
  /** Groups one person can be in at once, in one course. */
  perCourse: 3,
  /** Messages one person can write in an hour, over all their groups. */
  messagesPerHour: 30,
  /** Groups listed for a course, and messages in a page of a group's. */
  listed: 100,
  pageSize: 30,
  /** The longest a group's plan can run, in days. */
  planDays: 366,
} as const;

/** How many people a group can have. */
export const STUDY_GROUP_SIZES = [5, 10, 20, 50] as const;

export interface StudyGroupInput {
  name: string;
  about: string;
  size: number;
  /** YYYY-MM-DD: both or neither. */
  startsOn: string | null;
  endsOn: string | null;
}

export const StudyGroupErrorCode = {
  INVALID: 'STUDY_GROUP_INVALID',
  NOT_FOUND: 'STUDY_GROUP_NOT_FOUND',
  FULL: 'STUDY_GROUP_FULL',
  LIMIT: 'STUDY_GROUP_LIMIT',
  REMOVED: 'STUDY_GROUP_REMOVED',
  NOT_MEMBER: 'STUDY_GROUP_NOT_MEMBER',
  NOT_YOURS: 'STUDY_GROUP_NOT_YOURS',
  TOO_MANY_MESSAGES: 'STUDY_GROUP_TOO_MANY_MESSAGES',
} as const;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (v: string) => DAY.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** Text people typed: line ends made the same, control characters and long gaps gone. */
const clean = (s: unknown): string =>
  typeof s === 'string'
    ? s
        .replace(/\r\n?/g, '\n')
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
    : '';

export function cleanStudyGroup(input: unknown): StudyGroupInput {
  const v = (input ?? {}) as Record<string, unknown>;
  return {
    name: clean(v.name).replace(/\s+/g, ' '),
    about: clean(v.about),
    size: Number(v.size),
    startsOn: clean(v.startsOn) || null,
    endsOn: clean(v.endsOn) || null,
  };
}

/** What is wrong with a cleaned group, in plain words, or null. `members` is how many it has already. */
export function studyGroupProblem(g: StudyGroupInput, members = 0): string | null {
  const L = STUDY_GROUP_LIMITS;
  if (g.name.length < L.nameMin) return `Give the group a name of at least ${L.nameMin} characters.`;
  if (g.name.length > L.name) return `Keep the name to ${L.name} characters.`;
  if (g.about.length > L.about) return `Keep the description to ${L.about} characters.`;
  if (!(STUDY_GROUP_SIZES as readonly number[]).includes(g.size)) return 'Choose how many people can join.';
  if (g.size < members) return `The group already has ${members} members, so it can’t be smaller than that.`;
  if (!g.startsOn !== !g.endsOn) return 'Give both a start day and a finish day, or neither.';
  if (g.startsOn && g.endsOn) {
    if (!isDay(g.startsOn) || !isDay(g.endsOn)) return 'Give the days as dates.';
    const days = daysBetween(g.startsOn, g.endsOn);
    if (days < 1) return 'The finish day must be after the start day.';
    if (days > L.planDays) return 'The finish day can be at most a year after the start day.';
  }
  return null;
}

export function checkGroupMessage(input: unknown): { ok: true; body: string } | { ok: false; message: string } {
  const body = clean((input as { body?: unknown } | null)?.body);
  if (!body) return { ok: false, message: 'Write a message.' };
  if (body.length > STUDY_GROUP_LIMITS.message) return { ok: false, message: `Keep a message to ${STUDY_GROUP_LIMITS.message.toLocaleString('en-IN')} characters.` };
  return { ok: true, body };
}

/** How much of the course a group with a plan should have done by `today`, in percent; null without a plan or before it starts. */
export function plannedPct(startsOn: string | null, endsOn: string | null, today: string): number | null {
  if (!startsOn || !endsOn || today < startsOn) return null;
  return Math.min(100, Math.round((100 * daysBetween(startsOn, today)) / daysBetween(startsOn, endsOn)));
}

export interface StudyGroupSummary {
  id: string;
  name: string;
  about: string;
  size: number;
  members: number;
  startsOn: string | null;
  endsOn: string | null;
  /** The course's instructor started it. */
  byInstructor: boolean;
  /** Who runs it: first name and last initial. */
  organiser: string;
  joined: boolean;
}

/** GET /api/learning/courses/:slug/study-groups */
export interface StudyGroupList {
  course: { slug: string; title: string };
  /** Theirs first, then those with room, the newest first. */
  groups: StudyGroupSummary[];
  /** Whether the reader can start or join another one here: not reviewers, who only read, nor someone in three already. */
  canJoin: boolean;
  joined: number;
}

export interface StudyGroupMember {
  id: string;
  name: string;
  avatarUrl: string | null;
  you: boolean;
  organiser: boolean;
  instructor: boolean;
  /** How far they are in the course; null for its instructor. */
  progressPct: number | null;
}

export interface StudyGroupMessage {
  id: string;
  body: string;
  createdAt: string;
  author: { name: string; avatarUrl: string | null; instructor: boolean };
  own: boolean;
}

export interface StudyGroupMessages {
  /** Newest first. */
  messages: StudyGroupMessage[];
  /** Pass as ?before= for older ones; null when there are none. */
  nextCursor: string | null;
}

/** GET /api/study-groups/:id. People who haven't joined see neither the members nor the messages. */
export interface StudyGroupView extends StudyGroupSummary {
  course: { slug: string; title: string };
  /** A member writes; the course's instructor writes without joining; reviewers only read. */
  canWrite: boolean;
  /** The organiser, or the course's instructor: may change it, remove members and delete it. */
  canManage: boolean;
  canJoin: boolean;
  /** A moderator hid it: only reviewers still see it. */
  hidden: boolean;
  people: StudyGroupMember[] | null;
  messages: StudyGroupMessages | null;
  /** plannedPct today, in India time. */
  plannedPct: number | null;
}

/** GET /api/study-groups: the reader's groups, over all their courses. */
export interface MyStudyGroup {
  id: string;
  name: string;
  course: { slug: string; title: string };
  members: number;
  /** Messages by others since they last opened it. */
  unread: number;
}
