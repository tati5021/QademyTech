/**
 * Regional prices (FR-PAY-013): lower prices for chosen countries. Finance groups countries in regions at Admin ›
 * Regional prices and gives each region a lower price for any of the price tiers; a tier without one costs the usual
 * price. Everyone still pays in rupees. Sales and coupons come off the regional price, and instructors earn their share
 * of what was paid.
 */
import { COUNTRY_CODES } from './auth';
import { SELLING_COUNTRY } from './local-prices';
import { PRICE_TIER_MIN_MINOR, tierLabel } from './price-tiers';

export const REGION_LIMITS = { nameMin: 3, nameMax: 60, regions: 20 } as const;

export const RegionalPriceErrorCode = {
  INVALID: 'PRICE_REGION_INVALID',
  NOT_FOUND: 'PRICE_REGION_NOT_FOUND',
} as const;

/** A region as finance writes it: `prices` has the tiers with a lower price, in paise. */
export interface NewPriceRegion {
  name: string;
  countries: string[];
  prices: { standardMinor: number; priceMinor: number }[];
}
export interface PriceRegion extends NewPriceRegion {
  id: string;
  /** Paid orders at this region's prices, by the country they were bought for. */
  orders: number;
}

/** Admin › Regional prices. `standard` is the prices that can be lowered: the tiers, and those of courses not on one. */
export interface RegionalPricesBoard {
  regions: PriceRegion[];
  standard: { amountMinor: number; courses: number }[];
}

export type RegionField = 'name' | 'countries' | 'prices';

/** What is wrong with a region, by field. `others` are the other regions; `standard` the prices that can be lowered. */
export function regionProblems(r: NewPriceRegion, others: Pick<PriceRegion, 'name' | 'countries'>[], standard: readonly number[]): Partial<Record<RegionField, string>> {
  const p: Partial<Record<RegionField, string>> = {};
  const name = r.name.trim();
  if (name.length < REGION_LIMITS.nameMin || name.length > REGION_LIMITS.nameMax) p.name = `A name of ${REGION_LIMITS.nameMin} to ${REGION_LIMITS.nameMax} characters, such as South Asia.`;
  else if (others.some((o) => o.name.toLowerCase() === name.toLowerCase())) p.name = `There is a region called ${name} already.`;

  const taken = r.countries.map((c) => ({ c, by: others.find((o) => o.countries.includes(c)) })).find((x) => x.by);
  if (!r.countries.length) p.countries = 'Choose at least one country.';
  else if (r.countries.includes(SELLING_COUNTRY)) p.countries = 'India always has the usual prices.';
  else if (new Set(r.countries).size !== r.countries.length || r.countries.some((c) => !(COUNTRY_CODES as readonly string[]).includes(c))) p.countries = 'Choose countries from the list, each once.';
  else if (taken) p.countries = `${countryName(taken.c)} is in ${taken.by!.name} already. A country can be in one region only.`;

  if (!r.prices.length) p.prices = 'Give a lower price for at least one tier.';
  else if (new Set(r.prices.map((x) => x.standardMinor)).size !== r.prices.length) p.prices = 'Give each tier one price.';
  else
    for (const x of r.prices) {
      const of = tierLabel(x.standardMinor);
      if (!standard.includes(x.standardMinor)) p.prices = `${of} isn’t one of the prices courses have.`;
      else if (!Number.isInteger(x.priceMinor) || x.priceMinor % 100 !== 0) p.prices = `Give the price instead of ${of} in whole rupees.`;
      else if (x.priceMinor < PRICE_TIER_MIN_MINOR) p.prices = `The price instead of ${of} has to be at least ${tierLabel(PRICE_TIER_MIN_MINOR)}.`;
      else if (x.priceMinor >= x.standardMinor) p.prices = `The price instead of ${of} has to be lower than ${of}. Leave it empty to keep the usual price.`;
      if (p.prices) break;
    }
  return p;
}

/** A price lowered by a percentage, to the nearest ₹10; null when that isn't lower, or is under the least price. */
export function lowerBy(standardMinor: number, percent: number): number | null {
  const price = Math.round((standardMinor * (100 - percent)) / 100 / 1000) * 1000;
  return price < standardMinor && price >= PRICE_TIER_MIN_MINOR ? price : null;
}

/** "Sri Lanka" for LK. */
export function countryName(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Where the content networks in front of a site say a visitor is. */
export const COUNTRY_HEADERS = ['cf-ipcountry', 'cloudfront-viewer-country', 'x-vercel-ip-country'] as const;

type Env = Record<string, string | undefined>;
const serverEnv = (): Env => (typeof process === 'undefined' ? {} : process.env);

/**
 * The headers to believe about where a visitor is. A visitor can send any header themselves, so a live site believes only
 * the one its content network sets, named in COUNTRY_HEADER, and none until it is named (NFR-004). Outside production, all
 * of the known ones, unless one is named.
 */
export function countryHeaders(env: Env = serverEnv()): readonly string[] {
  const named = (env.COUNTRY_HEADER ?? '').trim().toLowerCase();
  if (/^[a-z0-9-]+$/.test(named)) return [named];
  return env.NODE_ENV === 'production' ? [] : COUNTRY_HEADERS;
}

/** The country those headers give; null when there is none or it is unknown (XX). Tor (T1) is a place of its own. */
export function visitorCountry(header: (name: string) => string | string[] | null | undefined, env?: Env): string | null {
  for (const name of countryHeaders(env)) {
    const value = header(name);
    const code = (Array.isArray(value) ? value[0] : value)?.trim().toUpperCase();
    if (code && /^[A-Z][A-Z0-9]$/.test(code) && code !== 'XX') return code;
  }
  return null;
}

/**
 * The country whose prices someone gets. For an account it is the country given at sign-up, which they can't change, and
 * only while they aren't seen in another one: a cheaper country chosen at sign-up isn't enough. A guest sees the prices of
 * where they are. Null for the usual prices.
 *
 * On a live site an account must be seen in its country: when nothing says where someone is, they get the usual prices.
 */
export function priceCountryOf(account: { country: string | null } | null, seen: string | null, env: Env = serverEnv()): string | null {
  const believed = seen ?? (env.NODE_ENV === 'production' ? null : account?.country ?? null);
  const country = account && believed !== account.country ? null : believed;
  return country === SELLING_COUNTRY ? null : country;
}
