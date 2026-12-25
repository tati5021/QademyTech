import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import {
  AFFILIATE_LIMITS,
  EARNINGS_CURRENCY,
  EarningsErrorCode,
  isMonth,
  monthOf,
  monthRange,
  SALES_PER_PAGE,
  withBalances,
  type EarningsMonth,
  type EarningsOverview,
  type EarningsPayout,
  type EarningsSale,
  type EarningsStatement,
  type SubscriptionEarningRow,
  type SessionUser,
  seatCount,
} from '@qademy/shared';
import { commissionBefore, commissionFields, commissionsOf, toCommission } from './affiliate-rules';
import { sellerSettings } from './invoice';
import { PayoutsService } from './payouts.service';

/** The sales an instructor earned from (FR-PAY-007), and the payouts that were made. */
const salesOf = (instructorId: string, paidAt: Prisma.DateTimeNullableFilter = { not: null }): Prisma.OrderItemWhereInput => ({
  instructorId,
  sharePct: { not: null },
  order: { status: { in: ['PAID', 'PARTIALLY_REFUNDED'] }, currency: EARNINGS_CURRENCY, paidAt },
});
const paidTo = (instructorId: string, paidAt: Prisma.DateTimeNullableFilter = { not: null }): Prisma.PayoutWhereInput => ({
  instructorId,
  currency: EARNINGS_CURRENCY,
  status: 'PAID',
  paidAt,
});

const saleFields = {
  id: true,
  saleKind: true,
  sharePct: true,
  priceMinor: true,
  seats: true,
  taxMinor: true,
  instructorShareMinor: true,
  order: { select: { paidAt: true } },
  course: { select: { title: true } },
} satisfies Prisma.OrderItemSelect;

/** The buyer and the receipt number are left out: instructors don't see who bought what. */
const toSale = (s: Prisma.OrderItemGetPayload<{ select: typeof saleFields }>): EarningsSale => ({
  id: s.id,
  paidAt: s.order.paidAt!.toISOString(),
  course: s.seats ? `${s.course.title} (${seatCount(s.seats)})` : s.course.title,
  kind: s.saleKind,
  sharePct: s.sharePct!,
  priceMinor: s.priceMinor,
  taxMinor: s.taxMinor,
  earnedMinor: s.instructorShareMinor,
});

/** What subscribers' learning earned (FR-PAY-008). */
const learningFields = { id: true, month: true, earnedAt: true, learningDays: true, amountMinor: true, course: { select: { title: true } } } satisfies Prisma.SubscriptionEarningSelect;
const toLearning = (e: Prisma.SubscriptionEarningGetPayload<{ select: typeof learningFields }>): SubscriptionEarningRow => ({
  ...e,
  earnedAt: e.earnedAt.toISOString(),
  course: e.course.title,
});
/** The most rows of subscription earnings the page lists; every one is in its month's statement. */
const LEARNING_ROWS = 60;

const toPayout = (p: Prisma.PayoutGetPayload<object>): EarningsPayout => ({
  id: p.id,
  createdAt: p.createdAt.toISOString(),
  paidAt: p.paidAt?.toISOString() ?? null,
  periodStart: p.periodStart.toISOString(),
  periodEnd: p.periodEnd.toISOString(),
  amountMinor: p.amountMinor,
  tdsMinor: p.tdsMinor,
  netMinor: p.amountMinor - p.tdsMinor,
  status: p.status,
  destination: p.destination,
});

/** An instructor's or affiliate's earnings, pending balance, payout history and monthly statements (FR-INS-019). */
@Injectable()
export class EarningsService {
  constructor(private readonly payoutsService: PayoutsService) {}

  async overview(me: SessionUser, page: number): Promise<EarningsOverview> {
    await this.requireEarner(me);
    const where = salesOf(me.id);
    const [months, payouts, total, schedule, learning, learned, commissions, linked] = await Promise.all([
      this.months(me.id),
      prisma.payout.findMany({ where: { instructorId: me.id, currency: EARNINGS_CURRENCY }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }),
      prisma.orderItem.count({ where }),
      this.payoutsService.schedule(),
      prisma.subscriptionEarning.findMany({ where: { instructorId: me.id }, orderBy: [{ month: 'desc' }, { amountMinor: 'desc' }, { id: 'asc' }], take: LEARNING_ROWS, select: learningFields }),
      prisma.subscriptionEarning.aggregate({ where: { instructorId: me.id }, _sum: { amountMinor: true } }),
      prisma.orderItem.findMany({ where: commissionsOf(me.id), orderBy: [{ order: { paidAt: 'desc' } }, { id: 'desc' }], take: AFFILIATE_LIMITS.rows, select: commissionFields }),
      prisma.orderItem.aggregate({ where: commissionsOf(me.id), _count: true, _sum: { commissionMinor: true } }),
    ]);
    const pages = Math.max(1, Math.ceil(total / SALES_PER_PAGE));
    const at = Math.min(Math.max(1, page), pages);
    const items = await prisma.orderItem.findMany({
      where,
      orderBy: [{ order: { paidAt: 'desc' } }, { id: 'desc' }],
      skip: (at - 1) * SALES_PER_PAGE,
      take: SALES_PER_PAGE,
      select: saleFields,
    });

    const sum = (k: 'earnedMinor' | 'paidMinor') => months.reduce((n, m) => n + m[k], 0);
    const [totalMinor, paidMinor] = [sum('earnedMinor'), sum('paidMinor')];
    const now = monthOf(new Date());
    return {
      currency: EARNINGS_CURRENCY,
      totalMinor,
      paidMinor,
      pendingMinor: totalMinor - paidMinor,
      processingMinor: payouts.filter((p) => p.status === 'PENDING' || p.status === 'ON_HOLD').reduce((n, p) => n + p.amountMinor, 0),
      thisMonthMinor: months.find((m) => m.month === now)?.earnedMinor ?? 0,
      schedule,
      months: [...months].reverse(),
      payouts: payouts.map(toPayout),
      sales: { items: items.map(toSale), total, page: at, pages },
      subscriptions: { items: learning.map(toLearning), totalMinor: learned._sum.amountMinor ?? 0 },
      commissions: { items: commissions.map(toCommission), total: linked._count, totalMinor: linked._sum.commissionMinor ?? 0 },
    };
  }

  /** The statement of one month: from the first month with a sale or payout up to this one. */
  async statement(me: SessionUser, month: string): Promise<EarningsStatement> {
    await this.requireEarner(me);
    const now = new Date();
    const first = (await this.months(me.id))[0]?.month;
    if (!isMonth(month) || !first || month < first || month > monthOf(now)) {
      throw new NotFoundException({ code: EarningsErrorCode.NO_STATEMENT, message: 'There is no statement for that month.' });
    }
    const { start, end } = monthRange(month);
    const inMonth = { gte: start, lt: end };
    const [salesBefore, learnedBefore, linkedBefore, paidBefore, sales, learning, commissions, payouts] = await Promise.all([
      prisma.orderItem.aggregate({ where: salesOf(me.id, { lt: start }), _sum: { instructorShareMinor: true } }),
      prisma.subscriptionEarning.aggregate({ where: { instructorId: me.id, earnedAt: { lt: start } }, _sum: { amountMinor: true } }),
      commissionBefore(start, me.id),
      prisma.payout.aggregate({ where: paidTo(me.id, { lt: start }), _sum: { amountMinor: true } }),
      prisma.orderItem.findMany({ where: salesOf(me.id, inMonth), orderBy: [{ order: { paidAt: 'asc' } }, { id: 'asc' }], select: saleFields }),
      prisma.subscriptionEarning.findMany({ where: { instructorId: me.id, month }, orderBy: [{ amountMinor: 'desc' }, { id: 'asc' }], select: learningFields }),
      prisma.orderItem.findMany({ where: commissionsOf(me.id, inMonth), orderBy: [{ order: { paidAt: 'asc' } }, { id: 'asc' }], select: commissionFields }),
      prisma.payout.findMany({ where: paidTo(me.id, inMonth), orderBy: [{ paidAt: 'asc' }, { id: 'asc' }] }),
    ]);
    const openingMinor = (salesBefore._sum.instructorShareMinor ?? 0) + (learnedBefore._sum.amountMinor ?? 0) + (linkedBefore.get(me.id) ?? 0) - (paidBefore._sum.amountMinor ?? 0);
    const earnedMinor = sales.reduce((n, s) => n + s.instructorShareMinor, 0) + learning.reduce((n, l) => n + l.amountMinor, 0) + commissions.reduce((n, c) => n + c.commissionMinor, 0);
    const paidMinor = payouts.reduce((n, p) => n + p.amountMinor, 0);
    const tdsMinor = payouts.reduce((n, p) => n + p.tdsMinor, 0);
    const seller = sellerSettings();
    return {
      month,
      open: end > now,
      issuedAt: now.toISOString(),
      currency: EARNINGS_CURRENCY,
      payer: { name: seller.legalName, address: seller.address, gstin: seller.gstin },
      instructor: { name: me.name, email: me.email },
      openingMinor,
      earnedMinor,
      paidMinor,
      closingMinor: openingMinor + earnedMinor - paidMinor,
      sales: sales.map(toSale),
      subscriptions: learning.map(toLearning),
      commissions: commissions.map(toCommission),
      affiliateOnly: !(await this.teaches(me)),
      payouts: payouts.map(toPayout),
      tdsMinor,
    };
  }

  /** Each month with a sale, subscription earnings or a payout, oldest first, with the balance at its end. */
  private async months(instructorId: string): Promise<EarningsMonth[]> {
    // Times are stored in UTC; months are India's (monthRange in @qademy/shared).
    const rows = await prisma.$queryRaw<{ month: string; sales: number; earned: bigint; paid: bigint }[]>`
      SELECT to_char((t."at" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS "month",
             SUM(t."sale")::int AS "sales", SUM(t."earned")::bigint AS "earned", SUM(t."paid")::bigint AS "paid"
      FROM (
        SELECT o."paidAt" AS "at", COALESCE(i."seats", 1) AS "sale", i."instructorShareMinor" AS "earned", 0 AS "paid"
        FROM "OrderItem" i JOIN "Order" o ON o."id" = i."orderId"
        WHERE i."instructorId" = ${instructorId} AND i."sharePct" IS NOT NULL AND o."status" IN ('PAID', 'PARTIALLY_REFUNDED')
          AND o."currency" = ${EARNINGS_CURRENCY} AND o."paidAt" IS NOT NULL
        UNION ALL
        SELECT l."earnedAt", 0, l."amountMinor", 0 FROM "SubscriptionEarning" l WHERE l."instructorId" = ${instructorId}
        UNION ALL
        SELECT o."paidAt", COALESCE(i."seats", 1), i."commissionMinor", 0
        FROM "OrderItem" i JOIN "Order" o ON o."id" = i."orderId"
        WHERE i."affiliateId" = ${instructorId} AND i."commissionPct" IS NOT NULL AND o."status" IN ('PAID', 'PARTIALLY_REFUNDED')
          AND o."currency" = ${EARNINGS_CURRENCY} AND o."paidAt" IS NOT NULL
        UNION ALL
        SELECT p."paidAt", 0, 0, p."amountMinor" FROM "Payout" p
        WHERE p."instructorId" = ${instructorId} AND p."status" = 'PAID' AND p."currency" = ${EARNINGS_CURRENCY} AND p."paidAt" IS NOT NULL
      ) t
      GROUP BY 1 ORDER BY 1`;
    return withBalances(rows.map((r) => ({ month: r.month, sales: r.sales, earnedMinor: Number(r.earned), paidMinor: Number(r.paid) })));
  }

  /** Instructors, and people who earned from courses before the role was taken away from them. */
  private async teaches(me: SessionUser): Promise<boolean> {
    return me.canTeach || !!(await prisma.orderItem.count({ where: { instructorId: me.id } })) || !!(await prisma.subscriptionEarning.count({ where: { instructorId: me.id } }));
  }

  /** People who teach or taught, and affiliates (FR-PAY-011). */
  private async requireEarner(me: SessionUser): Promise<void> {
    if ((await this.teaches(me)) || (await prisma.affiliate.count({ where: { userId: me.id } }))) return;
    throw new ForbiddenException({ code: EarningsErrorCode.NOT_INSTRUCTOR, message: 'Only instructors have earnings. Apply to teach first.' });
  }
}
