/**
 * Notification choices (FR-NOT-007): which notifications each person gets, on each channel.
 *
 * Notifications come in topics. Some are always sent, because the account can't be used safely or lawfully without
 * them (sign-up codes, passwords, receipts, certificates, changes an admin makes to the account). The others are
 * optional, on each channel they use: email, and "on Qademy" (in-app notifications, kept for the notification list of
 * FR-NOT-003). Optional emails carry a one-click unsubscribe link and the List-Unsubscribe headers (RFC 8058), so a
 * mail app's Unsubscribe button works without logging in.
 *
 * The mobile app gets reminders, replies and news of the learner's courses as push notifications (FR-NOT-006).
 *
 * Marketing email (offers and news) is the sign-up opt-in, User.marketingOptIn; the other choices are kept in
 * User.notificationPrefs, as changes from the defaults.
 */

export type NotificationChannel = 'email' | 'inApp' | 'push';

export const NOTIFICATION_CHANNELS: { key: NotificationChannel; label: string }[] = [
  { key: 'email', label: 'Email' },
  { key: 'inApp', label: 'On Qademy' },
  /** Push notifications of the mobile app (FR-NOT-006): sent only to phones that are signed in to it. */
  { key: 'push', label: 'Phone app' },
];

export type NotificationTopicKey =
  | 'course-updates'
  | 'course-reviews'
  | 'review-queue'
  | 'qa-replies'
  | 'qa-questions'
  | 'assignment-submissions'
  | 'assignment-results'
  | 'course-announcements'
  | 'live-classes'
  | 'review-replies'
  | 'study-groups'
  | 'learning-reminders'
  | 'learning-goals'
  | 'achievements'
  | 'marketing';

export interface NotificationTopic {
  key: NotificationTopicKey;
  label: string;
  description: string;
  /** Who is offered the choice: everyone, instructors, or course reviewers (admins and content moderators). */
  audience: 'everyone' | 'teachers' | 'reviewers';
  /** The channels it is sent on, each on or off unless the person changes it. */
  defaults: Partial<Record<NotificationChannel, boolean>>;
  /** Why someone gets these emails, for the footer of each one. */
  reason: string;
}

export const NOTIFICATION_TOPICS: NotificationTopic[] = [
  {
    key: 'course-updates',
    label: 'Your courses',
    description:
      'A reviewer publishes your course or sends it back with changes to make; an admin unpublishes, deletes or hands you a course.',
    audience: 'teachers',
    defaults: { email: true, inApp: true },
    reason: 'You get this email because you teach on Qademy.',
  },
  {
    key: 'course-reviews',
    label: 'Reviews of your courses',
    description: 'A learner rates or reviews one of your courses.',
    audience: 'teachers',
    defaults: { email: true, inApp: true },
    reason: 'You get this email because you teach on Qademy and learners review your courses.',
  },
  {
    key: 'review-queue',
    label: 'Courses waiting for review',
    description: 'An instructor submits a new course, or a change to a published one, for review.',
    audience: 'reviewers',
    defaults: { email: true, inApp: true },
    reason: 'You get this email because you review courses on Qademy.',
  },
  {
    key: 'qa-replies',
    label: 'Answers to your questions',
    description: 'Someone answers a question you asked in a course’s Q&A, or the instructor accepts your answer.',
    audience: 'everyone',
    defaults: { email: true, inApp: true, push: true },
    reason: 'You get this email because you asked a question in a course on Qademy.',
  },
  {
    key: 'qa-questions',
    label: 'Questions on your courses',
    description: 'A learner asks a question in the Q&A of one of your courses.',
    audience: 'teachers',
    defaults: { email: true, inApp: true },
    reason: 'You get this email because you teach on Qademy and learners ask questions in your courses.',
  },
  {
    key: 'assignment-submissions',
    label: 'Assignments handed in',
    description: 'A learner hands in work, or hands it in again, for an assignment in one of your courses, or passes a proctored exam you need to review.',
    audience: 'teachers',
    defaults: { email: true, inApp: true },
    reason: 'You get this email because you teach on Qademy and learners hand in work for your assignments.',
  },
  {
    key: 'assignment-results',
    label: 'Grades and feedback',
    description: 'Work you handed in for an assignment is graded or sent back for changes, or your proctored exam is reviewed.',
    audience: 'everyone',
    defaults: { email: true, inApp: true, push: true },
    reason: 'You get this email because you handed in work for an assignment on Qademy.',
  },
  {
    key: 'course-announcements',
    label: 'Announcements from your courses',
    description: 'The instructor of a course you are enrolled in posts an announcement to its learners.',
    audience: 'everyone',
    defaults: { email: true, inApp: true, push: true },
    reason: 'You get this email because you are enrolled in this course on Qademy and its instructor sent an announcement.',
  },
  {
    key: 'live-classes',
    label: 'Live classes and webinars',
    description: 'A live class in a course you are enrolled in, or a webinar you took a place in: when it is scheduled, moved or cancelled, an hour before it starts, and when its recording can be watched.',
    audience: 'everyone',
    defaults: { email: true, inApp: true, push: true },
    reason: 'You get this email because you are enrolled in this course on Qademy or took a place in its webinar.',
  },
  {
    key: 'review-replies',
    label: 'Replies to your reviews',
    description: 'The instructor of a course you reviewed replies to your review.',
    audience: 'everyone',
    defaults: { email: true, inApp: true, push: true },
    reason: 'You get this email because you reviewed a course on Qademy and its instructor replied.',
  },
  {
    key: 'study-groups',
    label: 'Your study groups',
    description: 'Someone writes in a study group you are in: one notification, then no more until you open the group. Also when you are removed from a group or it is deleted.',
    audience: 'everyone',
    defaults: { email: true, inApp: true, push: true },
    reason: 'You get this email because you are in a study group on Qademy.',
  },
  {
    key: 'learning-reminders',
    label: 'Learning reminders',
    description: 'You have an unfinished course and haven’t learned for 7 days: a reminder to pick up where you left off, and one last one after 30 days.',
    audience: 'everyone',
    defaults: { email: true, push: true },
    reason: 'You get this email because you have an unfinished course on Qademy and haven’t learned for a while.',
  },
  {
    key: 'learning-goals',
    label: 'Weekly goal reminders',
    description: 'You set a weekly learning goal and can still reach it: a reminder at most once a week.',
    audience: 'everyone',
    defaults: { email: true, inApp: true, push: true },
    reason: 'You get this email because you set a weekly learning goal on Qademy.',
  },
  {
    key: 'achievements',
    label: 'Badges',
    description: 'You earn a badge for your learning.',
    audience: 'everyone',
    defaults: { inApp: true },
    reason: 'You earned a badge on Qademy.',
  },
  {
    key: 'marketing',
    label: 'Offers and news',
    description: 'New courses, sales and news from Qademy, now and then.',
    audience: 'everyone',
    defaults: { email: false },
    reason: 'You get this email because you chose to hear about offers and news from Qademy.',
  },
];

/** What is always sent, whatever the choices: shown so people know what to expect. */
export const ALWAYS_SENT_NOTIFICATIONS = [
  'Sign-up codes, password resets and notices that your password changed',
  'Receipts and invoices for what you buy',
  'Certificates you earn',
  'For instructors: payouts sent to you, held or refused',
  'Changes an admin makes to your account, such as suspending or reactivating it',
  'Notices that a moderator hid, removed or restored something you wrote',
];

export const notificationTopic = (key: string): NotificationTopic | undefined =>
  NOTIFICATION_TOPICS.find((t) => t.key === key);

/** The choices kept for a person: only those that differ from the defaults need be there. */
export type NotificationPrefs = Partial<
  Record<NotificationTopicKey, Partial<Record<NotificationChannel, boolean>>>
>;

/** Read stored or sent choices, keeping only known topics, their channels and true or false. */
export function parseNotificationPrefs(input: unknown): NotificationPrefs {
  const out: NotificationPrefs = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  for (const t of NOTIFICATION_TOPICS) {
    const given = (input as Record<string, unknown>)[t.key];
    if (!given || typeof given !== 'object' || Array.isArray(given)) continue;
    const kept: Partial<Record<NotificationChannel, boolean>> = {};
    for (const ch of Object.keys(t.defaults) as NotificationChannel[]) {
      const v = (given as Record<string, unknown>)[ch];
      if (typeof v === 'boolean') kept[ch] = v;
    }
    if (Object.keys(kept).length) out[t.key] = kept;
  }
  return out;
}

/** Whether someone with these choices gets a topic on a channel. Marketing email follows the sign-up opt-in. */
export function wantsNotification(
  prefs: NotificationPrefs,
  marketingOptIn: boolean,
  topic: NotificationTopicKey,
  channel: NotificationChannel,
): boolean {
  const t = notificationTopic(topic);
  if (!t || !(channel in t.defaults)) return false;
  if (topic === 'marketing' && channel === 'email') return marketingOptIn;
  return prefs[topic]?.[channel] ?? t.defaults[channel]!;
}

/** The topic an in-app notification type (such as course.approved) belongs to. */
export function topicOfNotificationType(type: string): NotificationTopicKey | null {
  if (type === 'course.submitted') return 'review-queue';
  if (type === 'review.new') return 'course-reviews';
  if (type === 'review.reply') return 'review-replies';
  if (type.startsWith('group.')) return 'study-groups';
  if (type === 'qa.question') return 'qa-questions';
  if (type.startsWith('qa.')) return 'qa-replies';
  if (type === 'assignment.submitted') return 'assignment-submissions';
  if (type.startsWith('assignment.')) return 'assignment-results';
  if (type === 'exam.submitted') return 'assignment-submissions';
  if (type.startsWith('exam.')) return 'assignment-results';
  if (type === 'course.announcement') return 'course-announcements';
  if (type.startsWith('live.')) return 'live-classes';
  if (type.startsWith('goal.')) return 'learning-goals';
  if (type.startsWith('badge.')) return 'achievements';
  if (type.startsWith('learning.')) return 'learning-reminders';
  if (type.startsWith('course.')) return 'course-updates';
  return null;
}

/** One optional topic as the Account page shows it: each of its channels, on or off. */
export interface NotificationSetting {
  key: NotificationTopicKey;
  label: string;
  description: string;
  channels: Partial<Record<NotificationChannel, boolean>>;
}

/** A person's notification settings: what is always sent, and the topics they choose. */
export interface NotificationSettings {
  always: string[];
  topics: NotificationSetting[];
}

/** What an unsubscribe link is for, as the unsubscribe page shows it. */
export interface UnsubscribeStatus {
  topic: NotificationTopicKey;
  label: string;
  /** The address the emails go to, partly hidden (such as a•••@example.com). */
  email: string;
  subscribed: boolean;
}

/** An email address with most of its name hidden, for pages reached without logging in. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at <= 0) return '•••';
  return `${email[0]}•••${email.slice(at)}`;
}
