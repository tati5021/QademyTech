import { prisma, type Prisma } from '@qademy/db';

/** The lower prices of a country's region (FR-PAY-013), by the usual price. */
export interface RegionalPrices {
  country: string;
  prices: ReadonlyMap<number, number>;
}

/** The regional prices for someone's `priceCountry`, or null when they pay the usual ones. */
export async function regionalPrices(country: string | null | undefined, db: Prisma.TransactionClient = prisma): Promise<RegionalPrices | null> {
  if (!country) return null;
  const region = await db.priceRegion.findFirst({ where: { countries: { has: country } }, select: { prices: { select: { standardMinor: true, priceMinor: true } } } });
  return region && { country, prices: new Map(region.prices.map((p) => [p.standardMinor, p.priceMinor])) };
}

/**
 * A course at someone's price. Do this where a course is read, before sales and coupons: everything after works from
 * `priceMinor`. `priceCountry` and `standardPriceMinor` are set only when the price is a regional one.
 */
export function atRegionalPrice<C extends { priceMinor: number }>(course: C, regional: RegionalPrices | null): C & { priceCountry: string | null; standardPriceMinor: number | null } {
  const price = regional?.prices.get(course.priceMinor);
  return price === undefined ? { ...course, priceCountry: null, standardPriceMinor: null } : { ...course, priceMinor: price, priceCountry: regional!.country, standardPriceMinor: course.priceMinor };
}
