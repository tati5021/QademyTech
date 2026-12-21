import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import {
  checkReply,
  checkReview,
  REPORT_REASONS,
  REVIEW_LIMITS,
  ReviewReplyErrorCode,
  type ReportReason,
  reviewerName,
  type CourseReview,
  type CourseReviews,
  type InstructorReviews,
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
  instructorReply: true,
  repliedAt: true,
  replyEditedAt: true,
  replyHiddenAt: true,
  replyHiddenReason: true,
  replyAuthor: { select: { name: true, deletedAt: true } },
} satisfies Prisma.ReviewSelect;
type ReviewRow = Prisma.ReviewGetPayload<{ select: typeof reviewSelect }>;

const asReason = (r: string | null): ReportReason => ((REPORT_REASONS as readonly string[]).includes(r ?? '') ? (r as ReportReason) : 'other');

/**
 * A review as people see it. `teacher` is true for the course's own instructor, who also sees their reply while a
 * moderator has hidden it, with why; everyone else sees no reply then.
 */
const toReview = (r: ReviewRow, teacher = false): CourseReview => ({
  id: r.id,
  rating: r.rating,
  body: r.body,
  createdAt: r.createdAt.toISOString(),
  editedAt: r.editedAt?.toISOString() ?? null,
  author: { name: reviewerName(r.user.name), avatarUrl: r.user.avatarUrl },
  // Only the author's own review can be hidden here: the others shown are all visible (FR-ADM-005).
  hidden: r.hiddenAt ? { reason: asReason(r.hiddenReason) } : null,
  reply:
    r.instructorReply && r.repliedAt && (!r.replyHiddenAt || teacher)
      ? {
          body: r.instructorReply,
          author: r.replyAuthor && !r.replyAuthor.deletedAt ? { name: r.replyAuthor.name } : null,
          createdAt: r.repliedAt.toISOString(),
          editedAt: r.replyEditedAt?.toISOString() ?? null,
          ...(teacher ? { hidden: r.replyHiddenAt ? { reason: asReason(r.replyHiddenReason) } : null } : {}),
        }
      : null,
});

const stars = (n: number) => `${n} star${n === 1 ? '' : 's'}`;

/**
 * Q&A, reviews, announcements, reports.
 * Requirements: FR-COM-001..006, FR-INS-013..016 (see docs/ and the FRD). Instructors reply publicly to their courses'
 * reviews (FR-INS-014): one reply per review, which they can change or delete; the reviewer is told of a new one.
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
    const teacher = !!user && course.instructorId === user.id;
    return {
      ratingAvg: course.ratingAvg,
      ratingCount: course.ratingCount,
      breakdown,
      reviews: page.map((r) => toReview(r, teacher)),
      nextCursor: more ? page.at(-1)!.id : null,
      mine: mine ? toReview(mine) : null,
      canReview: blocker === null,
      blocker,
      canReply: teacher,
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

  // ------------------------------------------------------------------------------------------------ replies (FR-INS-014)

  /** A visible review of one of the instructor's own published courses. */
  private async replyable(user: SessionUser, slug: string, id: string) {
    const course = await this.course(slug);
    if (course.instructorId !== user.id)
      throw new ForbiddenException({ code: ReviewReplyErrorCode.NOT_YOURS, message: 'Only the course’s instructor can reply to its reviews.' });
    const review = await prisma.review.findFirst({
      where: { id, courseId: course.id, hiddenAt: null },
      select: { id: true, userId: true, rating: true, instructorReply: true, replyHiddenAt: true },
    });
    if (!review) throw new NotFoundException({ code: 'NO_REVIEW', message: 'There is no such review of this course.' });
    return { course, review };
  }

  /**
   * PUT /catalog/courses/:slug/reviews/:id/reply { body }: reply to a review, or change the reply (marked edited). The
   * reviewer is told of a new reply, as they choose (topic review-replies); not of a change. A reply a moderator hid
   * can only be deleted.
   */
  async reply(user: SessionUser, slug: string, id: string, body: unknown): Promise<CourseReviews> {
    const { course, review } = await this.replyable(user, slug, id);
    const checked = checkReply(body);
    if (!checked.ok) throw new BadRequestException({ code: ReviewReplyErrorCode.INVALID, message: checked.message });
    if (review.replyHiddenAt)
      throw new ConflictException({ code: ReviewReplyErrorCode.HIDDEN, message: 'A moderator hid your reply, so it can’t be changed. You can delete it and write a new one.' });
    const now = new Date();
    if (!review.instructorReply) {
      // A new reply: reports of an earlier, deleted reply no longer apply to it.
      await prisma.$transaction([
        prisma.report.deleteMany({ where: { targetType: 'reply', targetId: review.id, status: { not: 'OPEN' } } }),
        prisma.review.update({ where: { id: review.id }, data: { instructorReply: checked.body, replyAuthorId: user.id, repliedAt: now, replyEditedAt: null } }),
      ]);
      this.logger.log(`${user.id} replied to review ${review.id} of ${course.slug}`);
      await this.notifications.notify('review-replies', 'review.reply', [
        {
          userId: review.userId,
          title: `${user.name} replied to your review of “${course.title}”`,
          body: checked.body.length > 500 ? `${checked.body.slice(0, 500)}…` : checked.body,
          link: `/courses/${course.slug}#review-${review.id}`,
        },
      ]);
    } else if (review.instructorReply !== checked.body) {
      await prisma.review.update({ where: { id: review.id }, data: { instructorReply: checked.body, replyAuthorId: user.id, replyEditedAt: now } });
    }
    return this.list(user, slug);
  }

  /** DELETE /catalog/courses/:slug/reviews/:id/reply: take the reply away; reports of it are closed. */
  async removeReply(user: SessionUser, slug: string, id: string): Promise<CourseReviews> {
    const { review } = await this.replyable(user, slug, id);
    if (!review.instructorReply) throw new NotFoundException({ code: ReviewReplyErrorCode.NO_REPLY, message: 'This review has no reply.' });
    await prisma.$transaction([
      prisma.review.update({
        where: { id: review.id },
        data: { instructorReply: null, replyAuthorId: null, repliedAt: null, replyEditedAt: null, replyHiddenAt: null, replyHiddenReason: null },
      }),
      prisma.report.deleteMany({ where: { targetType: 'reply', targetId: review.id } }),
    ]);
    return this.list(user, slug);
  }

  /**
   * GET /api/studio/reviews?course=&cursor=: the visible reviews of the instructor's published courses (or one of them),
   * those without a reply first, then newest, 20 at a time; with each course's counts.
   */
  async forInstructor(user: SessionUser, slug?: string, cursor?: string): Promise<InstructorReviews> {
    const courses = await prisma.course.findMany({ where: { instructorId: user.id, status: 'PUBLISHED' }, select: { id: true, slug: true, title: true }, orderBy: { title: 'asc' } });
    const chosen = slug ? courses.filter((c) => c.slug === slug) : courses;
    const ids = chosen.map((c) => c.id);
    const size = 20;
    const [counts, open, rows] = await Promise.all([
      prisma.review.groupBy({ by: ['courseId'], where: { courseId: { in: courses.map((c) => c.id) }, hiddenAt: null }, _count: { _all: true } }),
      prisma.review.groupBy({ by: ['courseId'], where: { courseId: { in: courses.map((c) => c.id) }, hiddenAt: null, instructorReply: null }, _count: { _all: true } }),
      prisma.review.findMany({
        where: { courseId: { in: ids }, hiddenAt: null },
        select: { ...reviewSelect, course: { select: { slug: true, title: true } } },
        orderBy: [{ repliedAt: { sort: 'asc', nulls: 'first' } }, { createdAt: 'desc' }, { id: 'desc' }],
        take: size + 1,
        ...(cursor && /^[A-Za-z0-9_-]{1,64}$/.test(cursor) ? { cursor: { id: cursor }, skip: 1 } : {}),
      }),
    ]);
    const count = (list: typeof counts, id: string) => list.find((g) => g.courseId === id)?._count._all ?? 0;
    const page = rows.slice(0, size);
    return {
      reviews: page.map((r) => ({ ...toReview(r, true), course: r.course })),
      nextCursor: rows.length > size ? page.at(-1)!.id : null,
      unreplied: chosen.reduce((n, c) => n + count(open, c.id), 0),
      courses: courses.map((c) => ({ slug: c.slug, title: c.title, reviews: count(counts, c.id), unreplied: count(open, c.id) })),
    };
  }
}
