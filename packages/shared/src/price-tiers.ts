/**
 * Price tiers (FR-INS-010): a paid course costs one of the prices Qademy offers, GST included. Finance and super
 * admins keep the list at Admin › Price tiers. A course whose price is no longer on the list keeps it until the price
 * is next changed, which must then be Free or a tier.
 */

/** The tiers to start with, in paise: ₹250 to ₹5,000. Every course on Qademy when tiers came in costs one of them. */
export const DEFAULT_PRICE_TIERS_MINOR = [25000, 50000, 60000, 75000, 100000, 125000, 150000, 200000, 250000, 300000, 400000, 500000] as const;

/** The cheapest and dearest tier: ₹100 and ₹1,00,000 (the most a course has ever been allowed to cost). */
export const PRICE_TIER_MIN_MINOR = 10_000;
export const PRICE_TIER_MAX_MINOR = 10_000_000;
/** How many tiers there can be, so the builder's list stays short enough to choose from. */
export const PRICE_TIERS_MAX = 40;

/** "₹1,250", in Indian grouping. Tiers are whole rupees. */
export const tierLabel = (amountMinor: number) => `₹${(amountMinor / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** Why a new tier can't be added, or null. */
export function priceTierProblem(amountMinor: unknown, tiers: readonly number[] = []): string | null {
  if (typeof amountMinor !== 'number' || !Number.isInteger(amountMinor) || amountMinor % 100 !== 0) return 'Give the tier in whole rupees, such as 1500.';
  if (amountMinor < PRICE_TIER_MIN_MINOR || amountMinor > PRICE_TIER_MAX_MINOR) return `A tier has to be from ${tierLabel(PRICE_TIER_MIN_MINOR)} to ${tierLabel(PRICE_TIER_MAX_MINOR)}.`;
  if (tiers.includes(amountMinor)) return `${tierLabel(amountMinor)} is already a tier.`;
  if (tiers.length >= PRICE_TIERS_MAX) return `There can be at most ${PRICE_TIERS_MAX} tiers. Remove one first.`;
  return null;
}

/**
 * Why a course can't have this price, or null. It can be free, a tier, or a price it already has (`kept`: the draft's
 * saved price and its published course's price), so taking a tier away never forces a course to change.
 */
export function coursePriceProblem(priceMinor: number, tiers: readonly number[], kept: readonly (number | null | undefined)[] = []): string | null {
  if (priceMinor === 0 || tiers.includes(priceMinor) || kept.includes(priceMinor)) return null;
  return 'Choose Free or one of Qademy’s price tiers.';
}

/** The builder's price choices: Free, each tier, and the prices the course already has (`kept`) that are no longer tiers. */
export function priceOptions(tiers: readonly number[], kept: readonly (number | null | undefined)[] = []): { value: number; label: string }[] {
  const extra = [...new Set(kept.filter((k): k is number => typeof k === 'number' && k > 0 && !tiers.includes(k)))];
  return [
    { value: 0, label: 'Free' },
    ...tiers.map((t) => ({ value: t, label: tierLabel(t) })),
    ...extra.map((k) => ({ value: k, label: `${tierLabel(k)} (its price now; no longer a tier)` })),
  ].sort((a, b) => a.value - b.value);
}

/** Admin › Price tiers. */
export interface PriceTierRow {
  amountMinor: number;
  /** Published courses at this price. */
  courses: number;
  /** Drafts at this price that are not yet approved. */
  drafts: number;
}
export interface OffTierCourse {
  slug: string;
  title: string;
  priceMinor: number;
  instructor: string;
}
export interface PriceTiersBoard {
  tiers: PriceTierRow[];
  /** Published paid courses whose price is not a tier: they keep it until it is next changed. */
  offTier: OffTierCourse[];
}

export const PriceTierErrorCode = {
  INVALID: 'PRICE_TIER_INVALID',
  EXISTS: 'PRICE_TIER_EXISTS',
  NOT_FOUND: 'PRICE_TIER_NOT_FOUND',
  LAST: 'PRICE_TIER_LAST',
  NOT_A_TIER: 'PRICE_NOT_A_TIER',
} as const;
