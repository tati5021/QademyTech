import { prisma, type Prisma } from '@qademy/db';
import { couponDiscountMinor, saleFor, type ActiveSale, type CourseSale } from '@qademy/shared';

/** The sales running now (FR-ADM-007): started, not over, not ended early. */
export async function activeSales(db: Prisma.TransactionClient = prisma, now = new Date()): Promise<ActiveSale[]> {
  return db.sale.findMany({
    where: { startsAt: { lte: now }, endsAt: { gt: now }, endedAt: null },
    select: { id: true, name: true, percentOff: true, categoryIds: true, endsAt: true },
  });
}

/** A course's top-level category: its category's parent, or the category itself when it has none. */
export const topCategoryOf = (category: { id: string; parentId: string | null } | null | undefined): string | null =>
  category ? (category.parentId ?? category.id) : null;

/** The category fields `topCategoryOf` needs, for a Prisma select. */
export const categoryForSale = { select: { id: true, parentId: true } } as const;

/** The sale on a course now, as the catalog and the cart show it, or null. */
export function courseSale(course: { priceMinor: number; topCategoryId: string | null; inSales: boolean }, sales: ActiveSale[]): CourseSale | null {
  const sale = saleFor(course, sales);
  if (!sale) return null;
  const off = couponDiscountMinor(course.priceMinor, { percentOff: sale.percentOff });
  if (off <= 0) return null;
  return { name: sale.name, percentOff: sale.percentOff, priceMinor: course.priceMinor - off, endsAt: sale.endsAt.toISOString() };
}
