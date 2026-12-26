import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, prisma, type Enrollment } from '@qademy/db';
import { checkPasses, checkQuizAnswers, checkRunsProblem, joinWatched, LECTURE_COMPLETE_THRESHOLD, markQuiz, QUIZ_LIMITS, quizKey, watchedShare, type CheckResultReply, type CheckRun, type CourseLearningState, type MarkableQuestion, type QuizAnswer, type QuizResultReply, type QuizStartReply, type LectureSummary, type MyCourse, type ArchiveState, type ProgressReply, type SessionUser, type WatchedVideo } from '@qademy/shared';
import { AchievementsService } from '../achievements/achievements.service';
import { CertificatesService } from '../certificates/certificates.service';
import { PlayerService } from './player.service';
import { activeSales, categoryForSale, courseSale, topCategoryOf } from '../commerce/sales';
import { atRegionalPrice, regionalPrices } from '../commerce/regional-prices';
import { subscriptionRules } from '../commerce/subscription-rules';
import { recordActivity } from '../analytics/activity';
import { isSubscribed, openEnrolment } from './access';
import { track } from '../../product-events';

const courseNotFound = () => new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no published course at this address.' });

/** A lecture's page id inside its course: its source key without the "<course slug>/" prefix. */
const pageIdOf = (sourceKey: string | null, slug: string) => (sourceKey?.startsWith(`${slug}/`) ? sourceKey.slice(slug.length + 1) : null);

/**
 * Enrolment, course progress and My learning.
 * Requirements: FR-DSC-005 (previews), FR-LRN-004 (durations and completion ticks), FR-LRN-006 (articles), FR-LRN-007 (quiz scores),
 * FR-LRN-002 (the place in each video), FR-LRN-003 (videos complete at 90% watched, or by hand), FR-DSH-001 (enrolled courses with progress), FR-DSH-002 (Continue opens the last page).
 *
 * A page counts as complete when the learner opens it; a page with a video when they have watched 90% of it or mark it
 * complete; a quiz page when they score at least its pass mark; a lab with checks when they all pass (FR-LRN-011). Quizzes are marked here, not in the browser (FR-LRN-007).
 * The course is complete when every page is.
 */
@Injectable()
export class LearningService {
  constructor(
    private readonly certificates: CertificatesService,
    private readonly player: PlayerService,
    private readonly achievements: AchievementsService,
  ) {}

  /**
   * A course this person may open: a published one, or an unpublished one they are enrolled in (learners keep the
   * courses they joined or bought when a reviewer takes a course out of the catalog). Anything else is not found.
   */
  private async openCourse(slug: string, user: SessionUser | null) {
    const course = await prisma.course.findFirst({
      where: { slug, status: { in: ['PUBLISHED', 'UNPUBLISHED'] } },
      select: { id: true, slug: true, title: true, priceMinor: true, currency: true, status: true, contentPath: true, inSubscription: true, inSales: true, category: categoryForSale },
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

  /** The enrolment while it is open to them: one through a subscription closes when that ends (FR-PAY-008). */
  private enrollment(userId: string, courseId: string) {
    return openEnrolment(userId, courseId);
  }

  /** The enrolment, open or not. */
  private anyEnrollment(userId: string, courseId: string) {
    return prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId } } });
  }

  /** What this learner (or a guest) can do with the course, and where they are in it. */
  async state(user: SessionUser | null, slug: string, country = user?.priceCountry ?? null): Promise<CourseLearningState> {
    const course = atRegionalPrice(await this.openCourse(slug, user), await regionalPrices(country));
    const lectures = await this.lectures(course.id, slug);
    const enrollment = user ? await this.enrollment(user.id, course.id) : null;
    const active = !!user && (await isSubscribed(user.id));
    const subscription = {
      included: course.inSubscription && course.status === 'PUBLISHED' && course.priceMinor > 0 && (active || (await subscriptionRules()).open),
      active,
      using: !!enrollment?.viaSubscription && course.priceMinor > 0,
      ended: !!user && !enrollment && !!(await this.anyEnrollment(user.id, course.id)),
    };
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
      // During a sale (FR-ADM-007), the price it is bought at.
      salePriceMinor: course.priceMinor > 0 ? (courseSale({ priceMinor: course.priceMinor, topCategoryId: topCategoryOf(course.category), inSales: course.inSales }, await activeSales())?.priceMinor ?? null) : null,
      currency: course.currency,
      published: course.status === 'PUBLISHED',
      signedIn: !!user,
      enrolled: !!enrollment,
      free: course.priceMinor === 0,
      subscription,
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

  /**
   * Enrol in a free course, or, with a running subscription, in one of the subscription catalog (FR-PAY-008). Other paid
   * courses are bought (CommerceService). Enrolling again changes nothing.
   */
  async enroll(user: SessionUser, slug: string): Promise<CourseLearningState> {
    const course = await this.openCourse(slug, user); // an unpublished course only for those already enrolled
    if (course.status !== 'PUBLISHED') return this.restore(user, slug, course.id);
    const viaSubscription = course.priceMinor > 0;
    if (viaSubscription && !(course.inSubscription && (await isSubscribed(user.id)))) {
      throw new HttpException(
        { code: 'PAYMENT_REQUIRED', message: 'This course has to be bought before you can enrol.' },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }
    const existing = await this.anyEnrollment(user.id, course.id);
    if (!existing) {
      await prisma.$transaction([
        prisma.enrollment.create({ data: { userId: user.id, courseId: course.id, viaSubscription } }),
        prisma.course.update({ where: { id: course.id }, data: { enrollmentCount: { increment: 1 } } }),
        // It was paid when they added it. Through a subscription they may still want to buy it.
        ...(viaSubscription ? [] : [prisma.cartItem.deleteMany({ where: { userId: user.id, courseId: course.id } })]),
        prisma.wishlistItem.deleteMany({ where: { userId: user.id, courseId: course.id } }), // FR-DSC-006: it's in My learning now
      ]);
      track('enrolled', user.id, { course: slug, through: viaSubscription ? 'subscription' : 'free' });
    } else if (existing.archivedAt || (existing.viaSubscription && !viaSubscription)) {
      // A course that has become free is theirs, however they first got it.
      await prisma.enrollment.update({ where: { id: existing.id }, data: { archivedAt: null, viaSubscription: existing.viaSubscription && viaSubscription } });
    }
    return this.state(user, slug);
  }

  /** Enrolling again in an unpublished course the learner already has: bring it back to My learning if they archived it. */
  private async restore(user: SessionUser, slug: string, courseId: string): Promise<CourseLearningState> {
    await prisma.enrollment.updateMany({ where: { userId: user.id, courseId, archivedAt: { not: null } }, data: { archivedAt: null } });
    return this.state(user, slug);
  }

  /** A page of a course this learner is enrolled in; 403 when they are not, 404 when there is no such page. */
  async enrolledPage(user: SessionUser, slug: string, pageId: string) {
    const course = await this.openCourse(slug, user);
    const enrollment = await this.enrollment(user.id, course.id);
    if (!enrollment) throw new ForbiddenException({ code: 'NOT_ENROLLED', message: 'Enrol in this course to keep track of your progress.' });
    const lecture = await prisma.lecture.findUnique({
      where: { sourceKey: `${slug}/${pageId}` },
      select: { id: true, section: { select: { courseId: true } }, quiz: { select: { id: true, passPct: true } }, assignment: { select: { id: true } } },
    });
    if (!lecture || lecture.section.courseId !== course.id) throw new NotFoundException({ code: 'PAGE_NOT_FOUND', message: 'This course has no such page.' });
    // Every page action of an enrolled learner is learning: opening, completing, playing a video, a quiz (FR-ADM-008).
    // A new day can continue a streak, which can earn a badge (FR-COM-005).
    if (await recordActivity(user.id, course.id, enrollment.viaSubscription && course.priceMinor > 0)) await this.achievements.award(user.id);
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
    const keep = async (tx: Prisma.TransactionClient) => {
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
    };
    // Without parts played there is one thing to write, so no transaction is needed.
    const { done, completes } = await (watched ? prisma.$transaction(keep) : keep(prisma));
    if (completes) return this.updateCourse(user, course.id, enrollment, lecture.id, { completes });
    return { progressPct: Math.round(enrollment.progressPct), pageCompleted: done, completedAt: enrollment.completedAt?.toISOString() ?? null };
  }

  /**
   * Record that an enrolled learner opened a page or marked a page complete (FR-LRN-003); returns the course progress.
   * A quiz page can't be marked complete: it has to be passed, and a score from the browser isn't taken (submitQuiz).
   */
  async recordProgress(user: SessionUser, slug: string, pageId: string, { scorePct, complete }: { scorePct?: number; complete?: boolean } = {}): Promise<ProgressReply> {
    if (scorePct !== undefined) {
      throw new BadRequestException({ code: 'QUIZ_MARKED_ON_SERVER', message: 'Quizzes are marked on the server: reload the course to hand in your answers.' });
    }
    const { course, enrollment, lecture } = await this.enrolledPage(user, slug, pageId);
    if (lecture.quiz && complete) throw new BadRequestException({ code: 'QUIZ_NOT_PASSED', message: 'A quiz is complete once you pass it.' });
    if (lecture.assignment && complete) throw new BadRequestException({ code: 'ASSIGNMENT_NOT_PASSED', message: 'An assignment is complete once your work passes.' });
    const checked = this.player.checkPageIds(course.contentPath).has(pageId);
    if (checked && complete) throw new BadRequestException({ code: 'CHECKS_NOT_PASSED', message: 'This lab is complete once your code passes its checks.' });
    // An assignment page completes when the work handed in for it passes (completePage), and a lab with checks when they
    // all pass (submitChecks), not when opened.
    const completes = !lecture.quiz && !lecture.assignment && !checked && (complete || !this.player.videoPageIds(course.contentPath).has(pageId));
    return this.updateCourse(user, course.id, enrollment, lecture.id, { completes, opened: true });
  }

  /**
   * Compare what an enrolled learner's program printed in each of a lab's checks with what the course's package expects
   * (FR-LRN-011). The page completes when they all pass; failing later changes nothing.
   */
  async submitChecks(user: SessionUser, slug: string, pageId: string, runs: unknown): Promise<CheckResultReply> {
    const { course, enrollment, lecture } = await this.enrolledPage(user, slug, pageId);
    const checks = this.player.checksFor(course.contentPath, pageId);
    if (!checks.length) throw new BadRequestException({ code: 'NO_CHECKS', message: 'This page has no checks.' });
    const problem = checkRunsProblem(runs);
    if (problem) throw new BadRequestException({ code: 'INVALID_RUNS', message: problem });
    if ((runs as CheckRun[]).length !== checks.length) {
      throw new ConflictException({ code: 'CHECKS_CHANGED', message: 'This lab has changed since the page was opened. Reload the course and try again.' });
    }
    const results = checks.map((c, i) => checkPasses(c, (runs as CheckRun[])[i]));
    const passed = results.filter(Boolean).length;
    const allPassed = passed === checks.length;
    const progress = await this.updateCourse(user, course.id, enrollment, lecture.id, { completes: allPassed });
    return { results, passed, total: checks.length, allPassed, ...progress };
  }

  /** A quiz page of a course the learner is enrolled in, with its questions and answers from the course's package. */
  private async enrolledQuiz(user: SessionUser, slug: string, pageId: string) {
    const found = await this.enrolledPage(user, slug, pageId);
    const quiz = found.lecture.quiz;
    const content = quiz ? this.player.quizOf(found.course.contentPath, pageId) : null;
    if (!quiz || !content) throw new BadRequestException({ code: 'NOT_A_QUIZ', message: 'This page has no quiz.' });
    if (content.proctored) throw new BadRequestException({ code: 'PROCTORED_EXAM', message: 'This is a proctored exam: take it on its own page.' });
    const minutes = typeof content.minutes === 'number' && content.minutes > 0 ? content.minutes : 0;
    return { ...found, quiz, minutes, questions: content.questions as MarkableQuestion[] };
  }

  /**
   * An enrolled learner starts a try at a quiz (FR-LRN-007): its time limit, if it has one, is counted from now. Starting
   * again starts a new try.
   */
  async startQuiz(user: SessionUser, slug: string, pageId: string): Promise<QuizStartReply> {
    const { quiz, minutes } = await this.enrolledQuiz(user, slug, pageId);
    const startedAt = new Date();
    await prisma.quizStart.upsert({
      where: { quizId_userId: { quizId: quiz.id, userId: user.id } },
      update: { startedAt },
      create: { quizId: quiz.id, userId: user.id, startedAt },
    });
    return { startedAt: startedAt.toISOString(), endsAt: minutes ? new Date(startedAt.getTime() + minutes * 60_000).toISOString() : null };
  }

  /**
   * Mark an enrolled learner's answers to a quiz against the course's package and record the score (FR-LRN-007, finding
   * F-12). A quiz with a time limit needs a try started (startQuiz) no longer ago than its limit, with a short grace for
   * the answers to arrive; later answers are still marked for the review, but the try scores 0. The page completes when
   * the score reaches the pass mark. Returns the result with the right answers and explanations, for the answer review.
   */
  async submitQuiz(user: SessionUser, slug: string, pageId: string, answers: unknown): Promise<QuizResultReply> {
    const { course, enrollment, lecture, quiz, minutes, questions } = await this.enrolledQuiz(user, slug, pageId);
    if (!Array.isArray(answers) || answers.length !== questions.length) {
      throw new ConflictException({ code: 'QUIZ_CHANGED', message: 'This quiz has changed since the page was opened. Reload the course and try again.' });
    }
    const problem = checkQuizAnswers(questions, answers);
    if (problem) throw new BadRequestException({ code: 'INVALID_ANSWERS', message: problem });

    let late = false;
    if (minutes) {
      // Each start allows one try: it is used up here, whether the answers are in time or not.
      const start = await prisma.quizStart.findUnique({ where: { quizId_userId: { quizId: quiz.id, userId: user.id } } });
      if (start) await prisma.quizStart.deleteMany({ where: { id: start.id } });
      late = !start || Date.now() - start.startedAt.getTime() > (minutes * 60 + QUIZ_LIMITS.graceSeconds) * 1000;
    }
    const marked = markQuiz(questions, answers as QuizAnswer[]);
    const scorePct = late ? 0 : marked.pct;
    await prisma.quizAttempt.create({
      data: {
        quizId: quiz.id,
        userId: user.id,
        scorePct,
        answers: { source: 'server', given: answers as Prisma.InputJsonValue, right: marked.right, correct: marked.correct, total: marked.total, late },
      },
    });
    const passed = scorePct >= quiz.passPct;
    const progress = await this.updateCourse(user, course.id, enrollment, lecture.id, { completes: passed });
    const best = await prisma.quizAttempt.aggregate({ where: { quizId: quiz.id, userId: user.id }, _max: { scorePct: true } });
    return {
      correct: marked.correct,
      total: marked.total,
      scorePct,
      passPct: quiz.passPct,
      passed,
      late,
      bestPct: best._max.scorePct ?? scorePct,
      questions: questions.map(quizKey),
      ...progress,
    };
  }

  /**
   * Complete a page for a learner without them opening it: an assignment whose work passed (FR-LRN-008). Updates their
   * course progress, and issues the certificate if that completes the course. Does nothing if they are not enrolled.
   */
  async completePage(userId: string, lectureId: string): Promise<void> {
    const lecture = await prisma.lecture.findUnique({ where: { id: lectureId }, select: { section: { select: { courseId: true } } } });
    if (!lecture) return;
    const enrollment = await this.anyEnrollment(userId, lecture.section.courseId); // their work counts, also when it is graded after a subscription ended
    if (!enrollment) return;
    await this.updateCourse({ id: userId }, lecture.section.courseId, enrollment, lectureId, { completes: true });
  }

  /** After work on a page of enrolledPage's: the course's progress, with the page completed when `completes`. */
  async recordWork(user: SessionUser, at: Awaited<ReturnType<LearningService['enrolledPage']>>, completes: boolean): Promise<ProgressReply> {
    return this.updateCourse(user, at.course.id, at.enrollment, at.lecture.id, { completes });
  }

  /** Touch a page's progress, completing it when `completes`, and bring the enrolment up to date with it. */
  private async updateCourse(user: Pick<SessionUser, 'id'>, courseId: string, enrollment: Enrollment, lectureId: string, { completes, opened }: { completes: boolean; opened?: boolean }): Promise<ProgressReply> {
    const now = new Date().toISOString();
    // One write for opening and completing (NFR-009). Only the first completion counts and keeps its date; the parts watched
    // are not needed after it.
    const [page] = await prisma.$queryRaw<{ done: boolean; newlyDone: boolean }[]>`
      INSERT INTO "LectureProgress" AS p ("id", "userId", "lectureId", "completedAt", "updatedAt")
      VALUES (${randomUUID()}, ${user.id}, ${lectureId}, ${completes ? now : null}::timestamp, ${now}::timestamp)
      ON CONFLICT ("userId", "lectureId") DO UPDATE SET
        "updatedAt" = excluded."updatedAt",
        "watched" = CASE WHEN p."completedAt" IS NULL AND excluded."completedAt" IS NOT NULL THEN NULL ELSE p."watched" END,
        "completedAt" = coalesce(p."completedAt", excluded."completedAt")
      RETURNING p."completedAt" IS NOT NULL AS "done", coalesce(p."completedAt" = ${completes ? now : null}::timestamp, false) AS "newlyDone"`;

    // One question for both counts, as every page a learner opens asks it (NFR-009).
    const [{ total, done }] = await prisma.$queryRaw<{ total: number; done: number }[]>`
      SELECT COUNT(*)::int AS "total", COUNT(p."completedAt")::int AS "done"
      FROM "Section" s JOIN "Lecture" l ON l."sectionId" = s."id"
      LEFT JOIN "LectureProgress" p ON p."lectureId" = l."id" AND p."userId" = ${user.id}
      WHERE s."courseId" = ${courseId}`;
    const progressPct = total ? Math.round((1000 * done) / total) / 10 : 0;
    const courseDoneAt = enrollment.completedAt ?? (total > 0 && done >= total ? new Date() : null);
    await prisma.enrollment.update({ where: { id: enrollment.id }, data: { ...(opened ? { lastLectureId: lectureId } : {}), progressPct, completedAt: courseDoneAt } });
    // Completing the whole course for the first time earns its certificate, sent by email (FR-CRT-001).
    if (courseDoneAt && !enrollment.completedAt) {
      await this.certificates.issue(enrollment.id, { email: true });
      await this.certificates.issuePaths(user.id, { email: true }); // it may be the last of a learning path (FR-CRT-004)
    }
    if (page.newlyDone) track('lecture_completed', user.id, { course: courseId, lecture: lectureId });
    if (courseDoneAt && !enrollment.completedAt) track('course_completed', user.id, { course: courseId });
    if (page.newlyDone) await this.achievements.award(user.id); // FR-COM-005
    return { progressPct: Math.round(progressPct), pageCompleted: page.done, completedAt: courseDoneAt?.toISOString() ?? null };
  }

  /** The learner's courses, most recently used first. */
  /** What each lecture of the course teaches, written by AI (FR-ADV-002), unless its instructor hid it. */
  async summaries(courseId: string): Promise<Record<string, LectureSummary>> {
    const rows = await prisma.studyAid.findMany({ where: { courseId, kind: 'SUMMARY', status: 'APPROVED' }, select: { pageId: true, data: true } });
    return Object.fromEntries(rows.map((r) => [r.pageId, r.data as unknown as LectureSummary]));
  }

  /** My learning's courses, or with `archived` the ones the learner archived (FR-DSH-005), last archived first. */
  async myCourses(user: SessionUser, archived = false): Promise<MyCourse[]> {
    await this.certificates.issueMissing(user.id);
    const subscribed = await isSubscribed(user.id);
    const enrollments = await prisma.enrollment.findMany({
      // Unpublished courses stay here for those enrolled in them.
      where: { userId: user.id, archivedAt: archived ? { not: null } : null, course: { status: { in: ['PUBLISHED', 'UNPUBLISHED'] } } },
      select: {
        createdAt: true,
        archivedAt: true,
        progressPct: true,
        completedAt: true,
        lastLectureId: true,
        viaSubscription: true,
        certificate: { select: { verifyCode: true } },
        course: { select: { id: true, priceMinor: true, slug: true, title: true, subtitle: true, thumbnailUrl: true, status: true, contentPath: true, category: { select: { slug: true, name: true } } } },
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
        const labs = this.player.checkPageIds(course.contentPath);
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
          labsToSolve: lectures.filter((l) => labs.has(l.pageId) && !completed.has(l.id)).length,
          resumePageId: resume?.pageId ?? null,
          resumePageTitle: resume?.title ?? null,
          enrolledAt: e.createdAt.toISOString(),
          lastActiveAt: lastActive?.toISOString() ?? null,
          completedAt: e.completedAt?.toISOString() ?? null,
          certificateCode: e.certificate?.verifyCode ?? null,
          access: !e.viaSubscription || course.priceMinor === 0 ? 'own' : subscribed ? 'subscription' : 'ended',
          archivedAt: e.archivedAt?.toISOString() ?? null,
        };
      }),
    );
    const at = (c: MyCourse) => Date.parse((archived ? c.archivedAt : null) ?? c.lastActiveAt ?? c.enrolledAt);
    return list.sort((a, b) => at(b) - at(a) || a.title.localeCompare(b.title));
  }

  /**
   * Archive a course the learner is enrolled in, or move it back (FR-DSH-005). An archived course keeps its progress
   * and certificate and still opens in the player; it only leaves My learning's main list. Archiving twice keeps the
   * first date. Enrolling or buying again moves it back too.
   */
  async archive(user: SessionUser, slug: string, on: boolean): Promise<ArchiveState> {
    const enrollment = await prisma.enrollment.findFirst({
      where: { userId: user.id, course: { slug, status: { in: ['PUBLISHED', 'UNPUBLISHED'] } } },
      select: { id: true, archivedAt: true },
    });
    if (!enrollment) throw new ForbiddenException({ code: 'NOT_ENROLLED', message: 'You aren’t enrolled in this course.' });
    if (on !== !!enrollment.archivedAt)
      await prisma.enrollment.update({ where: { id: enrollment.id }, data: { archivedAt: on ? new Date() : null } });
    const archivedCount = await this.archivedCount(user);
    return { archived: on, archivedCount };
  }

  /** How many of the learner's courses are archived. */
  async archivedCount(user: SessionUser): Promise<number> {
    return prisma.enrollment.count({ where: { userId: user.id, archivedAt: { not: null }, course: { status: { in: ['PUBLISHED', 'UNPUBLISHED'] } } } });
  }
}
