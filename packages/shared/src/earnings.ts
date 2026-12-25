/**
 * Instructor earnings (FR-INS-019): what they earned from sales (FR-PAY-007), what was paid out, and what is still owed.
 *
 * Total earned = paid out + pending balance, always. Everything is worked out from the sales and payouts themselves.
 * Statements cover a calendar month in India time, like invoices, so the same statement reads the same for everyone.
 */
import { DOCUMENT_TIME_ZONE, formatInZone } from './preferences';
import type { CommissionRow } from './affiliates';
import type { SaleKind } from './revenue-share';
import type { SubscriptionEarningRow } from './subscriptions';

/** Courses are sold, and instructors paid, in rupees. */
export const EARNINGS_CURRENCY = 'INR';
export const SALES_PER_PAGE = 20;

export const PAYOUT_STATUS_LABEL = {
  PENDING: 'Being processed',
  ON_HOLD: 'On hold',
  PAID: 'Paid',
  FAILED: 'Failed: still in your balance',
} as const;
export type PayoutStatus = keyof typeof PAYOUT_STATUS_LABEL;

/** "2026-12" */
export const isMonth = (m: unknown): m is string => typeof m === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(m);

/** India is 5 hours 30 minutes ahead of UTC all year round. */
const IST_MS = 5.5 * 60 * 60 * 1000;
/** The month a moment falls in, in India time: "2026-12". */
export const monthOf = (when: Date): string => new Date(when.getTime() + IST_MS).toISOString().slice(0, 7);

/** When a month starts and when the next one does, in India time. */
export function monthRange(month: string): { start: Date; end: Date } {
  const [y, m] = month.split('-').map(Number);
  return { start: new Date(Date.UTC(y, m - 1, 1) - IST_MS), end: new Date(Date.UTC(y, m, 1) - IST_MS) };
}

/** "December 2026" */
export const monthLabel = (month: string): string => formatInZone(monthRange(month).start, 'month', DOCUMENT_TIME_ZONE);

/** One month of an instructor's earnings. */
export interface EarningsMonth {
  month: string;
  sales: number;
  earnedMinor: number;
  paidMinor: number;
  /** What Qademy owed at the end of the month (now, for the current month). */
  balanceMinor: number;
}

/** Add the balance at the end of each month; the months are given oldest first. */
export function withBalances(months: Omit<EarningsMonth, 'balanceMinor'>[]): EarningsMonth[] {
  let balanceMinor = 0;
  return months.map((m) => ({ ...m, balanceMinor: (balanceMinor += m.earnedMinor - m.paidMinor) }));
}

/** A sale as its instructor sees it: never who bought it. */
export interface EarningsSale {
  id: string;
  paidAt: string;
  course: string;
  kind: SaleKind;
  sharePct: number;
  priceMinor: number;
  taxMinor: number;
  earnedMinor: number;
}

export interface EarningsPayout {
  id: string;
  createdAt: string;
  paidAt: string | null;
  periodStart: string;
  periodEnd: string;
  /** What came off the balance; TDS was withheld from it and the rest sent (FR-INS-020). */
  amountMinor: number;
  tdsMinor: number;
  netMinor: number;
  status: PayoutStatus;
  destination: string | null;
}

/** GET /api/instructor/earnings */
export interface EarningsOverview {
  currency: string;
  totalMinor: number;
  paidMinor: number;
  /** Earned and not paid yet. */
  pendingMinor: number;
  /** The part of it in payouts being processed or on hold. */
  processingMinor: number;
  thisMonthMinor: number;
  /** When and how the next payout is made (FR-INS-020). */
  schedule: {
    /** The date of the next payout run ("2027-01-15") and the last day of the earnings it pays. */
    nextOn: string;
    paysUpTo: string;
    minimumMinor: number;
    tdsBasisPoints: number;
    /** For affiliate commission (FR-PAY-011). */
    commissionTdsBasisPoints: number;
  };
  /** Newest first. */
  months: EarningsMonth[];
  payouts: EarningsPayout[];
  sales: { items: EarningsSale[]; total: number; page: number; pages: number };
  /** What subscribers' learning earned (FR-PAY-008), newest month first, and the total of all months. */
  subscriptions: { items: SubscriptionEarningRow[]; totalMinor: number };
  /** From their affiliate links (FR-PAY-011): the latest, how many there are, and what they all earned. */
  commissions: { items: CommissionRow[]; total: number; totalMinor: number };
}

/** A month's statement. */
export interface EarningsStatement {
  month: string;
  /** Not over yet, so the statement can still change. */
  open: boolean;
  issuedAt: string;
  currency: string;
  payer: { name: string; address: string | null; gstin: string | null };
  instructor: { name: string; email: string };
  openingMinor: number;
  earnedMinor: number;
  paidMinor: number;
  closingMinor: number;
  sales: EarningsSale[];
  /** What subscribers' learning in the month earned; known once the month is over (FR-PAY-008). */
  subscriptions: SubscriptionEarningRow[];
  /** Earned from their affiliate links in the month (FR-PAY-011). */
  commissions: CommissionRow[];
  /** Earns from affiliate links only, and doesn't teach. */
  affiliateOnly: boolean;
  /** Paid in the month. */
  payouts: EarningsPayout[];
  /** TDS withheld from the month's payouts. */
  tdsMinor: number;
}

export const EarningsErrorCode = {
  NOT_INSTRUCTOR: 'NOT_INSTRUCTOR',
  NO_STATEMENT: 'STATEMENT_NOT_FOUND',
} as const;
