/**
 * Payouts (FR-INS-020) and Admin › Payouts and transactions (FR-ADM-006).
 *
 * Once a month, on the payout day (India time), the payout run pays each instructor what they earned up to the end of
 * the month before, less what is already paid or on its way, once that reaches the minimum. Qademy withholds TDS from
 * each payout against the instructor's PAN and sends the rest. An instructor is paid only with payout details
 * (FR-INS-001) and verified identity and tax details (FR-ADM-009); otherwise the money stays in their balance.
 *
 * Finance admins can hold an instructor's payouts (the run then makes them on hold) or one payout before it is sent,
 * and release it. A payout the bank or UPI app refuses fails, and its amount stays in the balance for the next run.
 */
import { EARNINGS_CURRENCY, monthRange, type PayoutStatus } from './earnings';

/** Until a finance admin changes them: decided for launch on 20 December 2026. */
export const DEFAULT_PAYOUT_SETTINGS: PayoutRules = { minimumMinor: 100_000, tdsBasisPoints: 10, payoutDay: 15 };

/** The payout rules: the minimum (paise), the TDS rate in basis points (10 = 0.1%), and the day of the month. */
export interface PayoutRules {
  minimumMinor: number;
  tdsBasisPoints: number;
  payoutDay: number;
}

/** The highest TDS rate finance can set: 30%. */
export const MAX_TDS_BASIS_POINTS = 3000;

/** Every problem with new payout rules, in words; empty when they are fine. */
export function payoutRulesProblems(r: Partial<Record<keyof PayoutRules, unknown>>): string[] {
  const whole = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
  const problems: string[] = [];
  if (!whole(r.minimumMinor, 100, 100_000_000)) problems.push('Give a minimum payout from ₹1 to ₹10,00,000.');
  if (!whole(r.tdsBasisPoints, 0, MAX_TDS_BASIS_POINTS)) problems.push('Give a TDS rate from 0% to 30%, to two decimal places.');
  if (!whole(r.payoutDay, 1, 28)) problems.push('Give a payout day from 1 to 28, so every month has it.');
  return problems;
}

/** "0.1%" for 10 basis points. */
export const tdsRateLabel = (basisPoints: number) => `${Number((basisPoints / 100).toFixed(2))}%`;

/** "0.1" typed by a person as basis points (10); NaN when it isn't a percentage with at most two decimals. */
export const basisPointsOf = (text: string): number => (/^\d{1,2}(\.\d{1,2})?$/.test(text.trim()) ? Math.round(Number(text.trim()) * 100) : NaN);

/** The TDS withheld from a payout, rounded to the paisa. */
export const tdsOf = (amountMinor: number, basisPoints: number) => Math.round((amountMinor * basisPoints) / 10_000);

/** The month before "2026-12": "2026-11". */
export function previousMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}
export const nextMonth = (month: string): string => {
  const [y, m] = month.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
};

/** The day of the month in India time. */
export const istDay = (when: Date) => new Date(when.getTime() + 5.5 * 3600_000).getUTCDate();

/** The payout day of a month, as a date: "2027-01-15". */
export const payoutDate = (month: string, day: number) => `${month}-${String(day).padStart(2, '0')}`;

/** The last moment a run for `month` pays earnings up to: the end of the month in India time. */
export const runCutoff = (month: string): Date => monthRange(month).end;

/**
 * The next run: which month it pays, and on what date. `ran` says whether a month was already paid. Last month's run
 * is due from the payout day of this month; once it ran, the next is this month's, on the payout day of next month.
 */
export function nextRun(now: Date, payoutDay: number, thisMonth: string, ran: (month: string) => boolean): { month: string; on: string; due: boolean } {
  const last = previousMonth(thisMonth);
  if (!ran(last)) return { month: last, on: payoutDate(thisMonth, payoutDay), due: istDay(now) >= payoutDay };
  return { month: thisMonth, on: payoutDate(nextMonth(thisMonth), payoutDay), due: false };
}

/** Why the run didn't pay an instructor. */
export const PAYOUT_SKIP_LABEL = {
  NO_DETAILS: 'No payout details',
  NOT_VERIFIED: 'Identity and tax details not verified',
  BELOW_MINIMUM: 'Below the minimum payout',
  NOTHING_DUE: 'Nothing to pay',
} as const;
export type PayoutSkip = keyof typeof PAYOUT_SKIP_LABEL;

/** What the run does for one instructor: pay them, make the payout on hold, or leave the money in their balance. */
export function planPayout(p: { payableMinor: number; minimumMinor: number; hasDetails: boolean; verified: boolean; held: boolean }): { action: 'pay' | 'hold' } | { action: 'skip'; why: PayoutSkip } {
  if (p.payableMinor <= 0) return { action: 'skip', why: 'NOTHING_DUE' };
  if (!p.hasDetails) return { action: 'skip', why: 'NO_DETAILS' };
  if (!p.verified) return { action: 'skip', why: 'NOT_VERIFIED' };
  if (p.payableMinor < p.minimumMinor) return { action: 'skip', why: 'BELOW_MINIMUM' };
  return { action: p.held ? 'hold' : 'pay' };
}

/** What a run did, kept with it. */
export interface PayoutRunSummary {
  month: string;
  cutoff: string;
  rules: PayoutRules;
  paid: number;
  sending: number;
  held: number;
  failed: number;
  /** Gross, before TDS. */
  totalMinor: number;
  tdsMinor: number;
  skipped: { instructorId: string; name: string; payableMinor: number; why: PayoutSkip }[];
}

export interface PayoutRunRow {
  month: string;
  startedAt: string;
  finishedAt: string | null;
  /** Null for the automatic run. */
  startedBy: string | null;
  summary: PayoutRunSummary | null;
}

/** A payout as finance sees it. */
export interface AdminPayout {
  id: string;
  instructor: { id: string; name: string; email: string };
  createdAt: string;
  sentAt: string | null;
  paidAt: string | null;
  periodStart: string;
  periodEnd: string;
  amountMinor: number;
  /** The part of it that is affiliate commission (FR-PAY-011). */
  commissionMinor: number;
  tdsMinor: number;
  netMinor: number;
  status: PayoutStatus;
  destination: string | null;
  runMonth: string | null;
  providerRef: string | null;
  failureReason: string | null;
  hold: { reason: string | null; by: string | null; at: string | null } | null;
  /** Can be held now: made and not yet sent. */
  canHold: boolean;
  /** Can be released or sent now: on hold, or made and not yet sent. */
  canRelease: boolean;
}

/** An instructor's balance as finance sees it, and whether the next run would pay them. */
export interface InstructorBalance {
  id: string;
  name: string;
  email: string;
  /** Earned and not paid yet, now. */
  pendingMinor: number;
  /** What the next run would pay: earned up to its cutoff, less what is paid, being sent or on hold. */
  payableMinor: number;
  /** Payouts made and not paid yet (being sent or on hold). */
  processingMinor: number;
  payoutLabel: string | null;
  verified: boolean;
  held: { reason: string | null; at: string } | null;
  /** What the next run would do. */
  next: 'pay' | 'hold' | PayoutSkip;
}

/** GET /api/admin/payouts */
export interface PayoutsBoard {
  currency: string;
  rules: PayoutRules;
  /** The month the next run pays, the date it runs, and whether it is due now. */
  nextRun: { month: string; on: string; due: boolean; cutoff: string };
  /** The run starts by itself on the payout day (PAYOUTS_AUTO_RUN); otherwise a finance admin starts it. */
  automatic: boolean;
  /** Payouts can be sent: a payout provider is set up. */
  provider: 'RAZORPAYX' | 'SANDBOX' | null;
  runs: PayoutRunRow[];
  instructors: InstructorBalance[];
  payouts: { items: AdminPayout[]; total: number; page: number; pages: number; status: PayoutStatus | null };
  totals: { paidMinor: number; tdsMinor: number; processingMinor: number; heldMinor: number; owedMinor: number };
}
export const PAYOUTS_PER_PAGE = 25;

/** A transaction: an order, as finance sees it. */
export interface AdminTransaction {
  id: string;
  createdAt: string;
  paidAt: string | null;
  status: 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED' | 'PARTIALLY_REFUNDED';
  receiptNumber: string | null;
  buyer: { id: string; name: string; email: string };
  gateway: string;
  gatewayPaymentRef: string | null;
  paymentDetail: string | null;
  currency: string;
  subtotalMinor: number;
  /** What the coupon took off, and its code (FR-PAY-005). */
  discountMinor: number;
  coupon: string | null;
  taxMinor: number;
  totalMinor: number;
  /** Split between instructors and Qademy (FR-PAY-007), for paid orders. */
  instructorsMinor: number;
  /** Affiliates' commission (FR-PAY-011), out of Qademy's part. */
  affiliatesMinor: number;
  platformMinor: number;
  /** A subscription payment (FR-PAY-008), which has no items; `instructorsMinor` is then the instructors' pool. */
  subscription: string | null;
  /** The course was bought as a gift (FR-PAY-010). */
  gift: boolean;
  /** The company it bought seats for (FR-PAY-012). */
  company: string | null;
  /** The country whose regional prices it was bought at (FR-PAY-013); the items then have their usual price. */
  priceCountry: string | null;
  /** `priceMinor` is what was paid, after any coupon (`discountMinor`). */
  items: { course: string; instructor: string | null; priceMinor: number; standardPriceMinor: number | null; seats: number | null; discountMinor: number; sale: string | null; taxMinor: number; sharePct: number | null; instructorShareMinor: number; affiliate: string | null; commissionPct: number | null; commissionMinor: number; platformShareMinor: number }[];
}

export const TRANSACTION_STATUSES = ['PAID', 'PENDING', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED'] as const;
export const TRANSACTION_STATUS_LABEL: Record<AdminTransaction['status'], string> = {
  PAID: 'Paid',
  PENDING: 'Not paid yet',
  FAILED: 'Payment failed',
  REFUNDED: 'Refunded',
  PARTIALLY_REFUNDED: 'Partly refunded',
};
export const TRANSACTIONS_PER_PAGE = 25;
export const TRANSACTIONS_EXPORT_MAX = 10_000;

/** Filters of Admin › Transactions, from the query string. Dates are India time. */
export interface TransactionQuery {
  status?: string;
  q?: string;
  from?: string;
  to?: string;
  page?: number;
}

/** GET /api/admin/transactions */
export interface TransactionsPage {
  items: AdminTransaction[];
  total: number;
  page: number;
  pages: number;
  /** Over every transaction that matches, paid ones only for the money. */
  totals: { paidCount: number; totalMinor: number; taxMinor: number; instructorsMinor: number; affiliatesMinor: number; platformMinor: number };
}

export const PayoutErrorCode = {
  INVALID: 'PAYOUT_RULES_INVALID',
  NOT_FOUND: 'PAYOUT_NOT_FOUND',
  NOT_INSTRUCTOR: 'NOT_INSTRUCTOR',
  ALREADY_RAN: 'PAYOUT_RUN_DONE',
  MONTH_OPEN: 'PAYOUT_MONTH_NOT_OVER',
  BAD_MONTH: 'PAYOUT_MONTH_INVALID',
  CANT_HOLD: 'PAYOUT_CANT_HOLD',
  CANT_RELEASE: 'PAYOUT_CANT_RELEASE',
  REASON: 'PAYOUT_REASON_NEEDED',
  OWN: 'OWN_PAYOUT',
  PROVIDER: 'PAYOUT_PROVIDER_UNAVAILABLE',
} as const;

/** A reason for holding: 10 to 500 characters, like the other reasons admins give. */
export const holdReasonProblem = (reason: unknown): string | null =>
  typeof reason === 'string' && reason.trim().length >= 10 && reason.trim().length <= 500 ? null : 'Give a reason of 10 to 500 characters. The instructor doesn’t see it.';

export { EARNINGS_CURRENCY as PAYOUT_CURRENCY };
