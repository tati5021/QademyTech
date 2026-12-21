import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import {
  ANNOUNCEMENT_LIMITS,
  AnnouncementErrorCode,
  checkAnnouncement,
  nextAnnouncementAt,
  type AnnouncementCourse,
  type CourseAnnouncement,
  type CourseAnnouncements,
  type InstructorAnnouncements,
  type SessionUser,
} from '@qademy/shared';
import { NotificationsService } from '../notifications/notifications.service';

const WINDOW_MS = ANNOUNCEMENT_LIMITS.windowDays * 86_400_000;

const select = { id: true, title: true, body: true, createdAt: true, recipients: true, author: { select: { name: true, deletedAt: true } } } satisfies Prisma.AnnouncementSelect;
type Row = Prisma.AnnouncementGetPayload<{ select: typeof select }>;
const toAnnouncement = (r: Row): CourseAnnouncement => ({
  id: r.id,
  title: r.title,
  body: r.body,
  createdAt: r.createdAt.toISOString(),
  author: r.author && !r.author.deletedAt ? { name: r.author.name } : null,
});

const courseNotFound = () => new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no such course of yours.' });

/**
 * Course announcements (FR-INS-015, FR-COM-003). Instructors post them to their published (or unpublished) courses;
 * every enrolled learner is sent each one on Qademy and by email, as they choose (topic "course-announcements", with a
 * one-click unsubscribe), and reads it on the course page. At most 3 per course in any 7 days, deleted ones counted,
 * under a lock so two at once can't both pass. Never edited; deleting takes it off the course.
 */
@Injectable()
export class AnnouncementsService {
  private readonly logger = new Logger(AnnouncementsService.name);

  constructor(private readonly notifications: NotificationsService) {}

  // ------------------------------------------------------------------------------------------------ instructors

  /** One of the instructor's own courses that learners can be enrolled in. */
  private async ownCourse(user: SessionUser, slug: string) {
    const course = await prisma.course.findFirst({
      where: { slug, instructorId: user.id, status: { in: ['PUBLISHED', 'UNPUBLISHED'] } },
      select: { id: true, slug: true, title: true },
    });
    if (!course) throw courseNotFound();
    return course;
  }

  private async summary(course: { id: string; slug: string; title: string }): Promise<AnnouncementCourse> {
    const [learners, sent, last] = await Promise.all([
      prisma.enrollment.count({ where: { courseId: course.id } }),
      prisma.announcement.count({ where: { courseId: course.id, deletedAt: null } }),
      prisma.announcement.findFirst({ where: { courseId: course.id, deletedAt: null }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } }),
    ]);
    return { slug: course.slug, title: course.title, learners, sent, lastSentAt: last?.createdAt.toISOString() ?? null };
  }

  /** GET /api/studio/announcements: the instructor's courses that can have announcements. */
  async courses(user: SessionUser): Promise<AnnouncementCourse[]> {
    const courses = await prisma.course.findMany({
      where: { instructorId: user.id, status: { in: ['PUBLISHED', 'UNPUBLISHED'] } },
      select: { id: true, slug: true, title: true },
      orderBy: { title: 'asc' },
    });
    return Promise.all(courses.map((c) => this.summary(c)));
  }

  /** GET /api/studio/announcements/:slug */
  async forCourse(user: SessionUser, slug: string): Promise<InstructorAnnouncements> {
    const course = await this.ownCourse(user, slug);
    const since = new Date(Date.now() - WINDOW_MS);
    const [summary, rows, recent] = await Promise.all([
      this.summary(course),
      prisma.announcement.findMany({ where: { courseId: course.id, deletedAt: null }, select, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 100 }),
      prisma.announcement.findMany({ where: { courseId: course.id, createdAt: { gt: since } }, select: { createdAt: true } }),
    ]);
    const next = nextAnnouncementAt(recent.map((r) => r.createdAt));
    return {
      course: summary,
      announcements: rows.map((r) => ({ ...toAnnouncement(r), recipients: r.recipients })),
      nextAllowedAt: next?.toISOString() ?? null,
      sentThisWeek: recent.length,
    };
  }

  /** POST /api/studio/announcements/:slug { title, body }: send it to every learner enrolled now. */
  async send(user: SessionUser, slug: string, body: unknown): Promise<InstructorAnnouncements> {
    const course = await this.ownCourse(user, slug);
    const checked = checkAnnouncement(body);
    if (!checked.ok) throw new BadRequestException({ code: AnnouncementErrorCode.INVALID, message: Object.values(checked.problems)[0], fields: checked.problems });
    const { title, body: text } = checked.value;

    const learnerIds = (await prisma.enrollment.findMany({ where: { courseId: course.id, userId: { not: user.id } }, select: { userId: true } })).map((e) => e.userId);
    const made = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`announcements:${course.id}`}))`;
      const recent = await tx.announcement.findMany({ where: { courseId: course.id, createdAt: { gt: new Date(Date.now() - WINDOW_MS) } }, select: { createdAt: true } });
      const next = nextAnnouncementAt(recent.map((r) => r.createdAt));
      if (next) {
        const when = next.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: user.timeZone || 'Asia/Kolkata' });
        throw new ForbiddenException({
          code: AnnouncementErrorCode.TOO_MANY,
          message: `A course can have ${ANNOUNCEMENT_LIMITS.perWindow} announcements in any ${ANNOUNCEMENT_LIMITS.windowDays} days. You can send the next one from ${when}.`,
          nextAllowedAt: next.toISOString(),
        });
      }
      return tx.announcement.create({ data: { courseId: course.id, authorId: user.id, title, body: text, recipients: learnerIds.length }, select: { id: true } });
    });
    this.logger.log(`${user.id} announced to ${course.slug} (${learnerIds.length} learners): ${made.id}`);
    await this.notifications.notify(
      'course-announcements',
      'course.announcement',
      learnerIds.map((userId) => ({ userId, title: `${course.title}: ${title}`, body: text, link: `/courses/${course.slug}#announcements` })),
    );
    return this.forCourse(user, slug);
  }

  /** DELETE /api/studio/announcements/:slug/:id: take it off the course. It still counts towards the limit. */
  async remove(user: SessionUser, slug: string, id: string): Promise<InstructorAnnouncements> {
    const course = await this.ownCourse(user, slug);
    const { count } = await prisma.announcement.updateMany({ where: { id, courseId: course.id, deletedAt: null }, data: { deletedAt: new Date() } });
    if (!count) throw new NotFoundException({ code: AnnouncementErrorCode.NOT_FOUND, message: 'There is no such announcement on this course.' });
    return this.forCourse(user, slug);
  }

  // ------------------------------------------------------------------------------------------------ learners

  /** GET /api/learning/courses/:slug/announcements: learners enrolled in the course, its instructor and course reviewers. */
  async list(user: SessionUser | null, slug: string, cursor?: string): Promise<CourseAnnouncements> {
    if (!user) throw new UnauthorizedException({ code: 'NOT_SIGNED_IN', message: 'Log in to see the announcements of this course.' });
    const course = await prisma.course.findFirst({ where: { slug, status: { in: ['PUBLISHED', 'UNPUBLISHED'] } }, select: { id: true, instructorId: true, status: true } });
    if (!course) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no course at this address.' });
    const enrolled =
      course.instructorId === user.id ||
      (user.canReview && course.status === 'PUBLISHED') ||
      !!(await prisma.enrollment.findUnique({ where: { userId_courseId: { userId: user.id, courseId: course.id } }, select: { id: true } }));
    if (!enrolled) throw new ForbiddenException({ code: 'NOT_ENROLLED', message: 'Enrol in this course to see its announcements.' });
    const size = ANNOUNCEMENT_LIMITS.pageSize;
    const rows = await prisma.announcement.findMany({
      where: { courseId: course.id, deletedAt: null },
      select,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: size + 1,
      ...(cursor && /^[A-Za-z0-9_-]{1,64}$/.test(cursor) ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const page = rows.slice(0, size);
    return { announcements: page.map(toAnnouncement), nextCursor: rows.length > size ? page.at(-1)!.id : null };
  }
}
