import { Injectable } from '@nestjs/common';
import { prisma } from '@qademy/db';
import { pickRecommendations, RECOMMENDATION_LIMITS, type Recommendations, type SessionUser } from '@qademy/shared';
import { atRegionalPrice, regionalPrices } from '../commerce/regional-prices';
import { activeSales } from '../commerce/sales';
import { bestsellerIds, summarySelect, toSummary } from './catalog.service';

/**
 * Courses suggested to the signed-in person (FR-DSC-008), from their interests and learning. The rules are in
 * @qademy/shared recommendations.ts; this reads what they need. Left out: courses they have (archived ones too), teach,
 * or keep in their wishlist or cart, and those not in their course languages (FR-ACC-007).
 */
@Injectable()
export class RecommendationsService {
  async forUser(user: SessionUser): Promise<Recommendations> {
    const [me, enrolled, days, wished, inCart] = await Promise.all([
      prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { interests: true } }),
      prisma.enrollment.findMany({
        where: { userId: user.id },
        select: {
          courseId: true,
          progressPct: true,
          completedAt: true,
          createdAt: true,
          course: { select: { slug: true, title: true, level: true, categoryId: true, category: { select: { parentId: true } } } },
        },
      }),
      prisma.learnerActivity.groupBy({ by: ['courseId'], where: { userId: user.id }, _max: { day: true } }),
      prisma.wishlistItem.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, select: { courseId: true, course: { select: { title: true, categoryId: true } } } }),
      prisma.cartItem.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, select: { courseId: true, course: { select: { title: true, categoryId: true } } } }),
    ]);
    const hasInterests = me.interests.length > 0;
    const saved = [...inCart, ...wished];
    if (!hasInterests && enrolled.length === 0 && saved.length === 0) return { courses: [], hasInterests };

    const lastDay = new Map(days.map((d) => [d.courseId, d._max.day?.getTime() ?? 0]));
    const learned = enrolled
      .map((e) => ({
        id: e.courseId,
        slug: e.course.slug,
        title: e.course.title,
        level: e.course.level,
        subcategoryId: e.course.categoryId,
        categoryId: e.course.category?.parentId ?? e.course.categoryId,
        progressPct: e.progressPct,
        completed: !!e.completedAt,
        lastAt: new Date(Math.max(e.createdAt.getTime(), lastDay.get(e.courseId) ?? 0)),
      }))
      .sort((a, b) => b.lastAt.getTime() - a.lastAt.getTime());

    const [rows, parents, together] = await Promise.all([
      prisma.course.findMany({
        where: {
          status: 'PUBLISHED',
          instructorId: { not: user.id },
          id: { notIn: [...enrolled.map((e) => e.courseId), ...saved.map((x) => x.courseId)] },
          ...(user.courseLanguages.length ? { language: { in: user.courseLanguages } } : {}),
        },
        select: summarySelect,
      }),
      prisma.category.findMany({ where: { parentId: null }, select: { id: true, name: true } }),
      this.together(user.id, learned.slice(0, RECOMMENDATION_LIMITS.recentCourses).map((l) => l.id)),
    ]);
    const topName = new Map(parents.map((p) => [p.id, p.name]));
    const picks = pickRecommendations({
      candidates: rows.map((r) => {
        const topId = r.category?.parentId ?? r.category?.id;
        return {
          id: r.id,
          slug: r.slug,
          title: r.title,
          subtitle: r.subtitle,
          level: r.level,
          subcategory: r.category && { id: r.category.id, name: r.category.name },
          category: topId && topName.has(topId) ? { id: topId, name: topName.get(topId)! } : null,
          prerequisites: (r.stats as { prerequisites?: string[] } | null)?.prerequisites ?? [],
          enrollmentCount: r.enrollmentCount,
          ratingAvg: r.ratingAvg,
          ratingCount: r.ratingCount,
        };
      }),
      interests: me.interests,
      learned,
      saved: saved.map((x) => ({ title: x.course.title, subcategoryId: x.course.categoryId })),
      together,
    });
    if (picks.length === 0) return { courses: [], hasInterests };

    const [sales, best, regional] = await Promise.all([activeSales(), bestsellerIds(), regionalPrices(user.priceCountry)]);
    const bestSet = new Set(best);
    const byId = new Map(rows.map((r) => [r.id, r]));
    return { courses: picks.map((p) => ({ ...toSummary(atRegionalPrice(byId.get(p.id)!, regional), sales, bestSet), reason: p.reason })), hasInterests };
  }

  /** How many of each course's newest other learners also take each other course, when there are enough of them. */
  private async together(userId: string, courseIds: string[]): Promise<{ from: string; to: string; both: number; of: number }[]> {
    if (courseIds.length === 0) return [];
    return prisma.$queryRaw<{ from: string; to: string; both: number; of: number }[]>`
      WITH a AS MATERIALIZED (
        SELECT c."id" AS "courseId", e."userId"
        FROM unnest(${courseIds}::text[]) AS c("id")
        CROSS JOIN LATERAL (
          SELECT "userId" FROM "Enrollment" WHERE "courseId" = c."id" AND "userId" <> ${userId}
          ORDER BY "createdAt" DESC LIMIT ${RECOMMENDATION_LIMITS.sample}::int
        ) e
      )
      SELECT a."courseId" AS "from", b."courseId" AS "to", COUNT(*)::int AS "both",
        (SELECT COUNT(*)::int FROM a x WHERE x."courseId" = a."courseId") AS "of"
      FROM a
      JOIN "Enrollment" b ON b."userId" = a."userId" AND b."courseId" <> a."courseId"
      GROUP BY 1, 2
      HAVING COUNT(*) >= ${RECOMMENDATION_LIMITS.minTogether}`;
  }
}
