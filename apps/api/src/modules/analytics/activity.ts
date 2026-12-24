import { Logger } from '@nestjs/common';
import { prisma } from '@qademy/db';
import { ACTIVITY_TIME_ZONE, todayIn } from '@qademy/shared';

const logger = new Logger('LearnerActivity');
/** The days already written by this API process, so a video's position reports every few seconds don't each write. */
const seen = new Set<string>();
let seenDay = '';

/**
 * Note that a learner learned in a course today (FR-ADM-008, FR-INS-018): one row per learner, course and day, the day
 * in India time. A day learned through a subscription earns the course's instructor their part of that month's
 * subscription income (FR-PAY-008). Never fails the request it is part of.
 * Says whether this was the first time today.
 */
export async function recordActivity(userId: string, courseId: string, viaSubscription = false, now: Date = new Date()): Promise<boolean> {
  const day = todayIn(ACTIVITY_TIME_ZONE, now);
  if (day !== seenDay) {
    seen.clear();
    seenDay = day;
  }
  const key = `${userId} ${courseId}`;
  if (seen.has(key)) return false;
  try {
    const added = await prisma.$executeRaw`INSERT INTO "LearnerActivity" ("userId", "courseId", "day", "viaSubscription") VALUES (${userId}, ${courseId}, ${day}::date, ${viaSubscription}) ON CONFLICT DO NOTHING`;
    seen.add(key);
    return added > 0;
  } catch (err) {
    logger.warn(`Couldn't record activity: ${(err as Error).message}`);
    return false;
  }
}
