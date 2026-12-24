import { prisma } from '@qademy/db';
import { openNow } from '../learning/access';
import { ACTIVITY_TIME_ZONE, todayIn, type ReminderCourse } from '@qademy/shared';

/** A learner's unfinished, unarchived courses that are still published, each with the last day they learned in it. */
export async function unfinishedCourses(userId: string): Promise<(ReminderCourse & { courseId: string })[]> {
  const enrolments = await prisma.enrollment.findMany({
    where: { userId, ...openNow(), completedAt: null, archivedAt: null, course: { status: 'PUBLISHED' } },
    select: { courseId: true, progressPct: true, createdAt: true, course: { select: { slug: true, title: true } } },
  });
  if (!enrolments.length) return [];
  const days = await prisma.learnerActivity.groupBy({
    by: ['courseId'],
    where: { userId, courseId: { in: enrolments.map((e) => e.courseId) } },
    _max: { day: true },
  });
  const lastIn = new Map(days.map((d) => [d.courseId, d._max.day?.toISOString().slice(0, 10) ?? '']));
  return enrolments.map((e) => {
    const enrolled = todayIn(ACTIVITY_TIME_ZONE, e.createdAt);
    const learned = lastIn.get(e.courseId) ?? '';
    return { courseId: e.courseId, slug: e.course.slug, title: e.course.title, progressPct: e.progressPct, lastDay: learned > enrolled ? learned : enrolled };
  });
}
