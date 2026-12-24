import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, prisma } from '@qademy/db';
import {
  addDays,
  ANALYTICS_LIMITS,
  AnalyticsErrorCode,
  bucketKeys,
  EARNINGS_CURRENCY,
  hardestQuestions,
  markDrops,
  questionText,
  resolvePeriod,
  sharePct,
  todayIn,
  type AdminBucket,
  type AdminDashboard,
  type AdminFigures,
  type AdminTopCourse,
  type AnalyticsCourseRow,
  type CourseAnalytics,
  type InstructorAnalytics,
  type PageReach,
  type QuizQuestionResult,
  type QuizResult,
  type ResolvedPeriod,
  type SessionUser,
} from '@qademy/shared';
import { zoneOf } from '../commerce/dashboard.service';
import { PlayerService } from '../learning/player.service';

/** A timestamp column as the time in a time zone. */
const local = (col: Prisma.Sql, tz: string) => Prisma.sql`((${col}) AT TIME ZONE 'UTC') AT TIME ZONE ${tz}`;
const pageIdOf = (sourceKey: string | null, slug: string, id: string) => (sourceKey?.startsWith(`${slug}/`) ? sourceKey.slice(slug.length + 1) : id);
const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

/** Who may open the admin dashboard: any staff (FR-ADM-008). */
export const isStaffUser = (u: SessionUser) => u.canReview || u.canManageUsers || u.canVerifyInstructors || u.canViewAudit;

/**
 * Learning analytics for instructors (FR-INS-018) and the admin dashboard (FR-ADM-008).
 *
 * Active learners come from LearnerActivity (one row per learner, course and day, India time) from its first day on;
 * before it they are estimated from each page's latest progress, quiz tries and work handed in.
 */
@Injectable()
export class AnalyticsService {
  constructor(private readonly player: PlayerService) {}

  /** The first day with recorded activity; days before it are estimated. Today + 1 when nothing is recorded yet. */
  private async activitySince(today: string): Promise<string> {
    const [row] = await prisma.$queryRaw<{ day: string | null }[]>`SELECT to_char(MIN("day"), 'YYYY-MM-DD') AS "day" FROM "LearnerActivity"`;
    return row?.day ?? addDays(today, 1);
  }

  /** Every learning event as (userId, courseId, day): recorded days, and estimated ones before `since`. */
  private activity(tz: string, since: string): Prisma.Sql {
    const day = (col: Prisma.Sql) => Prisma.sql`(${local(col, tz)})::date`;
    return Prisma.sql`
      SELECT a."userId", a."courseId", a."day" AS "d" FROM "LearnerActivity" a WHERE a."day" >= ${since}::date
      UNION ALL
      SELECT lp."userId", s."courseId", ${day(Prisma.sql`lp."updatedAt"`)} FROM "LectureProgress" lp
        JOIN "Lecture" l ON l."id" = lp."lectureId" JOIN "Section" s ON s."id" = l."sectionId"
        WHERE ${day(Prisma.sql`lp."updatedAt"`)} < ${since}::date
      UNION ALL
      SELECT qa."userId", s."courseId", ${day(Prisma.sql`qa."createdAt"`)} FROM "QuizAttempt" qa
        JOIN "Quiz" q ON q."id" = qa."quizId" JOIN "Lecture" l ON l."id" = q."lectureId" JOIN "Section" s ON s."id" = l."sectionId"
        WHERE ${day(Prisma.sql`qa."createdAt"`)} < ${since}::date
      UNION ALL
      SELECT sb."userId", s."courseId", ${day(Prisma.sql`sb."submittedAt"`)} FROM "Submission" sb
        JOIN "Assignment" asg ON asg."id" = sb."assignmentId" JOIN "Lecture" l ON l."id" = asg."lectureId" JOIN "Section" s ON s."id" = l."sectionId"
        WHERE ${day(Prisma.sql`sb."submittedAt"`)} < ${since}::date`;
  }

  private period(q: { period?: string; from?: string; to?: string }, today: string, first: string | null): ResolvedPeriod {
    const p = resolvePeriod(q, today, first);
    if ('problem' in p) throw new BadRequestException({ code: AnalyticsErrorCode.BAD_PERIOD, message: p.problem });
    return p;
  }

  private teacher(me: SessionUser) {
    if (!me.canTeach) throw new ForbiddenException({ code: AnalyticsErrorCode.NOT_INSTRUCTOR, message: 'Only instructors have analytics. Apply to teach first.' });
  }

  // ----------------------------------------------------------------------------------------------- FR-INS-018

  /** Instructor › Analytics: each course's completion for the learners who enrolled in the period. */
  async instructor(me: SessionUser, q: { period?: string; from?: string; to?: string }): Promise<InstructorAnalytics> {
    this.teacher(me);
    const tz = zoneOf(me.timeZone);
    const today = todayIn(tz);
    const enrolledOn = Prisma.sql`(${local(Prisma.sql`e."createdAt"`, tz)})::date`;
    const [first] = await prisma.$queryRaw<{ day: string | null }[]>`
      SELECT to_char(MIN(${enrolledOn}), 'YYYY-MM-DD') AS "day" FROM "Enrollment" e JOIN "Course" c ON c."id" = e."courseId"
      WHERE c."instructorId" = ${me.id} AND e."userId" <> ${me.id}`;
    const period = this.period(q, today, first?.day ?? null);
    const since = await this.activitySince(today);
    const within = (col: Prisma.Sql) => Prisma.sql`${col} BETWEEN ${period.from}::date AND ${period.to}::date`;

    const [courses, lectures, cohorts, active, [activeAll]] = await Promise.all([
      prisma.course.findMany({ where: { instructorId: me.id, status: { in: ['PUBLISHED', 'UNPUBLISHED'] } }, select: { id: true, slug: true, title: true, status: true } }),
      prisma.lecture.findMany({ where: { section: { course: { instructorId: me.id } } }, select: { section: { select: { courseId: true } }, quiz: { select: { id: true } } } }),
      prisma.$queryRaw<{ courseId: string; learners: number; completed: number; progress: number | null }[]>`
        SELECT e."courseId", COUNT(*)::int AS "learners", COUNT(e."completedAt")::int AS "completed", AVG(e."progressPct")::float AS "progress"
        FROM "Enrollment" e JOIN "Course" c ON c."id" = e."courseId"
        WHERE c."instructorId" = ${me.id} AND e."userId" <> ${me.id} AND ${within(enrolledOn)}
        GROUP BY 1`,
      prisma.$queryRaw<{ courseId: string; n: number }[]>`
        SELECT t."courseId", COUNT(DISTINCT t."userId")::int AS "n" FROM (${this.activity(tz, since)}) t JOIN "Course" c ON c."id" = t."courseId"
        WHERE c."instructorId" = ${me.id} AND t."userId" <> ${me.id} AND ${within(Prisma.sql`t."d"`)}
        GROUP BY 1`,
      prisma.$queryRaw<{ n: number }[]>`
        SELECT COUNT(DISTINCT t."userId")::int AS "n" FROM (${this.activity(tz, since)}) t JOIN "Course" c ON c."id" = t."courseId"
        WHERE c."instructorId" = ${me.id} AND t."userId" <> ${me.id} AND ${within(Prisma.sql`t."d"`)}`,
    ]);
    const cohort = new Map(cohorts.map((c) => [c.courseId, c]));
    const activeBy = new Map(active.map((a) => [a.courseId, a.n]));
    const rows: AnalyticsCourseRow[] = courses
      .map((c) => {
        const k = cohort.get(c.id);
        const mine = lectures.filter((l) => l.section.courseId === c.id);
        return {
          slug: c.slug,
          title: c.title,
          status: c.status,
          learners: k?.learners ?? 0,
          completed: k?.completed ?? 0,
          completionPct: sharePct(k?.completed ?? 0, k?.learners ?? 0),
          avgProgressPct: k?.progress === null || k?.progress === undefined ? null : Math.round(k.progress),
          activeLearners: activeBy.get(c.id) ?? 0,
          pages: mine.length,
          quizzes: mine.filter((l) => l.quiz).length,
        };
      })
      .sort((a, b) => b.learners - a.learners || b.activeLearners - a.activeLearners || a.title.localeCompare(b.title));
    const learners = rows.reduce((n, r) => n + r.learners, 0);
    const completed = rows.reduce((n, r) => n + r.completed, 0);
    return {
      ...period,
      timeZone: tz,
      totals: { learners, completed, completionPct: sharePct(completed, learners), activeLearners: activeAll?.n ?? 0 },
      courses: rows,
      estimatedBefore: period.from < since ? since : null,
    };
  }

  /** One course: how far the period's learners got, page by page, and how they did in each quiz. */
  async course(me: SessionUser, slug: string, q: { period?: string; from?: string; to?: string }): Promise<CourseAnalytics> {
    this.teacher(me);
    const course = await prisma.course.findFirst({ where: { slug, instructorId: me.id }, select: { id: true, slug: true, title: true, status: true, contentPath: true } });
    if (!course) throw new NotFoundException({ code: AnalyticsErrorCode.UNKNOWN_COURSE, message: 'You don’t teach that course.' });
    const tz = zoneOf(me.timeZone);
    const today = todayIn(tz);
    const enrolledOn = Prisma.sql`(${local(Prisma.sql`e."createdAt"`, tz)})::date`;
    const [first] = await prisma.$queryRaw<{ day: string | null }[]>`
      SELECT to_char(MIN(${enrolledOn}), 'YYYY-MM-DD') AS "day" FROM "Enrollment" e WHERE e."courseId" = ${course.id} AND e."userId" <> ${me.id}`;
    const period = this.period(q, today, first?.day ?? null);
    const since = await this.activitySince(today);

    // The period's learners: those who enrolled in it.
    const cohort = await prisma.$queryRaw<{ userId: string; progress: number; completed: boolean }[]>`
      SELECT e."userId", e."progressPct" AS "progress", (e."completedAt" IS NOT NULL) AS "completed" FROM "Enrollment" e
      WHERE e."courseId" = ${course.id} AND e."userId" <> ${me.id} AND ${enrolledOn} BETWEEN ${period.from}::date AND ${period.to}::date`;
    const ids = cohort.map((c) => c.userId);
    const learners = ids.length;

    const [lectures, reach, attempts, [active]] = await Promise.all([
      prisma.lecture.findMany({
        where: { section: { courseId: course.id } },
        orderBy: [{ section: { position: 'asc' } }, { position: 'asc' }],
        select: { id: true, title: true, sourceKey: true, sectionId: true, section: { select: { title: true } }, quiz: { select: { id: true, passPct: true } }, assignment: { select: { id: true } } },
      }),
      ids.length
        ? prisma.lectureProgress.groupBy({ by: ['lectureId'], where: { userId: { in: ids }, lecture: { section: { courseId: course.id } } }, _count: { _all: true, completedAt: true } })
        : Promise.resolve([]),
      ids.length
        ? prisma.quizAttempt.findMany({
            where: { userId: { in: ids }, quiz: { lecture: { section: { courseId: course.id } } } },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            select: { quizId: true, userId: true, scorePct: true, answers: true },
          })
        : Promise.resolve([]),
      prisma.$queryRaw<{ n: number }[]>`
        SELECT COUNT(DISTINCT t."userId")::int AS "n" FROM (${this.activity(tz, since)}) t
        WHERE t."courseId" = ${course.id} AND t."userId" <> ${me.id} AND t."d" BETWEEN ${period.from}::date AND ${period.to}::date`,
    ]);

    // "1.2": the module's place in the course and the page's in the module.
    const modules: string[] = [];
    const inModule = new Map<string, number>();
    const numbered = lectures.map((l) => {
      if (!modules.includes(l.sectionId)) modules.push(l.sectionId);
      const n = (inModule.get(l.sectionId) ?? 0) + 1;
      inModule.set(l.sectionId, n);
      return { l, number: `${modules.indexOf(l.sectionId) + 1}.${n}`, pageId: pageIdOf(l.sourceKey, course.slug, l.id) };
    });
    const reached = new Map(reach.map((r) => [r.lectureId, r._count]));
    const pages: PageReach[] = markDrops(
      numbered.map(({ l, number, pageId }) => {
        const r = reached.get(l.id);
        return {
          pageId,
          number,
          title: l.title,
          module: l.section.title,
          kind: (l.quiz ? 'quiz' : l.assignment ? 'assignment' : 'page') as PageReach['kind'],
          reached: r?._all ?? 0,
          completed: r?.completedAt ?? 0,
          reachedPct: sharePct(r?._all ?? 0, learners),
          completedPct: sharePct(r?.completedAt ?? 0, learners),
        };
      }),
    );

    const quizzes: QuizResult[] = numbered
      .filter(({ l }) => l.quiz)
      .map(({ l, number, pageId }) => {
        const quiz = l.quiz!;
        const mine = attempts.filter((a) => a.quizId === quiz.id);
        const byUser = new Map<string, typeof mine>();
        for (const a of mine) byUser.set(a.userId, [...(byUser.get(a.userId) ?? []), a]);
        const firsts = [...byUser.values()].map((tries) => tries[0]);
        const bests = [...byUser.values()].map((tries) => Math.max(...tries.map((t) => t.scorePct)));
        const passed = bests.filter((b) => b >= quiz.passPct).length;
        const content = this.player.quizOf(course.contentPath, pageId);
        const asked = Array.isArray(content?.questions) ? (content!.questions as { q?: unknown }[]) : [];
        // Each first try marks every question right or wrong; without the package, its marks say how many there are.
        const marked = firsts.map((a) => (a.answers as { right?: unknown } | null)?.right).filter((r): r is boolean[] => Array.isArray(r));
        const size = asked.length || Math.max(0, ...marked.map((r) => r.length));
        const questions: QuizQuestionResult[] = Array.from({ length: size }, (_, i) => {
          const marks = marked.filter((r) => r.length === size).map((r) => r[i] === true);
          return { number: i + 1, text: questionText(asked[i]?.q) || `Question ${i + 1}`, answered: marks.length, rightPct: sharePct(marks.filter(Boolean).length, marks.length) };
        });
        return {
          pageId,
          number,
          title: l.title,
          passPct: quiz.passPct,
          learners: byUser.size,
          attempts: mine.length,
          passed,
          passRatePct: sharePct(passed, byUser.size),
          avgFirstScorePct: avg(firsts.map((a) => a.scorePct)),
          avgBestScorePct: avg(bests),
          hardest: hardestQuestions(questions, ANALYTICS_LIMITS.hardestQuestions),
        };
      });

    const completed = cohort.filter((c) => c.completed).length;
    return {
      ...period,
      timeZone: tz,
      course: { slug: course.slug, title: course.title, status: course.status },
      learners,
      completed,
      completionPct: sharePct(completed, learners),
      avgProgressPct: avg(cohort.map((c) => c.progress)),
      activeLearners: active?.n ?? 0,
      pages,
      quizzes,
      estimatedBefore: period.from < since ? since : null,
    };
  }

  // ----------------------------------------------------------------------------------------------- FR-ADM-008

  /** Admin › Dashboard: the platform's users, learners, enrolments, revenue and top courses for a period. */
  async admin(me: SessionUser, q: { period?: string; from?: string; to?: string }): Promise<AdminDashboard> {
    const money = me.canVerifyInstructors;
    const tz = zoneOf(me.timeZone);
    const today = todayIn(tz);
    const day = (col: Prisma.Sql) => Prisma.sql`(${local(col, tz)})::date`;
    const [first] = await prisma.$queryRaw<{ day: string | null }[]>`SELECT to_char(MIN(${day(Prisma.sql`"createdAt"`)}), 'YYYY-MM-DD') AS "day" FROM "User"`;
    const period = this.period(q, today, first?.day ?? null);
    const since = await this.activitySince(today);
    const format = period.unit === 'day' ? 'YYYY-MM-DD' : 'YYYY-MM';
    const within = (col: Prisma.Sql) => Prisma.sql`${col} BETWEEN ${period.from}::date AND ${period.to}::date`;
    const key = (col: Prisma.Sql) => Prisma.sql`to_char(${col}, ${format})`;
    const paid = Prisma.sql`o."status" IN ('PAID', 'PARTIALLY_REFUNDED') AND o."paidAt" IS NOT NULL AND o."currency" = ${EARNINGS_CURRENCY}`;
    type Count = { key: string; n: number };
    type Money = { key: string; orders: number; total: bigint; tax: bigint };

    const [users, enrolments, reviews, activeBy, [activeAll], orders, platform, refunds, top] = await Promise.all([
      prisma.$queryRaw<Count[]>`SELECT ${key(day(Prisma.sql`u."createdAt"`))} AS "key", COUNT(*)::int AS "n" FROM "User" u
        WHERE u."deletedAt" IS NULL AND ${within(day(Prisma.sql`u."createdAt"`))} GROUP BY 1`,
      prisma.$queryRaw<Count[]>`SELECT ${key(day(Prisma.sql`e."createdAt"`))} AS "key", COUNT(*)::int AS "n" FROM "Enrollment" e
        WHERE ${within(day(Prisma.sql`e."createdAt"`))} GROUP BY 1`,
      prisma.$queryRaw<(Count & { stars: number })[]>`SELECT ${key(day(Prisma.sql`r."createdAt"`))} AS "key", COUNT(*)::int AS "n", SUM(r."rating")::int AS "stars" FROM "Review" r
        WHERE r."hiddenAt" IS NULL AND ${within(day(Prisma.sql`r."createdAt"`))} GROUP BY 1`,
      prisma.$queryRaw<Count[]>`SELECT ${key(Prisma.sql`t."d"`)} AS "key", COUNT(DISTINCT t."userId")::int AS "n" FROM (${this.activity(tz, since)}) t
        WHERE ${within(Prisma.sql`t."d"`)} GROUP BY 1`,
      prisma.$queryRaw<{ n: number }[]>`SELECT COUNT(DISTINCT t."userId")::int AS "n" FROM (${this.activity(tz, since)}) t WHERE ${within(Prisma.sql`t."d"`)}`,
      money
        ? prisma.$queryRaw<Money[]>`SELECT ${key(day(Prisma.sql`o."paidAt"`))} AS "key", COUNT(*)::int AS "orders", SUM(o."totalMinor")::bigint AS "total", SUM(o."taxMinor")::bigint AS "tax"
            FROM "Order" o WHERE ${paid} AND ${within(day(Prisma.sql`o."paidAt"`))} GROUP BY 1`
        : Promise.resolve([] as Money[]),
      money
        ? prisma.$queryRaw<Count[]>`SELECT ${key(day(Prisma.sql`t."at"`))} AS "key", SUM(t."amount")::int AS "n" FROM (
              SELECT o."paidAt" AS "at", i."platformShareMinor" AS "amount" FROM "OrderItem" i JOIN "Order" o ON o."id" = i."orderId" WHERE ${paid} AND i."sharePct" IS NOT NULL
              UNION ALL SELECT o."paidAt", p."netMinor" - p."poolMinor" FROM "SubscriptionPeriod" p JOIN "Order" o ON o."id" = p."orderId" WHERE ${paid}
              UNION ALL SELECT l."earnedAt", l."amountMinor" FROM "SubscriptionEarning" l WHERE l."instructorId" IS NULL
            ) t WHERE ${within(day(Prisma.sql`t."at"`))} GROUP BY 1`
        : Promise.resolve([] as Count[]),
      money
        ? prisma.$queryRaw<Count[]>`SELECT ${key(day(Prisma.sql`r."processedAt"`))} AS "key", SUM(r."amountMinor")::int AS "n"
            FROM "Refund" r WHERE r."status" = 'PROCESSED' AND r."processedAt" IS NOT NULL AND ${within(day(Prisma.sql`r."processedAt"`))} GROUP BY 1`
        : Promise.resolve([] as Count[]),
      prisma.$queryRaw<{ courseId: string; enrolments: number; sales: number; revenue: bigint }[]>`
        SELECT t."courseId", SUM(t."enrolments")::int AS "enrolments", SUM(t."sales")::int AS "sales", SUM(t."revenue")::bigint AS "revenue" FROM (
          SELECT e."courseId", 1 AS "enrolments", 0 AS "sales", 0 AS "revenue" FROM "Enrollment" e WHERE ${within(day(Prisma.sql`e."createdAt"`))}
          UNION ALL
          SELECT i."courseId", 0, COALESCE(i."seats", 1), i."priceMinor" FROM "OrderItem" i JOIN "Order" o ON o."id" = i."orderId" WHERE ${paid} AND ${within(day(Prisma.sql`o."paidAt"`))}
        ) t GROUP BY 1
        ORDER BY 2 DESC, 4 DESC, 1 LIMIT ${ANALYTICS_LIMITS.topCourses}`,
    ]);

    const empty = (): AdminFigures => ({
      newUsers: 0,
      activeLearners: 0,
      enrolments: 0,
      reviews: 0,
      ratingSum: 0,
      orders: money ? 0 : null,
      revenueMinor: money ? 0 : null,
      taxMinor: money ? 0 : null,
      platformMinor: money ? 0 : null,
      refundedMinor: money ? 0 : null,
    });
    const buckets = new Map(bucketKeys(period.from, period.to, period.unit).map((k) => [k, empty()]));
    const add = (rows: { key: string }[], f: (b: AdminFigures, r: never) => void) => {
      for (const r of rows) {
        const b = buckets.get(r.key);
        if (b) f(b, r as never);
      }
    };
    add(users, (b, r: Count) => (b.newUsers += r.n));
    add(enrolments, (b, r: Count) => (b.enrolments += r.n));
    add(reviews, (b, r: Count & { stars: number }) => {
      b.reviews += r.n;
      b.ratingSum += r.stars;
    });
    add(activeBy, (b, r: Count) => (b.activeLearners += r.n));
    add(orders, (b, r: Money) => {
      b.orders! += r.orders;
      b.revenueMinor! += Number(r.total);
      b.taxMinor! += Number(r.tax);
    });
    add(platform, (b, r: Count) => (b.platformMinor! += r.n));
    add(refunds, (b, r: Count) => (b.refundedMinor! += r.n));

    const series: AdminBucket[] = [...buckets].map(([k, f]) => ({ key: k, ...f }));
    const totals = empty();
    for (const b of series)
      for (const k of Object.keys(totals) as (keyof AdminFigures)[]) if (k !== 'activeLearners' && totals[k] !== null) (totals[k] as number) += b[k] ?? 0;
    // Over the period each learner counts once, not once per day.
    totals.activeLearners = activeAll?.n ?? 0;

    const info = await prisma.course.findMany({
      where: { id: { in: top.map((t) => t.courseId) } },
      select: { id: true, slug: true, title: true, status: true, ratingAvg: true, ratingCount: true, instructor: { select: { name: true } } },
    });
    const topCourses: AdminTopCourse[] = top.flatMap((t) => {
      const c = info.find((i) => i.id === t.courseId);
      if (!c) return [];
      return [{
        slug: c.slug,
        title: c.title,
        instructor: c.instructor.name,
        status: c.status,
        enrolments: t.enrolments,
        sales: money ? t.sales : null,
        revenueMinor: money ? Number(t.revenue) : null,
        ratingAvg: c.ratingAvg,
        ratingCount: c.ratingCount,
      }];
    });

    return { ...period, timeZone: tz, currency: EARNINGS_CURRENCY, money, totals, series, topCourses, estimatedBefore: period.from < since ? since : null };
  }
}
