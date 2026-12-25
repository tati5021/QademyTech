/**
 * Revenue share (FR-PAY-007): how a sale is split between the course's instructor and Qademy.
 *
 * GST comes off the price first (Qademy collects and pays it); the instructor gets their share of the rest, and Qademy
 * keeps what remains, out of which it pays the payment gateway's fee. The share is the one in force when the sale is
 * paid, as the Instructor Terms say, and is kept with the sale, so later changes never alter it.
 */

/** How a sale came about. A sale through the instructor's own coupon or an affiliate's link can have a different share. */
export const SALE_KINDS = ['STANDARD', 'INSTRUCTOR_COUPON', 'AFFILIATE'] as const;
export type SaleKind = (typeof SALE_KINDS)[number];

export const SALE_KIND_LABEL: Record<SaleKind, string> = {
  STANDARD: 'Standard sale',
  INSTRUCTOR_COUPON: 'Sale with the instructor’s coupon',
  AFFILIATE: 'Sale through an affiliate',
};

/** The instructor's percentage for each kind of sale. */
export type ShareRates = Record<SaleKind, number>;

/** Until an admin sets others: the shares decided for launch on 20 December 2026. */
export const DEFAULT_SHARE_RATES: ShareRates = { STANDARD: 33, INSTRUCTOR_COUPON: 70, AFFILIATE: 50 };

/** The account that teaches Qademy's own courses: their sales are all Qademy's. */
export const HOUSE_INSTRUCTOR_EMAIL = 'courses@qademy.tech';

/** What is wrong with a percentage, or null. */
export const sharePctProblem = (pct: unknown): string | null =>
  typeof pct === 'number' && Number.isInteger(pct) && pct >= 0 && pct <= 100 ? null : 'Give the share as a whole number from 0 to 100.';

/** The instructor's percentage of a sale. A share agreed with one instructor replaces the standard one only. */
export const sharePctFor = (kind: SaleKind, rates: ShareRates, ownPct: number | null): number => (kind === 'STANDARD' ? (ownPct ?? rates.STANDARD) : rates[kind]);

/** Split a price (in minor units, GST included). The three parts always add up to the price. */
export function splitSale(priceMinor: number, taxMinor: number, instructorPct: number): { taxMinor: number; instructorShareMinor: number; platformShareMinor: number } {
  const net = priceMinor - taxMinor;
  const instructorShareMinor = Math.round((net * instructorPct) / 100);
  return { taxMinor, instructorShareMinor, platformShareMinor: net - instructorShareMinor };
}

/**
 * The split of a sale whose discount Qademy pays (a platform coupon or a sale, FR-ADM-007): the instructor gets their
 * share of the full price, after the GST the full price would have carried, and Qademy keeps the rest of what was paid,
 * which can be less than nothing.
 */
export function splitFundedSale(
  priceMinor: number,
  taxMinor: number,
  instructorPct: number,
  fullPriceMinor: number,
  fullTaxMinor: number,
): { taxMinor: number; instructorShareMinor: number; platformShareMinor: number } {
  if (fullPriceMinor <= priceMinor) return splitSale(priceMinor, taxMinor, instructorPct);
  const instructorShareMinor = Math.round(((fullPriceMinor - fullTaxMinor) * instructorPct) / 100);
  return { taxMinor, instructorShareMinor, platformShareMinor: priceMinor - taxMinor - instructorShareMinor };
}

/** An instructor on Admin › Revenue share. */
export interface InstructorShare {
  id: string;
  name: string;
  email: string;
  /** The share agreed with them, or null for the standard one. */
  ownPct: number | null;
  /** Accepted the Instructor Terms; until then no share of their own can be agreed. */
  acceptedTerms: boolean;
}

/** A paid course and how its price was split. */
export interface SaleSplit {
  id: string;
  paidAt: string;
  receiptNumber: string | null;
  course: string;
  /** Null when the sale is all Qademy's. */
  instructor: string | null;
  kind: SaleKind;
  sharePct: number;
  priceMinor: number;
  taxMinor: number;
  instructorShareMinor: number;
  /** The affiliate's commission (FR-PAY-011), out of Qademy's part. */
  commissionMinor: number;
  platformShareMinor: number;
  currency: string;
}

/** GET /api/admin/revenue-share, and the reply to every change of it. */
export interface RevenueShareSettings {
  rates: ShareRates;
  instructors: InstructorShare[];
  /** The latest sales, newest first. */
  sales: SaleSplit[];
}

export const RevenueShareErrorCode = {
  INVALID: 'REVENUE_SHARE_INVALID',
  NOT_INSTRUCTOR: 'NOT_INSTRUCTOR',
  NO_TERMS: 'INSTRUCTOR_TERMS_NOT_ACCEPTED',
  OWN_SHARE: 'OWN_REVENUE_SHARE',
} as const;
