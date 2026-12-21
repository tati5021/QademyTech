import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, prisma, type Enrollment } from '@qademy/db';
import { joinWatched, LECTURE_COMPLETE_THRESHOLD, watchedShare, type CourseLearningState, type MyCourse, type ProgressReply, type SessionUser, type WatchedVideo } from '@qademy/shared';
import { CertificatesService } from '../certificates/certificates.service';
import { PlayerService } from './player.service';

const courseNotFound = () => new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no published course at this address.' });

/** A lecture's page id inside its course: its source key without the "<course slug>/" prefix. */
const pageIdOf = (sourceKey: string | null, slug: string) => (sourceKey?.startsWith(`${slug}/`) ? sourceKey.slice(slug.length + 1) : null);

/**
 * Enrolment, course progress and My learning.
 * Requirements: FR-DSC-005 (previews), FR-LRN-004 (durations and completion ticks), FR-LRN-006 (articles), FR-LRN-007 (quiz scores),
 * FR-LRN-002 (the place in each video), FR-LRN-003 (videos complete at 90% watched, or by hand), FR-DSH-001 (enrolled courses with progress), FR-DSH-002 (Continue opens the last page).
 *
 * A page counts as complete when the learner opens it; a page with a video when they have watched 90% of it or mark it
 * complete; a quiz page when they score at least its pass mark.
 * The course is complete when every page is.
 */
@Injectable()
export class LearningService {
  constructor(
    private readonly certificates: CertificatesService,
    private readonly player: PlayerService,
  ) {}

  /**
   * A course this person may open: a published one, or an unpublished one they are enrolled in (learners keep the
   * courses they joined or bought when a reviewer takes a course out of the catalog). Anything else is not found.
   */
  private async openCourse(slug: string, user: SessionUser | null) {
    const course = await prisma.course.findFirst({
      where: { slug, status: { in: ['PUBLISHED', 'UNPUBLISHED'] } },
      select: { id: true, slug: true, title: true, priceMinor: true, currency: true, status: true, contentPath: true },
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
      select: { id: true, title: true, sourceKey: true, isFreePreview: true, durationSeconds: true, assignment: { select: { id: true } } },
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
    const watched: CourseLearningState['watched'] = {};
    const videos = this.player.videoPageIds(course.contentPath);
    // Someone who isn't enrolled starts on the first page they can open, which need not be the first of the course.
    let resume = (enrollment ? undefined : previewPageIds[0]) ?? lectures[0]?.pageId ?? null;
    if (enrollment) {
      const progress = await prisma.lectureProgress.findMany({
        where: { userId: user!.id, lecture: { section: { courseId: course.id } } },
        select: { lectureId: true, completedAt: true, positionSeconds: true, watched: true, updatedAt: true },
      });
      const doneIds = new Set(progress.filter((p) => p.completedAt).map((p) => p.lectureId));
      const progressOf = new Map(progress.map((p) => [p.lectureId, p]));
      for (const l of lectures) {
        const p = progressOf.get(l.id);
        if (p) videoPositions[l.pageId] = { seconds: p.positionSeconds, at: p.updatedAt.getTime() };
        if (p?.watched && !p.completedAt) watched[l.pageId] = p.watched as unknown as WatchedVideo;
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
      durations: Object.fromEntries(lectures.map((l) => [l.pageId, l.durationSeconds])),
      videoPageIds: lectures.filter((l) => videos.has(l.pageId)).map((l) => l.pageId),
      watched,
      previewPageIds,
      assignmentPageIds: lectures.filter((l) => l.assignment).map((l) => l.pageId),
      completedAt: enrollment?.completedAt?.toISOString() ?? null,
    };
  }

  /** Enrol in a free course (paid courses are bought: CommerceService). Enrolling again changes nothing. */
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
        prisma.cartItem.deleteMany({ where: { userId: user.id, courseId: course.id } }), // it was paid when they added it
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
      select: { id: true, section: { select: { courseId: true } }, quiz: { select: { id: true, passPct: true } }, assignment: { select: { id: true } } },
    });
    if (!lecture || lecture.section.courseId !== course.id) throw new NotFoundException({ code: 'PAGE_NOT_FOUND', message: 'This course has no such page.' });
    return { course, enrollment, lecture };
  }

  /**
   * Keep where an enrolled learner is in a page's video, so it carries on there on any device (FR-LRN-002), and add the
   * parts they have played to those kept before. The page completes once 90% of its video has been played (FR-LRN-003).
   * The page the course resumes on stays as it is: opening the page set that.
   */
  async recordPosition(user: SessionUser, slug: string, pageId: string, seconds: number, watched?: WatchedVideo & { duration: number }): Promise<ProgressReply> {
    const { course, enrollment, lecture } = await this.enrolledPage(user, slug, pageId);
    const key = { userId_lectureId: { userId: user.id, lectureId: lecture.id } };
    const { done, completes } = await prisma.$transaction(async (tx) => {
      // The upsert locks the row until the end, so parts sent by two devices at once are both kept.
      const row = await tx.lectureProgress.upsert({
        where: key,
        update: { positionSeconds: seconds },
        create: { userId: user.id, lectureId: lecture.id, positionSeconds: seconds },
      });
      if (!watched || row.completedAt) return { done: !!row.completedAt, completes: false };
      const before = row.watched as unknown as WatchedVideo | null;
      const parts = joinWatched([...(before?.video === watched.video ? before.parts : []), ...watched.parts]);
      await tx.lectureProgress.update({ where: key, data: { watched: { video: watched.video, parts } } });
      const enough = watchedShare(parts, watched.duration) >= LECTURE_COMPLETE_THRESHOLD;
      return { done: false, completes: enough && this.player.videoPageIds(course.contentPath).has(pageId) };
    });
    if (completes) return this.updateCourse(user, course.id, enrollment, lecture.id, { completes });
    return { progressPct: Math.round(enrollment.progressPct), pageCompleted: done, completedAt: enrollment.completedAt?.toISOString() ?? null };
  }

  /**
   * Record that an enrolled learner opened a page, scored on a quiz page, or marked a page complete (FR-LRN-003);
   * returns the course progress. A quiz page can't be marked complete: it has to be passed.
   */
  async recordProgress(user: SessionUser, slug: string, pageId: string, { scorePct, complete }: { scorePct?: number; complete?: boolean } = {}): Promise<ProgressReply> {
    const { course, enrollment, lecture } = await this.enrolledPage(user, slug, pageId);
    if (lecture.quiz && complete) throw new BadRequestException({ code: 'QUIZ_NOT_PASSED', message: 'A quiz is complete once you pass it.' });
    if (lecture.assignment && complete) throw new BadRequestException({ code: 'ASSIGNMENT_NOT_PASSED', message: 'An assignment is complete once your work passes.' });
    // An assignment page completes when the work handed in for it passes (completePage), not when opened.
    let completes = !lecture.quiz && !lecture.assignment && (complete || !this.player.videoPageIds(course.contentPath).has(pageId));
    if (lecture.quiz && scorePct !== undefined) {
      await prisma.quizAttempt.create({ data: { quizId: lecture.quiz.id, userId: user.id, scorePct, answers: { source: 'player' } } });
      completes = scorePct >= lecture.quiz.passPct;
    }
    return this.updateCourse(user, course.id, enrollment, lecture.id, { completes, opened: true });
  }

  /**
   * Complete a page for a learner without them opening it: an assignment whose work passed (FR-LRN-008). Updates their
   * course progress, and issues the certificate if that completes the course. Does nothing if they are not enrolled.
   */
  async completePage(userId: string, lectureId: string): Promise<void> {
    const lecture = await prisma.lecture.findUnique({ where: { id: lectureId }, select: { section: { select: { courseId: true } } } });
    if (!lecture) return;
    const enrollment = await this.enrollment(userId, lecture.section.courseId);
    if (!enrollment) return;
    await this.updateCourse({ id: userId }, lecture.section.courseId, enrollment, lectureId, { completes: true });
  }

  /** Touch a page's progress, completing it when `completes`, and bring the enrolment up to date with it. */
  private async updateCourse(user: Pick<SessionUser, 'id'>, courseId: string, enrollment: Enrollment, lectureId: string, { completes, opened }: { completes: boolean; opened?: boolean }): Promise<ProgressReply> {
    const key = { userId_lectureId: { userId: user.id, lectureId } };
    await prisma.lectureProgress.upsert({ where: key, update: { updatedAt: new Date() }, create: { userId: user.id, lectureId } });
    // Only ever set here, and only once: the first completion keeps its date. The parts watched are not needed after it.
    if (completes) await prisma.lectureProgress.updateMany({ where: { userId: user.id, lectureId, completedAt: null }, data: { completedAt: new Date(), watched: Prisma.DbNull } });

    const [page, total, done] = await Promise.all([
      prisma.lectureProgress.findUniqueOrThrow({ where: key, select: { completedAt: true } }),
      prisma.lecture.count({ where: { section: { courseId } } }),
      prisma.lectureProgress.count({ where: { userId: user.id, completedAt: { not: null }, lecture: { section: { courseId } } } }),
    ]);
    const progressPct = total ? Math.round((1000 * done) / total) / 10 : 0;
    const courseDoneAt = enrollment.completedAt ?? (total > 0 && done >= total ? new Date() : null);
    await prisma.enrollment.update({ where: { id: enrollment.id }, data: { ...(opened ? { lastLectureId: lectureId } : {}), progressPct, completedAt: courseDoneAt } });
    // Completing the whole course for the first time earns its certificate, sent by email (FR-CRT-001).
    if (courseDoneAt && !enrollment.completedAt) await this.certificates.issue(enrollment.id, { email: true });
    return { progressPct: Math.round(progressPct), pageCompleted: !!page.completedAt, completedAt: courseDoneAt?.toISOString() ?? null };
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
        course: { select: { id: true, slug: true, title: true, subtitle: true, thumbnailUrl: true, status: true, contentPath: true, category: { select: { slug: true, name: true } } } },
      },
    });
    const list = await Promise.all(
      enrollments.map(async (e): Promise<MyCourse> => {
        const { course } = e;
        const lectures = await this.lectures(course.id, course.slug);
        const progress = await prisma.lectureProgress.findMany({
          where: { userId: user.id, lecture: { section: { courseId: course.id } } },
          select: { lectureId: true, completedAt: true, updatedAt: true },
        });
        const quizzesToPass = await prisma.lecture.count({
          where: { section: { courseId: course.id }, quiz: { isNot: null }, progress: { none: { userId: user.id, completedAt: { not: null } } } },
        });
        const videos = this.player.videoPageIds(course.contentPath);
        const completed = new Set(progress.filter((p) => p.completedAt).map((p) => p.lectureId));
        const resume = lectures.find((l) => l.id === e.lastLectureId) ?? lectures[0] ?? null;
        const lastActive = progress.reduce<Date | null>((d, p) => (!d || p.updatedAt > d ? p.updatedAt : d), null);
        return {
          slug: course.slug,
          title: course.title,
          published: course.status === 'PUBLISHED',
          subtitle: course.subtitle,
          thumbnailUrl: course.thumbnailUrl,
          category: course.category,
          progressPct: Math.round(e.progressPct),
          pagesTotal: lectures.length,
          pagesCompleted: completed.size,
          quizzesToPass,
          videosToWatch: lectures.filter((l) => videos.has(l.pageId) && !completed.has(l.id)).length,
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
