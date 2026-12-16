import { ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { prisma } from '@qademy/db';
import type { CourseLearningState, MyCourse, ProgressReply, SessionUser } from '@qademy/shared';
import { CertificatesService } from '../certificates/certificates.service';

const courseNotFound = () => new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no published course at this address.' });

/** A lecture's page id inside its course: its source key without the "<course slug>/" prefix. */
const pageIdOf = (sourceKey: string | null, slug: string) => (sourceKey?.startsWith(`${slug}/`) ? sourceKey.slice(slug.length + 1) : null);

/**
 * Enrolment, course progress and My learning.
 * Requirements: FR-DSC-005 (previews), FR-LRN-004 (completion ticks), FR-LRN-006 (articles), FR-LRN-007 (quiz scores),
 * FR-LRN-002 (the place in each video), FR-DSH-001 (enrolled courses with progress), FR-DSH-002 (Continue opens the last page).
 *
 * A page counts as complete when the learner opens it; a quiz page when they score at least its pass mark.
 * The course is complete when every page is.
 */
@Injectable()
export class LearningService {
  constructor(private readonly certificates: CertificatesService) {}

  /**
   * A course this person may open: a published one, or an unpublished one they are enrolled in (learners keep the
   * courses they joined or bought when a reviewer takes a course out of the catalog). Anything else is not found.
   */
  private async openCourse(slug: string, user: SessionUser | null) {
    const course = await prisma.course.findFirst({
      where: { slug, status: { in: ['PUBLISHED', 'UNPUBLISHED'] } },
      select: { id: true, slug: true, title: true, priceMinor: true, currency: true, status: true },
    });
    if (!course) throw courseNotFound();
    if (course.status !== 'PUBLISHED' && !(user && (await this.enrollment(user.id, course.id)))) throw courseNotFound();
    return course;
  }

  /** The course's lectures in syllabus order, with their page ids. */
  private async lectures(courseId: string, slug: string) {
    const rows = await prisma.lecture.findMany({
      where: { section: { courseId } },
      orderBy: [{ section: { position: 'asc' } }, { position: 'asc' }],
      select: { id: true, title: true, sourceKey: true, isFreePreview: true },
    });
    return rows.map((r) => ({ ...r, pageId: pageIdOf(r.sourceKey, slug) ?? r.id }));
  }

  private enrollment(userId: string, courseId: string) {
    return prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId } } });
  }

  /** What this learner (or a guest) can do with the course, and where they are in it. */
  async state(user: SessionUser | null, slug: string): Promise<CourseLearningState> {
    const course = await this.openCourse(slug, user);
    const lectures = await this.lectures(course.id, slug);
    const enrollment = user ? await this.enrollment(user.id, course.id) : null;
    const previewPageIds = lectures.filter((l) => l.isFreePreview).map((l) => l.pageId);
    let completedPageIds: string[] = [];
    const quizBest: Record<string, number> = {};
    const videoPositions: CourseLearningState['videoPositions'] = {};
    let resume = lectures[0]?.pageId ?? null;
    if (enrollment) {
      const progress = await prisma.lectureProgress.findMany({
        where: { userId: user!.id, lecture: { section: { courseId: course.id } } },
        select: { lectureId: true, completedAt: true, positionSeconds: true, updatedAt: true },
      });
      const doneIds = new Set(progress.filter((p) => p.completedAt).map((p) => p.lectureId));
      const progressOf = new Map(progress.map((p) => [p.lectureId, p]));
      for (const l of lectures) {
        const p = progressOf.get(l.id);
        if (p) videoPositions[l.pageId] = { seconds: p.positionSeconds, at: p.updatedAt.getTime() };
      }
      completedPageIds = lectures.filter((l) => doneIds.has(l.id)).map((l) => l.pageId);
      resume = lectures.find((l) => l.id === enrollment.lastLectureId)?.pageId ?? resume;
      const best = await prisma.quizAttempt.groupBy({
        by: ['quizId'],
        where: { userId: user!.id, quiz: { lecture: { section: { courseId: course.id } } } },
        _max: { scorePct: true },
      });
      if (best.length) {
        const quizzes = await prisma.quiz.findMany({ where: { id: { in: best.map((b) => b.quizId) } }, select: { id: true, lectureId: true } });
        const pageOf = new Map(lectures.map((l) => [l.id, l.pageId]));
        const lectureOf = new Map(quizzes.map((q) => [q.id, q.lectureId]));
        for (const b of best) {
          const pageId = pageOf.get(lectureOf.get(b.quizId) ?? '');
          if (pageId && b._max.scorePct !== null) quizBest[pageId] = b._max.scorePct;
        }
      }
    }
    return {
      slug: course.slug,
      title: course.title,
      priceMinor: course.priceMinor,
      currency: course.currency,
      published: course.status === 'PUBLISHED',
      signedIn: !!user,
      enrolled: !!enrollment,
      free: course.priceMinor === 0,
      progressPct: enrollment ? Math.round(enrollment.progressPct) : 0,
      resumePageId: resume,
      completedPageIds,
      quizBest,
      videoPositions,
      previewPageIds,
      completedAt: enrollment?.completedAt?.toISOString() ?? null,
    };
  }

  /** Enrol in a free course (paid courses need payment, which is not built yet). Enrolling again changes nothing. */
  async enroll(user: SessionUser, slug: string): Promise<CourseLearningState> {
    const course = await this.openCourse(slug, user); // an unpublished course only for those already enrolled
    if (course.status !== 'PUBLISHED') return this.restore(user, slug, course.id);
    if (course.priceMinor > 0) {
      throw new HttpException(
        { code: 'PAYMENT_REQUIRED', message: 'This course has to be bought before you can enrol.' },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }
    const existing = await this.enrollment(user.id, course.id);
    if (!existing) {
      await prisma.$transaction([
        prisma.enrollment.create({ data: { userId: user.id, courseId: course.id } }),
        prisma.course.update({ where: { id: course.id }, data: { enrollmentCount: { increment: 1 } } }),
      ]);
    } else if (existing.archivedAt) {
      await prisma.enrollment.update({ where: { id: existing.id }, data: { archivedAt: null } });
    }
    return this.state(user, slug);
  }

  /** Enrolling again in an unpublished course the learner already has: bring it back to My learning if they archived it. */
  private async restore(user: SessionUser, slug: string, courseId: string): Promise<CourseLearningState> {
    await prisma.enrollment.updateMany({ where: { userId: user.id, courseId, archivedAt: { not: null } }, data: { archivedAt: null } });
    return this.state(user, slug);
  }

  /** A page of a course this learner is enrolled in; 403 when they are not, 404 when there is no such page. */
  private async enrolledPage(user: SessionUser, slug: string, pageId: string) {
    const course = await this.openCourse(slug, user);
    const enrollment = await this.enrollment(user.id, course.id);
    if (!enrollment) throw new ForbiddenException({ code: 'NOT_ENROLLED', message: 'Enrol in this course to keep track of your progress.' });
    const lecture = await prisma.lecture.findUnique({
      where: { sourceKey: `${slug}/${pageId}` },
      select: { id: true, section: { select: { courseId: true } }, quiz: { select: { id: true, passPct: true } } },
    });
    if (!lecture || lecture.section.courseId !== course.id) throw new NotFoundException({ code: 'PAGE_NOT_FOUND', message: 'This course has no such page.' });
    return { course, enrollment, lecture };
  }

  /**
   * Keep where an enrolled learner is in a page's video, so it carries on there on any device (FR-LRN-002).
   * It changes neither the page's completion nor the page the course resumes on: opening the page did that.
   */
  async recordPosition(user: SessionUser, slug: string, pageId: string, seconds: number): Promise<void> {
    const { lecture } = await this.enrolledPage(user, slug, pageId);
    await prisma.lectureProgress.upsert({
      where: { userId_lectureId: { userId: user.id, lectureId: lecture.id } },
      update: { positionSeconds: seconds },
      create: { userId: user.id, lectureId: lecture.id, positionSeconds: seconds },
    });
  }

  /** Record that an enrolled learner opened a page, or scored on a quiz page; returns the course progress. */
  async recordProgress(user: SessionUser, slug: string, pageId: string, scorePct?: number): Promise<ProgressReply> {
    const { course, enrollment, lecture } = await this.enrolledPage(user, slug, pageId);
    let completes = !lecture.quiz; // lessons and labs complete when opened
    if (lecture.quiz && scorePct !== undefined) {
      await prisma.quizAttempt.create({ data: { quizId: lecture.quiz.id, userId: user.id, scorePct, answers: { source: 'player' } } });
      completes = scorePct >= lecture.quiz.passPct;
    }
    const existing = await prisma.lectureProgress.findUnique({ where: { userId_lectureId: { userId: user.id, lectureId: lecture.id } } });
    const completedAt = existing?.completedAt ?? (completes ? new Date() : null);
    await prisma.lectureProgress.upsert({
      where: { userId_lectureId: { userId: user.id, lectureId: lecture.id } },
      update: { completedAt },
      create: { userId: user.id, lectureId: lecture.id, completedAt },
    });

    const [total, done] = await Promise.all([
      prisma.lecture.count({ where: { section: { courseId: course.id } } }),
      prisma.lectureProgress.count({ where: { userId: user.id, completedAt: { not: null }, lecture: { section: { courseId: course.id } } } }),
    ]);
    const progressPct = total ? Math.round((1000 * done) / total) / 10 : 0;
    const courseDoneAt = enrollment.completedAt ?? (total > 0 && done >= total ? new Date() : null);
    await prisma.enrollment.update({ where: { id: enrollment.id }, data: { lastLectureId: lecture.id, progressPct, completedAt: courseDoneAt } });
    // Completing the whole course for the first time earns its certificate, sent by email (FR-CRT-001).
    if (courseDoneAt && !enrollment.completedAt) await this.certificates.issue(enrollment.id, { email: true });
    return { progressPct: Math.round(progressPct), pageCompleted: !!completedAt, completedAt: courseDoneAt?.toISOString() ?? null };
  }

  /** The learner's courses, most recently used first. */
  async myCourses(user: SessionUser): Promise<MyCourse[]> {
    await this.certificates.issueMissing(user.id);
    const enrollments = await prisma.enrollment.findMany({
      // Unpublished courses stay here for those enrolled in them.
      where: { userId: user.id, archivedAt: null, course: { status: { in: ['PUBLISHED', 'UNPUBLISHED'] } } },
      select: {
        createdAt: true,
        progressPct: true,
        completedAt: true,
        lastLectureId: true,
        certificate: { select: { verifyCode: true } },
        course: { select: { id: true, slug: true, title: true, subtitle: true, status: true, category: { select: { slug: true, name: true } } } },
      },
    });
    const list = await Promise.all(
      enrollments.map(async (e): Promise<MyCourse> => {
        const { course } = e;
        const lectures = await this.lectures(course.id, course.slug);
        const progress = await prisma.lectureProgress.findMany({
          where: { userId: user.id, lecture: { section: { courseId: course.id } } },
          select: { completedAt: true, updatedAt: true },
        });
        const quizzesToPass = await prisma.lecture.count({
          where: { section: { courseId: course.id }, quiz: { isNot: null }, progress: { none: { userId: user.id, completedAt: { not: null } } } },
        });
        const resume = lectures.find((l) => l.id === e.lastLectureId) ?? lectures[0] ?? null;
        const lastActive = progress.reduce<Date | null>((d, p) => (!d || p.updatedAt > d ? p.updatedAt : d), null);
        return {
          slug: course.slug,
          title: course.title,
          published: course.status === 'PUBLISHED',
          subtitle: course.subtitle,
          category: course.category,
          progressPct: Math.round(e.progressPct),
          pagesTotal: lectures.length,
          pagesCompleted: progress.filter((p) => p.completedAt).length,
          quizzesToPass,
          resumePageId: resume?.pageId ?? null,
          resumePageTitle: resume?.title ?? null,
          enrolledAt: e.createdAt.toISOString(),
          lastActiveAt: lastActive?.toISOString() ?? null,
          completedAt: e.completedAt?.toISOString() ?? null,
          certificateCode: e.certificate?.verifyCode ?? null,
        };
      }),
    );
    const at = (c: MyCourse) => Date.parse(c.lastActiveAt ?? c.enrolledAt);
    return list.sort((a, b) => at(b) - at(a));
  }
}
