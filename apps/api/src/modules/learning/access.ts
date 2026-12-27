import { Prisma, prisma } from '@qademy/db';

/** Paid for now, or in the days when a failed automatic renewal is tried again. */
const running = (now: Date): Prisma.SubscriptionWhereInput => ({ OR: [{ accessUntil: { gt: now } }, { graceUntil: { gt: now } }] });

/**
 * Who can open a course they are enrolled in (FR-PAY-008): everyone who enrolled for free or bought it, and those who
 * joined through a subscription while it is paid for. The enrolment and its progress stay when a subscription ends.
 */
export const openNow = (now = new Date()): Prisma.EnrollmentWhereInput => ({
  OR: [{ viaSubscription: false }, { course: { priceMinor: 0 } }, { user: { subscription: { is: running(now) } } }],
});

/** The same for raw queries over "Enrollment" e and "Course" c. */
export const openNowSql = Prisma.sql`(NOT e."viaSubscription" OR c."priceMinor" = 0 OR EXISTS (
  SELECT 1 FROM "Subscription" s WHERE s."userId" = e."userId" AND GREATEST(s."accessUntil", s."graceUntil") > (NOW() AT TIME ZONE 'UTC')))`;

/** A person's enrolment in a course if it is open to them now, or null. */
export const openEnrolment = (userId: string, courseId: string, db: Prisma.TransactionClient = prisma) =>
  db.enrollment.findFirst({ where: { userId, courseId, ...openNow() } });

/** Whether a person's subscription is paid for now. */
export const isSubscribed = async (userId: string, db: Prisma.TransactionClient = prisma): Promise<boolean> =>
  !!(await db.subscription.findFirst({ where: { userId, ...running(new Date()) }, select: { userId: true } }));
