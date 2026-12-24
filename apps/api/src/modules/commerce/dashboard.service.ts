import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, prisma } from '@qademy/db';
import {
  addFigures,
  bucketKeys,
  currentZoneName,
  DashboardErrorCode,
  DEFAULT_TIME_ZONE,
  EARNINGS_CURRENCY,
  EarningsErrorCode,
  emptyFigures,
  resolvePeriod,
  todayIn,
  type DashboardCourse,
  type DashboardFigures,
  type InstructorDashboard,
  type SessionUser,
} from '@qademy/shared';

interface Row {
  courseId: string;
  key: string;
  enrolments: number;
  sales: number;
  earned: bigint;
  paid: bigint;
  reviews: number;
  stars: number;
}

/** A time zone Postgres and Intl both know, or Qademy's default. */
export function zoneOf(tz: string | null | undefined): string {
  const name = currentZoneName(tz || DEFAULT_TIME_ZONE);
  try {
    new Intl.DateTimeFormat('en', { timeZone: name });
    return name;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

/**
 * The instructor dashboard (FR-INS-017): enrolments, sales, earnings and ratings of the instructor's courses per day or
 * month of a period, in their own time zone. Enrolments and reviews are of the courses they teach now (not their own);
 * sales are the ones they earned from (FR-PAY-007), also of a course since handed to someone else. Earnings include what
 * subscribers' learning earned (FR-PAY-008), on the last day of its month.
 */
@Injectable()
export class DashboardService {
  async dashboard(me: SessionUser, q: { period?: string; from?: string; to?: string; course?: string }): Promise<InstructorDashboard> {
    if (!me.canTeach && !(await prisma.orderItem.count({ where: { instructorId: me.id } })) && !(await prisma.subscriptionEarning.count({ where: { instructorId: me.id } }))) {
      throw new ForbiddenException({ code: EarningsErrorCode.NOT_INSTRUCTOR, message: 'Only instructors have a dashboard. Apply to teach first.' });
    }
    const tz = zoneOf(me.timeZone);
    const local = (col: Prisma.Sql) => Prisma.sql`((${col}) AT TIME ZONE 'UTC') AT TIME ZONE ${tz}`;
    const events = Prisma.sql`
      SELECT e."courseId", ${local(Prisma.sql`e."createdAt"`)} AS "at", 1 AS "enrolments", 0 AS "sales", 0 AS "earned", 0 AS "paid", 0 AS "reviews", 0 AS "stars"
      FROM "Enrollment" e JOIN "Course" c ON c."id" = e."courseId"
      WHERE c."instructorId" = ${me.id} AND e."userId" <> ${me.id}
      UNION ALL
      SELECT i."courseId", ${local(Prisma.sql`o."paidAt"`)}, 0, COALESCE(i."seats", 1), i."instructorShareMinor", i."priceMinor", 0, 0
      FROM "OrderItem" i JOIN "Order" o ON o."id" = i."orderId"
      WHERE i."instructorId" = ${me.id} AND i."sharePct" IS NOT NULL AND o."status" IN ('PAID', 'PARTIALLY_REFUNDED')
        AND o."currency" = ${EARNINGS_CURRENCY} AND o."paidAt" IS NOT NULL
      UNION ALL
      SELECT l."courseId", ${local(Prisma.sql`l."earnedAt"`)}, 0, 0, l."amountMinor", 0, 0, 0
      FROM "SubscriptionEarning" l WHERE l."instructorId" = ${me.id}
      UNION ALL
      SELECT r."courseId", ${local(Prisma.sql`r."createdAt"`)}, 0, 0, 0, 0, 1, r."rating"
      FROM "Review" r JOIN "Course" c ON c."id" = r."courseId"
      WHERE c."instructorId" = ${me.id} AND r."hiddenAt" IS NULL AND r."userId" <> ${me.id}`;

    const today = todayIn(tz);
    const [first] = await prisma.$queryRaw<{ day: string | null }[]>`SELECT to_char(MIN(t."at"), 'YYYY-MM-DD') AS "day" FROM (${events}) t`;
    const period = resolvePeriod(q, today, first?.day ?? null);
    if ('problem' in period) throw new BadRequestException({ code: DashboardErrorCode.BAD_PERIOD, message: period.problem });

    const format = period.unit === 'day' ? 'YYYY-MM-DD' : 'YYYY-MM';
    const [rows, taught] = await Promise.all([
      prisma.$queryRaw<Row[]>`
        SELECT t."courseId", to_char(t."at", ${format}) AS "key", SUM(t."enrolments")::int AS "enrolments", SUM(t."sales")::int AS "sales",
               SUM(t."earned")::bigint AS "earned", SUM(t."paid")::bigint AS "paid", SUM(t."reviews")::int AS "reviews", SUM(t."stars")::int AS "stars"
        FROM (${events}) t
        WHERE t."at"::date BETWEEN ${period.from}::date AND ${period.to}::date
        GROUP BY 1, 2`,
      prisma.course.findMany({ where: { instructorId: me.id }, select: { id: true } }),
    ]);

    // Each course they teach, and each they earned from in the period.
    const ids = [...new Set([...taught.map((c) => c.id), ...rows.map((r) => r.courseId)])];
    const info = await prisma.course.findMany({
      where: { id: { in: ids } },
      select: { id: true, slug: true, title: true, status: true, ratingAvg: true, ratingCount: true, _count: { select: { enrollments: true } } },
    });
    const figures = (r: Row): DashboardFigures => ({
      enrolments: r.enrolments,
      sales: r.sales,
      earnedMinor: Number(r.earned),
      salesMinor: Number(r.paid),
      reviews: r.reviews,
      ratingSum: r.stars,
    });
    const byCourse = new Map(info.map((c) => [c.id, emptyFigures()]));
    for (const r of rows) addFigures(byCourse.get(r.courseId) ?? emptyFigures(), figures(r));
    const courses: DashboardCourse[] = info
      .map((c) => ({
        slug: c.slug,
        title: c.title,
        status: c.status,
        totalLearners: c._count.enrollments,
        ratingAvg: c.ratingAvg,
        ratingCount: c.ratingCount,
        ...byCourse.get(c.id)!,
      }))
      .sort((a, b) => b.earnedMinor - a.earnedMinor || b.enrolments - a.enrolments || b.reviews - a.reviews || a.title.localeCompare(b.title));

    let courseId: string | null = null;
    if (q.course) {
      courseId = info.find((c) => c.slug === q.course)?.id ?? null;
      if (!courseId) throw new NotFoundException({ code: DashboardErrorCode.UNKNOWN_COURSE, message: 'You don’t teach or earn from that course.' });
    }
    const buckets = new Map(bucketKeys(period.from, period.to, period.unit).map((key) => [key, emptyFigures()]));
    const totals = emptyFigures();
    for (const r of rows) {
      if (courseId && r.courseId !== courseId) continue;
      addFigures(totals, figures(r));
      const b = buckets.get(r.key);
      if (b) addFigures(b, figures(r));
    }
    return {
      ...period,
      timeZone: tz,
      currency: EARNINGS_CURRENCY,
      course: q.course ?? null,
      totals,
      series: [...buckets].map(([key, f]) => ({ key, ...f })),
      courses,
    };
  }
}
