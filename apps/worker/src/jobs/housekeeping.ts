import { prisma } from '@qademy/db';
import { aiModel } from '@qademy/ai';
import { rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { AFFILIATE_LIMITS, EXAM_LIMITS, EXAM_PHOTO_FILE, INBOX_LIMITS, type StudyAidsJob } from '@qademy/shared';
import type { Queue } from 'bullmq';

/**
 * Daily clean-ups, run by a job the worker schedules for 3:30 am India time (index.ts). Each is safe to run twice.
 *
 * - Notifications (FR-NOT-003): read ones are deleted 90 days after they were made; unread ones stay until read.
 * - Exam photos (FR-ADV-005): deleted 30 days after the exam was reviewed.
 * - Clicks on affiliate links (FR-PAY-011): deleted once older than the longest time a link can count for.
 * - Spent sign-ins, emailed codes and password links (NFR-005): deleted 30 days after they ended.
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

/**
 * Camera photos of proctored exams (FR-ADV-005): deleted 30 days after the exam was reviewed or ended without a pass, and
 * 90 days after it started whatever became of it. What happened during the exam and its result stay.
 */
export async function cleanUpExamPhotos(now = new Date()): Promise<number> {
  const before = (days: number) => new Date(now.getTime() - days * 86_400_000);
  const soon = before(EXAM_LIMITS.keepPhotosDays);
  const exams = await prisma.examSitting.findMany({
    where: {
      photosDeletedAt: null,
      OR: [{ reviewedAt: { lt: soon } }, { status: { in: ['FAILED', 'OPEN'] }, endsAt: { lt: soon } }, { startedAt: { lt: before(EXAM_LIMITS.keepPhotosAtMostDays) } }],
    },
    select: { id: true, photos: { select: { file: true } } },
  });
  const dir = join(resolve(process.env.UPLOADS_DIR || join(__dirname, '../../../api/uploads')), 'exam-photos');
  let deleted = 0;
  for (const exam of exams) {
    // The files first: if that fails, the next day's clean-up still knows their names.
    for (const { file } of exam.photos) if (EXAM_PHOTO_FILE.test(file)) await rm(join(dir, file), { force: true });
    await prisma.$transaction([prisma.examPhoto.deleteMany({ where: { sittingId: exam.id } }), prisma.examSitting.update({ where: { id: exam.id }, data: { photosDeletedAt: now } })]);
    deleted += exam.photos.length;
  }
  return deleted;
}

/** How long sign-ins, emailed codes and password links are kept after they end, in days. */
const KEEP_SPENT_DAYS = 30;

/**
 * Sign-ins that ended, with their address and browser, and emailed codes and links (NFR-005). A person's newest sign-in
 * stays, for the date of their last log-in in Admin, without its address and browser.
 */
export async function cleanUpSpentSignIns(now = new Date()): Promise<number> {
  const where = { expiresAt: { lt: new Date(now.getTime() - KEEP_SPENT_DAYS * 86_400_000) } };
  const sessions = await prisma.$executeRaw`
    DELETE FROM "Session" s WHERE s."expiresAt" < ${where.expiresAt.lt}
      AND EXISTS (SELECT 1 FROM "Session" n WHERE n."userId" = s."userId" AND (n."createdAt", n."id") > (s."createdAt", s."id"))`;
  await prisma.session.updateMany({ where: { ...where, OR: [{ ipAddress: { not: null } }, { userAgent: { not: null } }] }, data: { ipAddress: null, userAgent: null } });
  const codes = await prisma.$transaction([prisma.emailVerification.deleteMany({ where }), prisma.passwordResetToken.deleteMany({ where }), prisma.twoStepChallenge.deleteMany({ where })]);
  return sessions + codes.reduce((sum, c) => sum + c.count, 0);
}

/** Summaries (FR-ADV-002) still missing in any published course, such as after a failure or a new model. */
export async function missingSummaries(queue: Queue<StudyAidsJob>): Promise<void> {
  if (!aiModel()) return;
  for (const { id } of await prisma.course.findMany({ where: { status: 'PUBLISHED' }, select: { id: true } })) await queue.add('write', { courseId: id }, { removeOnComplete: true, removeOnFail: true });
}

export async function housekeeping(study: Queue<StudyAidsJob>): Promise<void> {
  await missingSummaries(study);
  const clicks = await cleanUpAffiliateClicks();
  const photos = await cleanUpExamPhotos();
  const notifications = await cleanUpNotifications();
  const signIns = await cleanUpSpentSignIns();
  console.log(`[housekeeping] deleted ${notifications} read notifications over ${INBOX_LIMITS.keepReadDays} days old, ${clicks} old clicks on affiliate links, ${photos} exam photos, and ${signIns} spent sign-ins, codes and links`);
}
