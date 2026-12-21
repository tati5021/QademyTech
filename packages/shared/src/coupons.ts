/**
 * Coupons (FR-INS-011, FR-PAY-005). An instructor makes a coupon code for one of their published paid courses: a
 * percentage or an amount off, an expiry date and a usage limit. A learner applies one code at checkout, on the course
 * page or in the cart; the API checks it when it is applied and again when the payment starts, and a sale with the
 * instructor's coupon is split by the instructor-coupon share (FR-PAY-007).
 *
 * Platform-wide coupons (a coupon with no course, FR-ADM-007) are not built.
 */

export const COUPON_LIMITS = {
  codeMin: 4,
  codeMax: 20,
  /** Whole percentages: a coupon never makes a course free (make the course free instead). */
  percentMin: 1,
  percentMax: 90,
  /** In whole rupees: at least ₹1 off. */
  amountMinMinor: 100,
  /** A coupon expires at most this many days ahead. */
  maxDays: 365,
  maxUses: 10_000,
  /** Coupons an instructor can have that are still running (not expired, used up or ended). */
  runningPerInstructor: 100,
  /** What a learner pays at least, whatever the coupon: Razorpay takes payments of ₹1 and more. */
  minPayMinor: 100,
} as const;

/** Letters, digits and hyphens, starting and ending with a letter or digit: "PYTHON-50", "LAUNCH2027". */
export const COUPON_CODE_PATTERN = /^[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?$/;

/** Codes are kept and compared in capitals, without spaces around them. */
export const normalizeCouponCode = (code: string): string => code.trim().toUpperCase();

export const isCouponCode = (code: string): boolean =>
  code.length >= COUPON_LIMITS.codeMin && code.length <= COUPON_LIMITS.codeMax && COUPON_CODE_PATTERN.test(code) && !code.includes('--');

export type CouponDiscount = { percentOff: number; amountOffMinor?: null } | { amountOffMinor: number; percentOff?: null };

/**
 * The discount on a price (both in minor units). A percentage is taken in whole rupees, rounded down, so prices stay in
 * whole rupees; whatever the coupon, the learner pays at least ₹1.
 */
export function couponDiscountMinor(priceMinor: number, c: { percentOff?: number | null; amountOffMinor?: number | null }): number {
  if (priceMinor <= COUPON_LIMITS.minPayMinor) return 0;
  const off = c.percentOff ? Math.floor((priceMinor * c.percentOff) / 100 / 100) * 100 : (c.amountOffMinor ?? 0);
  return Math.max(0, Math.min(off, priceMinor - COUPON_LIMITS.minPayMinor));
}

/** "20% off" or "₹100 off". */
export function couponDiscountLabel(c: { percentOff?: number | null; amountOffMinor?: number | null }, currency = 'INR'): string {
  if (c.percentOff) return `${c.percentOff}% off`;
  const amount = (c.amountOffMinor ?? 0) / 100;
  const text = currency === 'INR' ? `₹${amount.toLocaleString('en-IN')}` : `${amount} ${currency}`;
  return `${text} off`;
}

const IST_MS = 5.5 * 60 * 60 * 1000;

/** A coupon chosen to run until a date (YYYY-MM-DD) ends at midnight at the end of that day, India time. */
export function couponEndsAt(date: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const start = new Date(Date.UTC(y, mo - 1, d));
  if (start.getUTCFullYear() !== y || start.getUTCMonth() !== mo - 1 || start.getUTCDate() !== d) return null;
  return new Date(Date.UTC(y, mo - 1, d + 1) - IST_MS);
}

/** Today's date in India (YYYY-MM-DD). */
export const indiaToday = (now = new Date()): string => new Date(now.getTime() + IST_MS).toISOString().slice(0, 10);

/** The last day (India time, YYYY-MM-DD) a coupon ending at this moment can be used on. */
export const couponLastDay = (endsAt: Date): string => new Date(endsAt.getTime() - 1 + IST_MS).toISOString().slice(0, 10);

export interface NewCoupon {
  courseSlug: string;
  code: string;
  /** Exactly one of the two. */
  percentOff?: number | null;
  /** In minor units, whole rupees. */
  amountOffMinor?: number | null;
  /** The last day it can be used, YYYY-MM-DD (India time). */
  lastDay: string;
  maxUses: number;
}

/**
 * What is wrong with a new coupon, by field (empty when it is fine). The course's price is checked too: an amount off
 * must leave at least ₹1 to pay.
 */
export function couponProblems(c: NewCoupon, coursePriceMinor: number | null, now = new Date()): Partial<Record<'code' | 'discount' | 'lastDay' | 'maxUses' | 'courseSlug', string>> {
  const p: Partial<Record<'code' | 'discount' | 'lastDay' | 'maxUses' | 'courseSlug', string>> = {};
  const L = COUPON_LIMITS;
  const code = typeof c.code === 'string' ? normalizeCouponCode(c.code) : '';
  if (!isCouponCode(code)) p.code = `Use ${L.codeMin} to ${L.codeMax} letters, digits and single hyphens, such as PYTHON-50.`;

  const hasPct = c.percentOff !== undefined && c.percentOff !== null;
  const hasAmt = c.amountOffMinor !== undefined && c.amountOffMinor !== null;
  if (hasPct === hasAmt) p.discount = 'Choose a percentage or an amount off.';
  else if (hasPct && (!Number.isInteger(c.percentOff) || c.percentOff! < L.percentMin || c.percentOff! > L.percentMax)) {
    p.discount = `A percentage from ${L.percentMin} to ${L.percentMax}.`;
  } else if (hasAmt && (!Number.isInteger(c.amountOffMinor) || c.amountOffMinor! < L.amountMinMinor || c.amountOffMinor! % 100 !== 0)) {
    p.discount = 'An amount off in whole rupees, at least ₹1.';
  } else if (hasAmt && coursePriceMinor !== null && c.amountOffMinor! > coursePriceMinor - L.minPayMinor) {
    p.discount = 'The amount off must leave at least ₹1 to pay.';
  }

  const ends = typeof c.lastDay === 'string' ? couponEndsAt(c.lastDay) : null;
  const today = indiaToday(now);
  const latest = indiaToday(new Date(now.getTime() + L.maxDays * 86_400_000));
  if (!ends) p.lastDay = 'Choose the last day the coupon can be used.';
  else if (c.lastDay < today) p.lastDay = 'The last day can’t be in the past.';
  else if (c.lastDay > latest) p.lastDay = `A coupon can run for at most ${L.maxDays} days.`;

  if (!Number.isInteger(c.maxUses) || c.maxUses < 1 || c.maxUses > L.maxUses) p.maxUses = `From 1 to ${L.maxUses.toLocaleString('en-IN')} uses.`;
  return p;
}

export type CouponState = 'running' | 'used-up' | 'expired' | 'ended';

export const COUPON_STATE_LABEL: Record<CouponState, string> = {
  running: 'Running',
  'used-up': 'Used up',
  expired: 'Expired',
  ended: 'Ended',
};

export function couponState(c: { endedAt: Date | null; expiresAt: Date | null; usedCount: number; maxUses: number | null }, now = new Date()): CouponState {
  if (c.endedAt) return 'ended';
  if (c.expiresAt && c.expiresAt <= now) return 'expired';
  if (c.maxUses !== null && c.usedCount >= c.maxUses) return 'used-up';
  return 'running';
}

/** One of the instructor's coupons (GET /api/studio/coupons). */
export interface InstructorCoupon {
  id: string;
  code: string;
  course: { slug: string; title: string; priceMinor: number; currency: string };
  percentOff: number | null;
  amountOffMinor: number | null;
  /** The last day it can be used (India time), YYYY-MM-DD. */
  lastDay: string;
  maxUses: number;
  /** Paid orders that used it. */
  usedCount: number;
  state: CouponState;
  createdAt: string;
  /** The course page with the coupon applied, to share. */
  link: string;
}

export interface InstructorCoupons {
  coupons: InstructorCoupon[];
  /** The instructor's published paid courses, which can have coupons. */
  courses: { slug: string; title: string; priceMinor: number; currency: string }[];
}

/** POST /api/payments/coupon { code, slugs }: what a coupon takes off the courses being bought. */
export interface CouponCheck {
  code: string;
  label: string;
  /** Each course being bought, with what the coupon takes off it (0 for courses it isn't for). */
  courses: { slug: string; title: string; priceMinor: number; discountMinor: number }[];
  discountMinor: number;
  /** What is paid with the coupon. */
  totalMinor: number;
  currency: string;
}

export const CouponErrorCode = {
  BAD_CODE: 'COUPON_BAD_CODE',
  NOT_FOUND: 'COUPON_NOT_FOUND',
  EXPIRED: 'COUPON_EXPIRED',
  USED_UP: 'COUPON_USED_UP',
  ENDED: 'COUPON_ENDED',
  NOT_FOR_COURSES: 'COUPON_NOT_FOR_COURSES',
  ALREADY_USED: 'COUPON_ALREADY_USED',
  OWN_COURSE: 'COUPON_OWN_COURSE',
  CODE_TAKEN: 'COUPON_CODE_TAKEN',
  INVALID: 'COUPON_INVALID',
  TOO_MANY: 'COUPON_TOO_MANY',
  COURSE_NOT_YOURS: 'COUPON_COURSE_NOT_YOURS',
} as const;
