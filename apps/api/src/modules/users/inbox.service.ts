import { Injectable, NotFoundException } from '@nestjs/common';
import { prisma } from '@qademy/db';
import {
  INBOX_LIMITS,
  InboxErrorCode,
  safeNotificationLink,
  type InAppNotification,
  type NotificationList,
  type SessionUser,
  type UnreadCount,
} from '@qademy/shared';

const select = { id: true, type: true, title: true, body: true, link: true, readAt: true, createdAt: true } as const;
const toItem = (n: { id: string; type: string; title: string; body: string | null; link: string | null; readAt: Date | null; createdAt: Date }): InAppNotification => ({
  id: n.id,
  type: n.type,
  title: n.title,
  body: n.body,
  link: safeNotificationLink(n.link),
  read: !!n.readAt,
  createdAt: n.createdAt.toISOString(),
});
const notFound = () => new NotFoundException({ code: InboxErrorCode.NOT_FOUND, message: 'There is no such notification.' });

/**
 * In-app notifications (FR-NOT-003): each person's own, for the bell in the header and the Notifications page.
 * A notification is read when its person opens it (read), or all at once (readAll); listing them reads nothing.
 * Notifications are made by NotificationsService.notify() and by the few that are always sent; the worker deletes
 * read ones after 90 days (apps/worker/src/jobs/housekeeping.ts).
 */
@Injectable()
export class InboxService {
  /** GET /api/notifications?cursor=&unread=1 */
  async list(user: SessionUser, cursor?: string, unreadOnly = false): Promise<NotificationList> {
    const size = INBOX_LIMITS.pageSize;
    const where = { userId: user.id, ...(unreadOnly ? { readAt: null } : {}) };
    const [rows, unread] = await Promise.all([
      prisma.notification.findMany({
        where,
        select,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: size + 1,
        ...(cursor && /^[A-Za-z0-9_-]{1,64}$/.test(cursor) ? { cursor: { id: cursor }, skip: 1 } : {}),
      }),
      this.unreadOf(user.id),
    ]);
    const page = rows.slice(0, size);
    return { notifications: page.map(toItem), nextCursor: rows.length > size ? page.at(-1)!.id : null, unread };
  }

  private unreadOf(userId: string) {
    return prisma.notification.count({ where: { userId, readAt: null } });
  }

  /** GET /api/notifications/unread-count */
  async unreadCount(user: SessionUser): Promise<UnreadCount> {
    return { unread: await this.unreadOf(user.id) };
  }

  /** POST /api/notifications/:id/read: opened. Reading one already read changes nothing. */
  async read(user: SessionUser, id: string): Promise<UnreadCount & { link: string | null }> {
    const n = await prisma.notification.findFirst({ where: { id, userId: user.id }, select: { readAt: true, link: true } });
    if (!n) throw notFound();
    if (!n.readAt) await prisma.notification.updateMany({ where: { id, userId: user.id, readAt: null }, data: { readAt: new Date() } });
    return { unread: await this.unreadOf(user.id), link: safeNotificationLink(n.link) };
  }

  /** POST /api/notifications/read-all */
  async readAll(user: SessionUser): Promise<UnreadCount> {
    await prisma.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
    return { unread: 0 };
  }

  /** DELETE /api/notifications: all of one's own, read and unread. */
  async removeAll(user: SessionUser): Promise<UnreadCount & { deleted: number }> {
    const { count } = await prisma.notification.deleteMany({ where: { userId: user.id } });
    return { deleted: count, unread: await this.unreadOf(user.id) };
  }

  /** DELETE /api/notifications/:id: only one's own. */
  async remove(user: SessionUser, id: string): Promise<UnreadCount> {
    const { count } = await prisma.notification.deleteMany({ where: { id, userId: user.id } });
    if (!count) throw notFound();
    return { unread: await this.unreadOf(user.id) };
  }
}
