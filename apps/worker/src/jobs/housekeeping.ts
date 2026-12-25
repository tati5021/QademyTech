import { prisma } from '@qademy/db';
import { AFFILIATE_LIMITS, INBOX_LIMITS } from '@qademy/shared';

/**
 * Daily clean-ups, run by a job the worker schedules for 3:30 am India time (index.ts). Each is safe to run twice.
 *
 * - Notifications (FR-NOT-003): read ones are deleted 90 days after they were made; unread ones stay until read.
 * - Clicks on affiliate links (FR-PAY-011): deleted once older than the longest time a link can count for.
 */
export async function cleanUpNotifications(now = new Date()): Promise<number> {
  const before = new Date(now.getTime() - INBOX_LIMITS.keepReadDays * 86_400_000);
  const { count } = await prisma.notification.deleteMany({ where: { readAt: { not: null }, createdAt: { lt: before } } });
  return count;
}

export async function cleanUpAffiliateClicks(now = new Date()): Promise<number> {
  const before = new Date(now.getTime() - AFFILIATE_LIMITS.windowMax * 86_400_000);
  const { count } = await prisma.affiliateClick.deleteMany({ where: { createdAt: { lt: before } } });
  return count;
}

export async function housekeeping(): Promise<void> {
  const clicks = await cleanUpAffiliateClicks();
  const notifications = await cleanUpNotifications();
  console.log(`[housekeeping] deleted ${notifications} read notifications over ${INBOX_LIMITS.keepReadDays} days old, and ${clicks} old clicks on affiliate links`);
}
