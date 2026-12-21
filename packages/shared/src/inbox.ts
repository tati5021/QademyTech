/**
 * In-app notifications (FR-NOT-003): the bell in the site header, with the unread count, and the Notifications page.
 * A notification is read when its person opens it, or with "Mark all as read"; seeing the list doesn't read it. Read
 * notifications are deleted 90 days after they were made; unread ones stay. People can delete their own.
 */

export const INBOX_LIMITS = {
  /** Notifications per page on the Notifications page. */
  pageSize: 20,
  /** The latest shown in the bell's panel. */
  panelSize: 5,
  /** How often an open page asks for the unread count, while the tab is visible. */
  pollMs: 60_000,
  /** Read notifications older than this are deleted by the worker's daily clean-up. */
  keepReadDays: 90,
} as const;

export const InboxErrorCode = {
  NOT_FOUND: 'NOTIFICATION_NOT_FOUND',
} as const;

/** One notification as its person sees it. */
export interface InAppNotification {
  id: string;
  /** Such as qa.answer or course.announcement. */
  type: string;
  title: string;
  body: string | null;
  /** A path on the site it leads to, or null. */
  link: string | null;
  read: boolean;
  createdAt: string;
}

/** GET /api/notifications: newest first, a page at a time, with the unread count. */
export interface NotificationList {
  notifications: InAppNotification[];
  nextCursor: string | null;
  unread: number;
}

/** GET /api/notifications/unread-count */
export interface UnreadCount {
  unread: number;
}

/**
 * A notification's link if it is a path on this site ("/courses/x#y"), else null, so a stored link can never send
 * someone to another site.
 */
export function safeNotificationLink(link: unknown): string | null {
  if (typeof link !== 'string') return null;
  const v = link.trim();
  if (!v.startsWith('/') || v.startsWith('//') || v.startsWith('/\\') || /[\s\u0000-\u001f]/.test(v)) return null;
  return v.length > 2000 ? null : v;
}

/** The unread count as the bell shows it: up to 99, then "99+". */
export const unreadBadge = (n: number) => (n > 99 ? '99+' : String(Math.max(0, Math.floor(n))));
