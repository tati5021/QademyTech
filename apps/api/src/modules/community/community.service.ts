import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import {
  checkReview,
  REPORT_REASONS,
  REVIEW_LIMITS,
  type ReportReason,
  reviewerName,
  type CourseReview,
  type CourseReviews,
  type ReviewBlocker,
  type SessionUser,
} from '@qademy/shared';
import { NotificationsService } from '../notifications/notifications.service';
import { refreshCourseRatings } from './ratings';

const reviewSelect = {
  id: true,
  rating: true,
  body: true,
  createdAt: true,
  editedAt: true,
  hiddenAt: true,
  hiddenReason: true,
  user: { select: { name: true, avatarUrl: true } },
} satisfies Prisma.ReviewSelect;
type ReviewRow = Prisma.ReviewGetPayload<{ select: typeof reviewSelect }>;

const toReview = (r: ReviewRow): CourseReview => ({
  id: r.id,
  rating: r.rating,
  body: r.body,
  createdAt: r.createdAt.toISOString(),
  editedAt: r.editedAt?.toISOString() ?? null,
  author: { name: reviewerName(r.user.name), avatarUrl: r.user.avatarUrl },
  // Only the author's own review can be hidden here: the others shown are all visible (FR-ADM-005).
  hidden: r.hiddenAt ? { reason: (REPORT_REASONS as readonly string[]).includes(r.hiddenReason ?? '') ? (r.hiddenReason as ReportReason) : 'other' } : null,
});

const stars = (n: number) => `${n} star${n === 1 ? '' : 's'}`;

/**
 * Q&A, reviews, announcements, reports.
 * Requirements: FR-COM-001..006, FR-INS-013..016 (see docs/ and the FRD).
 *
 * Built: lecture Q&A (FR-COM-001), in QaService; course reviews (FR-COM-002). Learners enrolled in a published course rate it from 1 to 5 stars, with an
 * optional written review; one each, which they can change or delete. The course's rating and count (FR-DSC-004) are
 * kept from its visible reviews, and the instructor is told of each new review (FR-NOT-002), as they choose (FR-NOT-007).
 */
@Injectable()
export class CommunityService {
  private readonly logger = new Logger(CommunityService.name);

  constructor(private readonly notifications: NotificationsService) {}

  private async course(slug: string) {
    const course = await prisma.course.findFirst({
      where: { slug, status: 'PUBLISHED' },
      select: {
        id: true,
        slug: true,
        title: true,
        instructorId: true,
        ratingAvg: true,
        ratingCount: true,
      },
    });
    if (!course)
      throw new NotFoundException({
        code: 'COURSE_NOT_FOUND',
        message: 'There is no published course at this address.',
      });
    return course;
  }

  /** Why this person can't review the course, or null if they can. */
  private async blocker(
    user: SessionUser | null,
    course: { id: string; instructorId: string },
  ): Promise<ReviewBlocker | null> {
    if (!user) return 'sign-in';
    if (course.instructorId === user.id) return 'own-course';
    const enrolled = await prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: user.id, courseId: course.id } },
      select: { id: true },
    });
    return enrolled ? null : 'enrol';
  }

  /** A course's rating, how many reviews give each number of stars, and a page of reviews, newest first. */
  async list(user: SessionUser | null, slug: string, cursor?: string): Promise<CourseReviews> {
    const course = await this.course(slug);
    const visible: Prisma.ReviewWhereInput = {
      courseId: course.id,
      hiddenAt: null,
      ...(user ? { userId: { not: user.id } } : {}),
    };
    const [groups, rows, mine, blocker] = await Promise.all([
      prisma.review.groupBy({
        by: ['rating'],
        where: { courseId: course.id, hiddenAt: null },
        _count: { _all: true },
      }),
      prisma.review.findMany({
        where: visible,
        select: reviewSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: REVIEW_LIMITS.pageSize + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      }),
      user
        ? prisma.review.findUnique({
            where: { userId_courseId: { userId: user.id, courseId: course.id } },
            select: reviewSelect,
          })
        : null,
      this.blocker(user, course),
    ]);
    const breakdown: CourseReviews['breakdown'] = [0, 0, 0, 0, 0];
    for (const g of groups)
      if (g.rating >= 1 && g.rating <= 5) breakdown[g.rating - 1] = g._count._all;
    const more = rows.length > REVIEW_LIMITS.pageSize;
    const page = rows.slice(0, REVIEW_LIMITS.pageSize);
    return {
      ratingAvg: course.ratingAvg,
      ratingCount: course.ratingCount,
      breakdown,
      reviews: page.map(toReview),
      nextCursor: more ? page.at(-1)!.id : null,
      mine: mine ? toReview(mine) : null,
      canReview: blocker === null,
      blocker,
    };
  }

  /** Write or change the person's review of a course. A new review is sent to the instructor. */
  async save(user: SessionUser, slug: string, body: unknown): Promise<CourseReviews> {
    const course = await this.course(slug);
    const blocker = await this.blocker(user, course);
    if (blocker === 'own-course')
      throw new ForbiddenException({
        code: 'OWN_COURSE',
        message: 'You can’t review your own course.',
      });
    if (blocker === 'enrol')
      throw new ForbiddenException({
        code: 'NOT_ENROLLED',
        message: 'Enrol in the course to review it.',
      });
    const checked = checkReview(body);
    if (!checked.ok)
      throw new BadRequestException({ code: 'BAD_REVIEW', message: checked.message });

    const key = { userId_courseId: { userId: user.id, courseId: course.id } };
    const before = await prisma.review.findUnique({
      where: key,
      select: { rating: true, body: true },
    });
    const changed = !before || before.rating !== checked.rating || before.body !== checked.body;
    if (changed) {
      await prisma.review.upsert({
        where: key,
        create: {
          userId: user.id,
          courseId: course.id,
          rating: checked.rating,
          body: checked.body,
        },
        update: { rating: checked.rating, body: checked.body, editedAt: new Date() },
      });
      await refreshCourseRatings([course.id]);
    }
    if (!before) {
      this.logger.log(`${user.id} reviewed ${course.slug} (${stars(checked.rating)})`);
      await this.notifications.notify('course-reviews', 'review.new', [
        {
          userId: course.instructorId,
          title: `“${course.title}” has a new ${checked.rating}-star review`,
          body: `${'★'.repeat(checked.rating)}${'☆'.repeat(5 - checked.rating)} from ${reviewerName(user.name)}${checked.body ? `:\n\n${checked.body.slice(0, 500)}${checked.body.length > 500 ? '…' : ''}` : ', with no written review.'}`,
          link: `/courses/${course.slug}#reviews`,
        },
      ]);
    }
    return this.list(user, slug);
  }

  /** Delete the person's review of a course; the course's rating no longer counts it. */
  async remove(user: SessionUser, slug: string): Promise<CourseReviews> {
    const course = await this.course(slug);
    const { count } = await prisma.review.deleteMany({
      where: { userId: user.id, courseId: course.id },
    });
    if (!count)
      throw new NotFoundException({
        code: 'NO_REVIEW',
        message: 'You haven’t reviewed this course.',
      });
    await refreshCourseRatings([course.id]);
    return this.list(user, slug);
  }
}
