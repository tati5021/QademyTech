import { prisma } from '@qademy/db';
import { INBOX_LIMITS } from '@qademy/shared';

/**
 * Daily clean-ups, run by a job the worker schedules for 3:30 am India time (index.ts). Each is safe to run twice.
 *
 * - Notifications (FR-NOT-003): read ones are deleted 90 days after they were made; unread ones stay until read.
 */
export async function cleanUpNotifications(now = new Date()): Promise<number> {
  const before = new Date(now.getTime() - INBOX_LIMITS.keepReadDays * 86_400_000);
  const { count } = await prisma.notification.deleteMany({ where: { readAt: { not: null }, createdAt: { lt: before } } });
  return count;
}

export async function housekeeping(): Promise<void> {
  const notifications = await cleanUpNotifications();
  console.log(`[housekeeping] deleted ${notifications} read notifications over ${INBOX_LIMITS.keepReadDays} days old`);
}
