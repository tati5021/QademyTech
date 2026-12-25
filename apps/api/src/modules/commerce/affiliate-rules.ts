import { prisma, type Prisma } from '@qademy/db';
import { DEFAULT_AFFILIATE_PROGRAM, EARNINGS_CURRENCY, type AffiliateProgram, type CommissionRow, seatCount } from '@qademy/shared';

/** The affiliate program's rules in force (FR-PAY-011). */
export async function affiliateProgram(db: Prisma.TransactionClient = prisma): Promise<AffiliateProgram> {
  const s = await db.affiliateSettings.findUnique({ where: { id: 'affiliates' } });
  return s ? { commissionPct: s.commissionPct, windowDays: s.windowDays, tdsBasisPoints: s.tdsBasisPoints } : { ...DEFAULT_AFFILIATE_PROGRAM };
}

/** An affiliate whose links count: not suspended, with an open account, and not Qademy staff. */
export const ACTIVE_AFFILIATE = { suspendedAt: null, user: { deletedAt: null, suspendedAt: null, adminRole: null, NOT: { roles: { has: 'ADMIN' } } } } satisfies Prisma.AffiliateWhereInput;

/** The affiliate whose link this buyer followed last, if that was within the window; never the buyer. `ref` is the cookie. */
export async function affiliateOf(db: Prisma.TransactionClient, ref: string | undefined, buyerId: string): Promise<string | null> {
  if (!ref || !/^[a-z0-9]{10,40}$/.test(ref)) return null;
  const { windowDays } = await affiliateProgram(db);
  const click = await db.affiliateClick.findFirst({
    where: { id: ref, createdAt: { gt: new Date(Date.now() - windowDays * 86_400_000) }, affiliateId: { not: buyerId }, affiliate: ACTIVE_AFFILIATE },
    select: { affiliateId: true },
  });
  return click?.affiliateId ?? null;
}

/** An affiliate's paid commissions. */
export const commissionsOf = (affiliateId: string, paidAt: Prisma.DateTimeNullableFilter = { not: null }): Prisma.OrderItemWhereInput => ({
  affiliateId,
  commissionPct: { not: null },
  order: { status: { in: ['PAID', 'PARTIALLY_REFUNDED'] }, currency: EARNINGS_CURRENCY, paidAt },
});

/** Commission earned before `before`, by affiliate. */
export async function commissionBefore(before: Date, affiliateId?: string, db: Prisma.TransactionClient = prisma): Promise<Map<string, number>> {
  const rows = await db.orderItem.groupBy({
    by: ['affiliateId'],
    where: { ...commissionsOf('', { lt: before }), affiliateId: affiliateId ?? { not: null } },
    _sum: { commissionMinor: true },
  });
  return new Map(rows.map((r) => [r.affiliateId!, r._sum.commissionMinor ?? 0]));
}

export const commissionFields = { id: true, priceMinor: true, taxMinor: true, seats: true, commissionPct: true, commissionMinor: true, order: { select: { paidAt: true } }, course: { select: { title: true } } } satisfies Prisma.OrderItemSelect;
/** The buyer is left out: affiliates don't see who bought. */
export const toCommission = (i: Prisma.OrderItemGetPayload<{ select: typeof commissionFields }>): CommissionRow => ({
  id: i.id,
  paidAt: i.order.paidAt!.toISOString(),
  course: i.seats ? `${i.course.title} (${seatCount(i.seats)})` : i.course.title,
  priceMinor: i.priceMinor,
  taxMinor: i.taxMinor,
  pct: i.commissionPct!,
  earnedMinor: i.commissionMinor,
});
