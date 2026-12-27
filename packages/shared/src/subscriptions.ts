/**
 * Subscriptions (FR-PAY-008, FR-PAY-009) and the courses instructors put in them (FR-INS-012).
 *
 * A subscription opens every course in the subscription catalog for a month or a year, paid in advance. By default it
 * doesn't renew by itself: the learner is reminded before it ends and pays for the next period, which starts when the
 * current one ends. Who chooses automatic renewal is charged for each next period, at the price they agreed to, and told
 * before every charge. Cancelling stops the charges and the reminders; the courses stay open until the paid time is
 * over. Progress is always kept.
 *
 * Instructors are paid by learning. A fixed share of what subscribers paid, after GST, is the instructors' pool. Each
 * payment counts towards the months it covers, in proportion to the time; when a month is over its pool is split
 * between courses by learning days: one for each subscriber, course and day (India time). A month in which nobody learned
 * hands its pool on to the next one.
 */
import type { CheckoutGateway } from './payments';

export const SUBSCRIPTION_PLANS = ['MONTHLY', 'ANNUAL'] as const;
export type SubscriptionPlan = (typeof SUBSCRIPTION_PLANS)[number];
export const SUBSCRIPTION_PLAN_LABEL: Record<SubscriptionPlan, string> = { MONTHLY: 'Monthly', ANNUAL: 'Annual' };
/** "Monthly subscription" */
export const subscriptionTitle = (plan: SubscriptionPlan): string => `${SUBSCRIPTION_PLAN_LABEL[plan]} subscription`;

/** What finance and super admins set at Admin › Subscriptions. Prices are in paise and include GST. */
export interface SubscriptionRules {
  /** Whether subscriptions can be bought. Turning it off never closes a subscription already paid for. */
  open: boolean;
  monthlyMinor: number;
  annualMinor: number;
  /** The instructors' percentage of subscription income after GST; kept with each payment as it was when paid. */
  poolPct: number;
}

/** Placeholders until finance sets real ones; nothing is on sale before that. */
export const DEFAULT_SUBSCRIPTION_RULES: SubscriptionRules = { open: false, monthlyMinor: 49900, annualMinor: 499000, poolPct: 50 };
export const SUBSCRIPTION_LIMITS = { minMinor: 100, maxMinor: 10_000_000, renewWithinDays: 31, historyMonths: 24 } as const;

/** What is wrong with the settings, one sentence for each problem. */
export function subscriptionRulesProblems(r: Partial<SubscriptionRules>): string[] {
  const problems: string[] = [];
  const price = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v % 100 === 0 && v >= SUBSCRIPTION_LIMITS.minMinor && v <= SUBSCRIPTION_LIMITS.maxMinor;
  if (typeof r.open !== 'boolean') problems.push('Say whether subscriptions are on sale.');
  if (!price(r.monthlyMinor)) problems.push('Give the monthly price in whole rupees, from 1 to 1,00,000.');
  if (!price(r.annualMinor)) problems.push('Give the annual price in whole rupees, from 1 to 1,00,000.');
  if (price(r.monthlyMinor) && price(r.annualMinor)) {
    if (r.annualMinor > r.monthlyMinor * 12) problems.push('The annual price can’t be more than twelve monthly payments.');
    else if (r.annualMinor < r.monthlyMinor) problems.push('The annual price can’t be less than one month.');
  }
  if (typeof r.poolPct !== 'number' || !Number.isInteger(r.poolPct) || r.poolPct < 0 || r.poolPct > 100) problems.push('Give the instructors’ share as a whole number from 0 to 100.');
  return problems;
}

export const planPrice = (r: SubscriptionRules, plan: SubscriptionPlan): number => (plan === 'ANNUAL' ? r.annualMinor : r.monthlyMinor);

const DAY_MS = 86_400_000;
const IST_MS = 5.5 * 60 * 60 * 1000;

/** When a period paid from `start` ends: the same time a month or a year later in India, or on the month's last day. */
export function subscriptionPeriodEnd(start: Date, plan: SubscriptionPlan): Date {
  const d = new Date(start.getTime() + IST_MS);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + (plan === 'ANNUAL' ? 12 : 1));
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return new Date(d.getTime() - IST_MS);
}

/** Whether another period can be paid now: at most one is paid ahead, so nobody pays twice by mistake. */
export const canPaySubscription = (accessUntil: Date | null, now: Date): boolean =>
  !accessUntil || accessUntil.getTime() - now.getTime() <= SUBSCRIPTION_LIMITS.renewWithinDays * DAY_MS;

/** How many days before the end the learner is reminded to renew. */
export const RENEWAL_REMINDER_DAYS: Record<SubscriptionPlan, number> = { MONTHLY: 3, ANNUAL: 14 };
export const renewalReminderDue = (s: { plan: SubscriptionPlan; accessUntil: Date; cancelled: boolean }, now: Date): boolean =>
  !s.cancelled && s.accessUntil > now && s.accessUntil.getTime() - now.getTime() <= RENEWAL_REMINDER_DAYS[s.plan] * DAY_MS;

/** While a failed automatic charge is tried again (Razorpay: on three more days), the courses stay open this long. */
export const RENEWAL_GRACE_DAYS = 4;
export const graceEnd = (accessUntil: Date): Date => new Date(accessUntil.getTime() + RENEWAL_GRACE_DAYS * DAY_MS);

/** Automatic renewal can be turned on for a running subscription until this long before its end: the bank is told of a charge before it is made. */
export const RENEWAL_LEAD_DAYS = 2;
export const canTurnOnRenewal = (accessUntil: Date, now: Date): boolean => accessUntil.getTime() - now.getTime() >= RENEWAL_LEAD_DAYS * DAY_MS;

/** How many charges an automatic renewal is set up for: ten years, the most Razorpay takes. */
export const RENEWAL_CHARGES: Record<SubscriptionPlan, number> = { MONTHLY: 120, ANNUAL: 10 };

/**
 * When a period paid by an automatic charge ends: the gateway's own end of it, so its next charge falls on that day, or
 * ours when it gives none that makes sense.
 */
export function renewedPeriodEnd(start: Date, plan: SubscriptionPlan, gatewayEnd: Date | null): Date {
  const ours = subscriptionPeriodEnd(start, plan);
  return gatewayEnd && Math.abs(gatewayEnd.getTime() - ours.getTime()) <= 5 * DAY_MS ? gatewayEnd : ours;
}

/** The instructors' part of a payment, GST already taken off. */
export const poolOf = (netMinor: number, poolPct: number): number => Math.round((netMinor * poolPct) / 100);

/**
 * How much of a payment for the time from `start` to `end` has been used up at `at`. The parts of the months a payment
 * covers are differences of this, so they always add up to the payment.
 */
export function accruedMinor(amountMinor: number, start: Date, end: Date, at: Date): number {
  const whole = end.getTime() - start.getTime();
  const gone = Math.min(Math.max(at.getTime() - start.getTime(), 0), whole);
  return whole > 0 ? Math.round((amountMinor * gone) / whole) : amountMinor;
}

/**
 * Split a pool between courses by their learning days. The paise left over by rounding go to the largest remainders, so
 * the parts always add up to the pool. Without any learning nothing is given out.
 */
export function splitPool<T extends { days: number }>(poolMinor: number, courses: T[]): (T & { amountMinor: number })[] {
  const total = courses.reduce((n, c) => n + c.days, 0);
  if (!total) return courses.map((c) => ({ ...c, amountMinor: 0 }));
  const parts = courses.map((c, i) => {
    const exact = poolMinor * c.days;
    return { c, i, amountMinor: Math.floor(exact / total), rest: exact % total };
  });
  let left = poolMinor - parts.reduce((n, p) => n + p.amountMinor, 0);
  for (const p of [...parts].sort((a, b) => b.rest - a.rest || a.i - b.i)) {
    if (left <= 0) break;
    p.amountMinor++;
    left--;
  }
  return parts.map((p) => ({ ...p.c, amountMinor: p.amountMinor }));
}

/** A learner's own subscription. */
export interface SubscriptionView {
  plan: SubscriptionPlan;
  /** When the current unbroken subscription began. */
  startedAt: string;
  accessUntil: string;
  active: boolean;
  cancelled: boolean;
  /** Whether they can pay for the next period now, and otherwise from when. */
  canPay: boolean;
  payFrom: string | null;
  /** Automatic renewal, when it is on: what is charged and when. `failed`: the last charge didn't go through, and is tried again. */
  renewal: { priceMinor: number; chargeOn: string; failed: boolean; openUntil: string } | null;
  /** Whether automatic renewal can be turned on for it now, at `priceMinor` from its end. */
  canTurnOnRenewal: boolean;
}

export interface SubscriptionCourse {
  slug: string;
  title: string;
  level: string;
  instructor: string;
  /** The top-level category, for grouping. */
  category: string | null;
}

/** GET /api/subscription, and the reply to cancelling and resuming: the offer, and the person's own subscription. */
export interface SubscriptionOffer {
  /** On sale: finance opened it, payments work, and there are courses in it. */
  open: boolean;
  currency: string;
  plans: { plan: SubscriptionPlan; priceMinor: number }[];
  courses: SubscriptionCourse[];
  gateway: CheckoutGateway | null;
  signedIn: boolean;
  /** Whether automatic renewal can be chosen. */
  autoRenewal: boolean;
  mine: SubscriptionView | null;
}

/** A month whose pool was split. */
export interface SubscriptionMonthRow {
  month: string;
  /** The part of subscribers' payments that belongs to the month, after GST. */
  incomeMinor: number;
  /** The instructors' part of it, and what earlier months handed on. */
  poolMinor: number;
  carriedInMinor: number;
  /** Given to instructors, kept by Qademy for its own courses, and handed on to the next month. */
  instructorsMinor: number;
  houseMinor: number;
  carriedOutMinor: number;
  learningDays: number;
  /** Null while the month is running: the figures are so far. */
  settledAt: string | null;
}

/** A course in Admin › Subscriptions: Qademy's own, which finance puts in or takes out. */
export interface HouseCourse {
  slug: string;
  title: string;
  inSubscription: boolean;
  inSales: boolean;
}

/** GET /api/admin/subscriptions, and the reply to every change there. */
export interface SubscriptionsBoard {
  rules: SubscriptionRules;
  /** Finance has never saved the settings: these are the placeholders. */
  placeholder: boolean;
  currency: string;
  active: Record<SubscriptionPlan, number>;
  /** Active, but not to be renewed. */
  cancelled: number;
  /** Active, and renewed automatically. */
  renewing: number;
  /** Courses in the catalog, Qademy's own and instructors'. */
  courses: number;
  current: SubscriptionMonthRow;
  /** Newest first. */
  months: SubscriptionMonthRow[];
  house: HouseCourse[];
}

/** An instructor's course on Instructor › Subscriptions and sales. */
export interface ProgramCourse {
  slug: string;
  title: string;
  priceMinor: number;
  currency: string;
  inSubscription: boolean;
  inSales: boolean;
  /** Learners who have it open through a subscription now. */
  subscribers: number;
  /** Learning days this month so far that count for its pay. */
  daysThisMonth: number;
}

/** GET /api/instructor/programs, and the reply to every change there. */
export interface InstructorPrograms {
  open: boolean;
  poolPct: number;
  courses: ProgramCourse[];
}

/** What a course earned from subscriptions in a month, as its instructor sees it: never who learned. */
export interface SubscriptionEarningRow {
  id: string;
  month: string;
  /** When it was earned: the end of the month. */
  earnedAt: string;
  course: string;
  learningDays: number;
  amountMinor: number;
}

export const SubscriptionErrorCode = {
  INVALID: 'SUBSCRIPTION_RULES_INVALID',
  CLOSED: 'SUBSCRIPTIONS_CLOSED',
  TOO_EARLY: 'SUBSCRIPTION_PAID_AHEAD',
  NONE: 'NO_SUBSCRIPTION',
  NO_RENEWAL: 'AUTO_RENEWAL_UNAVAILABLE',
  UNKNOWN_COURSE: 'PROGRAM_COURSE_NOT_FOUND',
} as const;
