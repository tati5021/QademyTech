import { prisma } from '@qademy/db';

/**
 * Set each course's rating and number of ratings (FR-DSC-004) from its visible reviews (FR-COM-002). Called whenever
 * reviews are added, changed, deleted or hidden, and when an account and its reviews are deleted.
 */
export async function refreshCourseRatings(courseIds: string[]): Promise<void> {
  for (const courseId of new Set(courseIds)) {
    const agg = await prisma.review.aggregate({
      where: { courseId, hiddenAt: null },
      _avg: { rating: true },
      _count: { _all: true },
    });
    await prisma.course.update({
      where: { id: courseId },
      data: {
        ratingAvg: Math.round((agg._avg.rating ?? 0) * 100) / 100,
        ratingCount: agg._count._all,
      },
    });
  }
}
