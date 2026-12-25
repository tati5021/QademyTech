import { Injectable, Logger } from '@nestjs/common';
import { Prisma, prisma } from '@qademy/db';
import {
  ACTIVITY_TIME_ZONE,
  BADGES,
  badgesReached,
  badgeText,
  PAGES_WITH_POINTS_A_DAY,
  POINT_RULES,
  pointsFor,
  rankLeaderboard,
  reviewerName,
  streakOf,
  todayIn,
  weekStartOf,
  type AchievementsView,
  type BadgeCounts,
  type LeaderboardView,
  type PointSource,
  type SessionUser,
  type Streak,
} from '@qademy/shared';
import { NotificationsService } from '../notifications/notifications.service';

/** The India-time day of a timestamp column (kept in UTC). */
const dayOf = (column: string) => Prisma.raw(`(${column} AT TIME ZONE 'UTC' AT TIME ZONE '${ACTIVITY_TIME_ZONE}')::date`);

/**
 * Streaks, badges, points and the weekly leaderboard (FR-COM-005). Points and streaks are counted from the learning
 * records each time; a badge is kept once earned. award() runs whenever something that can earn one happens, and when
 * the achievements are read, which gives badges for learning from before there were any.
 */
@Injectable()
export class AchievementsService {
  private readonly logger = new Logger(AchievementsService.name);

  constructor(private readonly notifications: NotificationsService) {}

  /**
   * What earns points, counted per person and kind. `who` chooses the people (a condition on the user id column it is
   * given); `since` is the first day that counts. An instructor's own answers in their course don't count.
   */
  private async counts(who: (column: Prisma.Sql) => Prisma.Sql, since = '0001-01-01') {
    const from = Prisma.sql`${since}::date`;
    return prisma.$queryRaw<{ userId: string; source: PointSource; count: number }[]>`
      SELECT "userId", 'days' AS source, count(DISTINCT "day")::int AS count
        FROM "LearnerActivity" WHERE ${who(Prisma.sql`"userId"`)} AND "day" >= ${from} GROUP BY "userId"
      UNION ALL
      SELECT "userId", 'pages', sum(least(n, ${PAGES_WITH_POINTS_A_DAY}::int))::int FROM (
        SELECT p."userId", ${dayOf('p."completedAt"')} AS d, count(*) AS n
          FROM "LectureProgress" p
          LEFT JOIN "Quiz" q ON q."lectureId" = p."lectureId"
          LEFT JOIN "Assignment" a ON a."lectureId" = p."lectureId"
         WHERE ${who(Prisma.sql`p."userId"`)} AND p."completedAt" IS NOT NULL AND q."id" IS NULL AND a."id" IS NULL
         GROUP BY 1, 2) daily
       WHERE d >= ${from} GROUP BY "userId"
      UNION ALL
      SELECT p."userId", 'tests', count(*)::int
        FROM "LectureProgress" p
        LEFT JOIN "Quiz" q ON q."lectureId" = p."lectureId"
        LEFT JOIN "Assignment" a ON a."lectureId" = p."lectureId"
       WHERE ${who(Prisma.sql`p."userId"`)} AND p."completedAt" IS NOT NULL AND (q."id" IS NOT NULL OR a."id" IS NOT NULL)
         AND ${dayOf('p."completedAt"')} >= ${from}
       GROUP BY p."userId"
      UNION ALL
      SELECT "userId", 'courses', count(*)::int
        FROM "Enrollment" WHERE ${who(Prisma.sql`"userId"`)} AND "completedAt" IS NOT NULL AND ${dayOf('"completedAt"')} >= ${from}
       GROUP BY "userId"
      UNION ALL
      SELECT w."userId", 'answers', count(*)::int
        FROM "Answer" w
        JOIN "Question" k ON k."id" = w."questionId"
        JOIN "Lecture" l ON l."id" = k."lectureId"
        JOIN "Section" s ON s."id" = l."sectionId"
        JOIN "Course" c ON c."id" = s."courseId"
       WHERE ${who(Prisma.sql`w."userId"`)} AND w."isAccepted" AND w."hiddenAt" IS NULL AND c."instructorId" <> w."userId"
         AND ${dayOf('w."createdAt"')} >= ${from}
       GROUP BY w."userId"`;
  }

  private async mine(userId: string, since?: string) {
    const rows = await this.counts((column) => Prisma.sql`${column} = ${userId}`, since);
    return POINT_RULES.map(({ key }) => {
      const count = rows.find((r) => r.source === key)?.count ?? 0;
      return { key, count, points: pointsFor(key, count) };
    });
  }

  private async streak(userId: string): Promise<Streak> {
    const days = await prisma.learnerActivity.findMany({ where: { userId }, distinct: ['day'], select: { day: true } });
    return streakOf(days.map((d) => d.day.toISOString().slice(0, 10)), todayIn(ACTIVITY_TIME_ZONE));
  }

  private async progress(userId: string) {
    const [sources, streak, pages, perfect] = await Promise.all([
      this.mine(userId),
      this.streak(userId),
      // Every page, not only the ones a day that earn points.
      prisma.lectureProgress.count({ where: { userId, completedAt: { not: null } } }),
      prisma.quizAttempt.count({ where: { userId, scorePct: { gte: 100 } } }),
    ]);
    const of = (key: PointSource) => sources.find((s) => s.key === key)!.count;
    const counts: BadgeCounts = { pages, longestStreak: streak.longest, tests: of('tests'), perfect, courses: of('courses'), answers: of('answers') };
    return { sources, streak, counts };
  }

  /**
   * What badges are given for, as in progress(), without the points: asked each time a learner completes a page, so in
   * one light question (NFR-009).
   */
  private async badgeCounts(userId: string): Promise<BadgeCounts> {
    const [{ days, ...counts }] = await prisma.$queryRaw<(Omit<BadgeCounts, 'longestStreak'> & { days: string[] })[]>`
      SELECT done."pages", done."tests",
        (SELECT count(*)::int FROM "QuizAttempt" WHERE "userId" = ${userId} AND "scorePct" >= 100) AS "perfect",
        (SELECT count(*)::int FROM "Enrollment" WHERE "userId" = ${userId} AND "completedAt" IS NOT NULL) AS "courses",
        (SELECT count(*)::int FROM "Answer" w
           JOIN "Question" k ON k."id" = w."questionId"
           JOIN "Lecture" l ON l."id" = k."lectureId"
           JOIN "Section" s ON s."id" = l."sectionId"
           JOIN "Course" c ON c."id" = s."courseId"
          WHERE w."userId" = ${userId} AND w."isAccepted" AND w."hiddenAt" IS NULL AND c."instructorId" <> w."userId") AS "answers",
        (SELECT coalesce(array_agg(DISTINCT "day"::text), '{}') FROM "LearnerActivity" WHERE "userId" = ${userId}) AS "days"
      FROM (SELECT count(*)::int AS "pages", count(coalesce(q."id", a."id"))::int AS "tests"
              FROM "LectureProgress" p
              LEFT JOIN "Quiz" q ON q."lectureId" = p."lectureId"
              LEFT JOIN "Assignment" a ON a."lectureId" = p."lectureId"
             WHERE p."userId" = ${userId} AND p."completedAt" IS NOT NULL) done`;
    return { ...counts, longestStreak: streakOf(days, todayIn(ACTIVITY_TIME_ZONE)).longest };
  }

  /** Give the badges reached and not yet held, and tell the person. Two requests at once can't give one twice. */
  private async give(userId: string, counts: BadgeCounts): Promise<void> {
    const reached = badgesReached(counts);
    if (!reached.length) return;
    const held = new Set((await prisma.learnerBadge.findMany({ where: { userId }, select: { key: true } })).map((b) => b.key));
    const missing = reached.filter((b) => !held.has(b.key));
    if (!missing.length) return;
    const given = await prisma.learnerBadge.createManyAndReturn({ data: missing.map((b) => ({ userId, key: b.key })), skipDuplicates: true, select: { key: true } });
    const earned = missing.filter((b) => given.some((g) => g.key === b.key));
    if (earned.length) await this.notifications.notify('achievements', 'badge.earned', [{ userId, ...badgeText(earned), link: '/achievements' }]);
  }

  /** Check for new badges after learning. Never fails the request it is part of. */
  async award(userId: string): Promise<void> {
    try {
      await this.give(userId, await this.badgeCounts(userId));
    } catch (err) {
      this.logger.warn(`Couldn't check badges: ${(err as Error).message}`);
    }
  }

  async view(user: SessionUser): Promise<AchievementsView> {
    const { sources, streak, counts } = await this.progress(user.id);
    await this.give(user.id, counts);
    const [week, held, person] = await Promise.all([
      this.mine(user.id, weekStartOf(todayIn(ACTIVITY_TIME_ZONE))),
      prisma.learnerBadge.findMany({ where: { userId: user.id }, select: { key: true, earnedAt: true } }),
      prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { leaderboardJoinedAt: true } }),
    ]);
    const total = (list: { points: number }[]) => list.reduce((n, s) => n + s.points, 0);
    const earnedAt = new Map(held.map((b) => [b.key, b.earnedAt.toISOString()]));
    return {
      points: total(sources),
      weekPoints: total(week),
      sources,
      streak,
      badges: BADGES.map((b) => ({ key: b.key, have: earnedAt.has(b.key) ? b.target : Math.min(b.target, counts[b.metric]), earnedAt: earnedAt.get(b.key) ?? null })),
      onLeaderboard: !!person.leaderboardJoinedAt,
    };
  }

  /** This week's leaderboard, for those on it; anyone else learns only that they haven't joined. */
  async leaderboard(user: SessionUser): Promise<LeaderboardView> {
    const weekStart = weekStartOf(todayIn(ACTIVITY_TIME_ZONE));
    const people = await prisma.user.findMany({
      where: { leaderboardJoinedAt: { not: null }, deletedAt: null, suspendedAt: null },
      select: { id: true, name: true },
    });
    if (!people.some((p) => p.id === user.id)) return { joined: false, weekStart, rows: [], you: null };
    const onIt = Prisma.sql`(SELECT "id" FROM "User" WHERE "leaderboardJoinedAt" IS NOT NULL AND "deletedAt" IS NULL AND "suspendedAt" IS NULL)`;
    const points = new Map<string, number>();
    for (const r of await this.counts((column) => Prisma.sql`${column} IN ${onIt}`, weekStart)) points.set(r.userId, (points.get(r.userId) ?? 0) + pointsFor(r.source, r.count));
    return { joined: true, weekStart, ...rankLeaderboard(people.map((p) => ({ id: p.id, name: reviewerName(p.name), points: points.get(p.id) ?? 0 })), user.id) };
  }

  async setJoined(user: SessionUser, joined: boolean): Promise<LeaderboardView> {
    await prisma.user.updateMany({ where: { id: user.id, leaderboardJoinedAt: joined ? null : { not: null } }, data: { leaderboardJoinedAt: joined ? new Date() : null } });
    return this.leaderboard(user);
  }
}
