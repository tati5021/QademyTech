import { Injectable, Logger } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import { commissionBefore } from './affiliate-rules';
import { accruedMinor, EARNINGS_CURRENCY, HOUSE_INSTRUCTOR_EMAIL, monthOf, monthRange, splitPool, SUBSCRIPTION_LIMITS, type SubscriptionMonthRow } from '@qademy/shared';

interface CourseDays {
  courseId: string;
  instructorId: string | null;
  days: number;
}
interface MonthFigures {
  incomeMinor: number;
  poolMinor: number;
  carriedInMinor: number;
  carriedOutMinor: number;
  learningDays: number;
  parts: (CourseDays & { amountMinor: number })[];
}
const PAID = ['PAID', 'PARTIALLY_REFUNDED'] as const;
const sumOf = (parts: MonthFigures['parts'], house: boolean) => parts.reduce((n, p) => n + ((p.instructorId === null) === house ? p.amountMinor : 0), 0);

/**
 * What people earned before `before`, by person: from sales of their courses (FR-PAY-007), from subscriptions
 * (FR-PAY-008) and as commission from their affiliate links (FR-PAY-011).
 */
export async function earnedBefore(before: Date, instructorId?: string, db: Prisma.TransactionClient = prisma): Promise<Map<string, number>> {
  const who = instructorId ? { instructorId } : { instructorId: { not: null } };
  const [sales, learning, commission] = await Promise.all([
    db.orderItem.groupBy({
      by: ['instructorId'],
      where: { ...who, sharePct: { not: null }, order: { status: { in: [...PAID] }, currency: EARNINGS_CURRENCY, paidAt: { lt: before } } },
      _sum: { instructorShareMinor: true },
    }),
    db.subscriptionEarning.groupBy({ by: ['instructorId'], where: { ...who, earnedAt: { lt: before } }, _sum: { amountMinor: true } }),
    commissionBefore(before, instructorId, db),
  ]);
  const total = new Map<string, number>();
  for (const s of sales) total.set(s.instructorId!, s._sum.instructorShareMinor ?? 0);
  for (const l of learning) total.set(l.instructorId!, (total.get(l.instructorId!) ?? 0) + (l._sum.amountMinor ?? 0));
  for (const [id, minor] of commission) total.set(id, (total.get(id) ?? 0) + minor);
  return total;
}

/**
 * Pay by learning (FR-PAY-008): splits each finished month's subscription pool between courses by learning days, once.
 * The payout run calls it first, so a month's subscription earnings are always in that month's payout.
 */
@Injectable()
export class SubscriptionIncomeService {
  private readonly logger = new Logger(SubscriptionIncomeService.name);

  /** Split every finished month that subscribers paid for and that wasn't split yet, oldest first. */
  async settleDue(now = new Date()): Promise<string[]> {
    const due = await prisma.$queryRaw<{ month: string }[]>`
      SELECT DISTINCT to_char(g, 'YYYY-MM') AS "month"
      FROM "SubscriptionPeriod" p JOIN "Order" o ON o."id" = p."orderId",
        generate_series(date_trunc('month', p."startsAt" + interval '330 minutes'), p."endsAt" + interval '330 minutes' - interval '1 millisecond', interval '1 month') g
      WHERE p."startsAt" IS NOT NULL AND o."status" IN ('PAID', 'PARTIALLY_REFUNDED')
        AND to_char(g, 'YYYY-MM') < ${monthOf(now)}
        AND NOT EXISTS (SELECT 1 FROM "SubscriptionMonth" m WHERE m."month" = to_char(g, 'YYYY-MM'))
      ORDER BY 1`;
    for (const { month } of due) await this.settle(month);
    return due.map((d) => d.month);
  }

  private async settle(month: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('subscription-months'))`;
      if (await tx.subscriptionMonth.findUnique({ where: { month } })) return;
      const { parts, ...figures } = await this.figures(month, tx);
      const earnedAt = new Date(monthRange(month).end.getTime() - 1000);
      await tx.subscriptionMonth.create({ data: { month, ...figures } });
      await tx.subscriptionEarning.createMany({
        data: parts.map((p) => ({ month, courseId: p.courseId, instructorId: p.instructorId, learningDays: p.days, amountMinor: p.amountMinor, earnedAt })),
      });
      this.logger.log(`Subscriptions of ${month}: ${figures.poolMinor + figures.carriedInMinor - figures.carriedOutMinor} paise split over ${figures.learningDays} learning days in ${parts.length} courses`);
    });
  }

  /** The figures of a month from the payments that cover it and the learning days in it, so far when it is running. */
  private async figures(month: string, db: Prisma.TransactionClient = prisma): Promise<MonthFigures> {
    const { start, end } = monthRange(month);
    const [periods, before, parts] = await Promise.all([
      db.subscriptionPeriod.findMany({
        where: { startsAt: { lt: end }, endsAt: { gt: start }, order: { status: { in: [...PAID] } } },
        select: { startsAt: true, endsAt: true, netMinor: true, poolMinor: true },
      }),
      db.subscriptionMonth.findFirst({ where: { month: { lt: month } }, orderBy: { month: 'desc' }, select: { carriedOutMinor: true } }),
      this.learning(month, undefined, db),
    ]);
    const inMonth = (amount: number, p: (typeof periods)[number]) => accruedMinor(amount, p.startsAt!, p.endsAt!, end) - accruedMinor(amount, p.startsAt!, p.endsAt!, start);
    const poolMinor = periods.reduce((n, p) => n + inMonth(p.poolMinor, p), 0);
    const carriedInMinor = before?.carriedOutMinor ?? 0;
    const learningDays = parts.reduce((n, p) => n + p.days, 0);
    return {
      incomeMinor: periods.reduce((n, p) => n + inMonth(p.netMinor, p), 0),
      poolMinor,
      carriedInMinor,
      // Nobody learned: the instructors' money waits for the next month instead of going to Qademy.
      carriedOutMinor: learningDays ? 0 : poolMinor + carriedInMinor,
      learningDays,
      parts: splitPool(poolMinor + carriedInMinor, parts),
    };
  }

  /**
   * The learning days of subscribers in each course in a month, or in one instructor's courses. An instructor's own
   * learning in their own course never counts. Qademy's own courses have no instructor to pay.
   */
  async learning(month: string, instructorId?: string, db: Prisma.TransactionClient = prisma): Promise<CourseDays[]> {
    const rows = await db.$queryRaw<(CourseDays & { email: string })[]>`
      SELECT a."courseId", c."instructorId", u."email", COUNT(*)::int AS "days"
      FROM "LearnerActivity" a JOIN "Course" c ON c."id" = a."courseId" JOIN "User" u ON u."id" = c."instructorId"
      WHERE a."viaSubscription" AND a."day" >= ${`${month}-01`}::date AND a."day" < (${`${month}-01`}::date + interval '1 month')
        AND a."userId" <> c."instructorId" AND (${instructorId ?? null}::text IS NULL OR c."instructorId" = ${instructorId ?? null})
      GROUP BY 1, 2, 3 ORDER BY 1`;
    return rows.map(({ email, ...r }) => ({ ...r, instructorId: email === HOUSE_INSTRUCTOR_EMAIL ? null : r.instructorId }));
  }

  /** The running month so far, and the latest months that were split, newest first. */
  async months(now = new Date()): Promise<{ current: SubscriptionMonthRow; months: SubscriptionMonthRow[] }> {
    const month = monthOf(now);
    const [{ parts, ...f }, rows] = await Promise.all([
      this.figures(month),
      prisma.subscriptionMonth.findMany({ orderBy: { month: 'desc' }, take: SUBSCRIPTION_LIMITS.historyMonths, include: { earnings: { select: { instructorId: true, amountMinor: true } } } }),
    ]);
    return {
      current: { month, ...f, instructorsMinor: sumOf(parts, false), houseMinor: sumOf(parts, true), settledAt: null },
      months: rows.map(({ earnings, settledAt, ...m }) => ({
        ...m,
        instructorsMinor: earnings.reduce((n, e) => n + (e.instructorId ? e.amountMinor : 0), 0),
        houseMinor: earnings.reduce((n, e) => n + (e.instructorId ? 0 : e.amountMinor), 0),
        settledAt: settledAt.toISOString(),
      })),
    };
  }
}
