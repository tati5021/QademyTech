import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@qademy/db';
import { CouponErrorCode, couponDiscountLabel, couponDiscountMinor, couponLastDay, isCouponCode, normalizeCouponCode, type SessionUser } from '@qademy/shared';

/** An open checkout is reused (and, with a coupon, holds one of its uses) for this long. */
export const REUSE_PENDING_MS = 30 * 60 * 1000;

/** A course being bought, as checkout knows it. */
export interface PricedCourse {
  id: string;
  slug: string;
  title: string;
  priceMinor: number;
  currency: string;
  instructorId: string;
}

export interface AppliedCoupon {
  id: string;
  code: string;
  label: string;
  /** What it takes off each course, by course id (only the courses it is for). */
  discounts: Map<string, number>;
}

const longDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/**
 * Check a coupon code against the courses being bought (FR-PAY-005), and work out what it takes off. Throws, with the
 * reason, when it can't be used: unknown, ended, expired, not for these courses, for the learner's own course, used
 * by them before, or used up. A use is held by each checkout of another learner started in the last 30 minutes and not
 * paid yet, so the last use can't be sold twice; call this inside a transaction holding the coupon's lock
 * (`lockCoupon`) when starting a checkout.
 */
export async function applyCoupon(db: Prisma.TransactionClient, user: SessionUser, raw: string, courses: PricedCourse[], now = new Date()): Promise<AppliedCoupon> {
  const code = normalizeCouponCode(raw);
  if (!isCouponCode(code)) throw new BadRequestException({ code: CouponErrorCode.BAD_CODE, message: 'That isn’t a coupon code. Check it and try again.' });
  const coupon = await db.coupon.findUnique({ where: { code }, include: { course: { select: { id: true, title: true } } } });
  // Platform-wide coupons (no course, FR-ADM-007) are not built.
  if (!coupon || !coupon.course) throw new NotFoundException({ code: CouponErrorCode.NOT_FOUND, message: `There is no coupon ${code}. Check the code and try again.` });
  if (coupon.endedAt) throw new ConflictException({ code: CouponErrorCode.ENDED, message: `Coupon ${code} has ended.` });
  if (coupon.expiresAt && coupon.expiresAt <= now) {
    throw new ConflictException({ code: CouponErrorCode.EXPIRED, message: `Coupon ${code} expired on ${longDate(couponLastDay(coupon.expiresAt))}.` });
  }
  const course = courses.find((c) => c.id === coupon.courseId);
  if (!course) throw new ConflictException({ code: CouponErrorCode.NOT_FOR_COURSES, message: `Coupon ${code} is for “${coupon.course.title}”, which you aren’t buying.` });
  if (course.instructorId === user.id) throw new ForbiddenException({ code: CouponErrorCode.OWN_COURSE, message: 'You can’t use a coupon on a course you teach.' });
  const mine = await db.order.count({ where: { couponId: coupon.id, userId: user.id, status: { in: ['PAID', 'PARTIALLY_REFUNDED'] } } });
  if (mine) throw new ConflictException({ code: CouponErrorCode.ALREADY_USED, message: `You have already used coupon ${code}.` });
  if (coupon.maxUses !== null) {
    const held = await db.order.count({
      where: { couponId: coupon.id, status: 'PENDING', userId: { not: user.id }, gatewayOrderRef: { not: null }, createdAt: { gt: new Date(now.getTime() - REUSE_PENDING_MS) } },
    });
    if (coupon.usedCount + held >= coupon.maxUses) throw new ConflictException({ code: CouponErrorCode.USED_UP, message: `Coupon ${code} has been used up.` });
  }
  return {
    id: coupon.id,
    code,
    label: couponDiscountLabel(coupon, course.currency),
    discounts: new Map([[course.id, couponDiscountMinor(course.priceMinor, coupon)]]),
  };
}

/** Hold a coupon while a checkout with it starts, so two learners can't both take its last use. */
export async function lockCoupon(tx: Prisma.TransactionClient, raw: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`coupon:${normalizeCouponCode(raw)}`}))`;
}
