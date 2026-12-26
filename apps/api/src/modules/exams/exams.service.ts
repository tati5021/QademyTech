import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import {
  checkExamDecision,
  checkQuizAnswers,
  EXAM_FILTER_STATUS,
  EXAM_LIMITS,
  EXAM_PHOTO_FILE,
  examFlags,
  isExamEvent,
  markQuiz,
  QUIZ_LIMITS,
  type ExamDetail,
  type ExamEnd,
  type ExamEventKind,
  type ExamFilter,
  type ExamList,
  type ExamPaper,
  type ExamQuestion,
  type ExamResult,
  type ExamSummary,
  type ExamView,
  type MarkableQuestion,
  type QuizAnswer,
  type SessionUser,
} from '@qademy/shared';
import { AchievementsService } from '../achievements/achievements.service';
import { recordActivity } from '../analytics/activity';
import { openEnrolment } from '../learning/access';
import { LearningService } from '../learning/learning.service';
import { PlayerService } from '../learning/player.service';
import { examPhotoPath, saveExamPhoto } from '../media/media-store';
import { NotificationsService } from '../notifications/notifications.service';

const DAY = 86_400_000;
const notFound = () => new NotFoundException({ code: 'EXAM_NOT_FOUND', message: 'There is no such exam.' });
const fingerprint = (questions: unknown) => createHash('sha256').update(JSON.stringify(questions)).digest('hex');

const summarySelect = {
  id: true,
  status: true,
  startedAt: true,
  endsAt: true,
  submittedAt: true,
  scorePct: true,
  user: { select: { name: true } },
  events: { select: { kind: true, at: true }, orderBy: { at: 'asc' } },
  photosDeletedAt: true,
  _count: { select: { photos: true } },
  lecture: { select: { title: true, section: { select: { course: { select: { slug: true, title: true } } } } } },
} satisfies Prisma.ExamSittingSelect;
type SummaryRow = Prisma.ExamSittingGetPayload<{ select: typeof summarySelect }>;

/** Proctored exams (FR-ADV-005); the rules are in @qademy/shared exams.ts. */
@Injectable()
export class ExamsService {
  constructor(
    private readonly player: PlayerService,
    private readonly learning: LearningService,
    private readonly notifications: NotificationsService,
    private readonly achievements: AchievementsService,
  ) {}

  // ------------------------------------------------------------------------------------------------ learners

  /** The exam on a page of a course the learner is enrolled in, with its questions and answers from the package. */
  private async examAt(user: SessionUser, slug: string, pageId: string) {
    const course = await prisma.course.findFirst({
      where: { slug, status: { in: ['PUBLISHED', 'UNPUBLISHED'] } },
      select: { id: true, slug: true, title: true, contentPath: true, priceMinor: true },
    });
    if (!course) throw notFound();
    const enrolment = await openEnrolment(user.id, course.id);
    if (!enrolment) throw new ForbiddenException({ code: 'NOT_ENROLLED', message: 'Enrol in this course to take its exam.' });
    const lecture = await prisma.lecture.findUnique({
      where: { sourceKey: `${slug}/${pageId}` },
      select: { id: true, title: true, section: { select: { courseId: true } }, quiz: { select: { id: true, passPct: true } } },
    });
    const content = lecture?.section.courseId === course.id && lecture.quiz ? this.player.quizOf(course.contentPath, pageId) : null;
    if (!lecture?.quiz || !content?.proctored || !content.minutes) throw notFound();
    return { course, enrolment, lecture, quiz: lecture.quiz, content, minutes: content.minutes, questions: content.questions as MarkableQuestion[] };
  }

  /** An exam nobody handed in ends once its time and the grace for a slow connection have passed: it scores 0. */
  private async closeForgotten(where: Prisma.ExamSittingWhereInput): Promise<void> {
    await prisma.examSitting.updateMany({
      where: { ...where, status: 'OPEN', endsAt: { lt: new Date(Date.now() - QUIZ_LIMITS.graceSeconds * 1000) } },
      data: { status: 'FAILED', scorePct: 0, endedBy: 'time' },
    });
  }

  async view(user: SessionUser, slug: string, pageId: string): Promise<ExamView> {
    const { course, lecture, quiz, content, minutes, questions } = await this.examAt(user, slug, pageId);
    await this.closeForgotten({ userId: user.id, lectureId: lecture.id });
    const tries = await prisma.examSitting.findMany({ where: { userId: user.id, lectureId: lecture.id }, orderBy: { startedAt: 'desc' }, take: 20 });
    const today = tries.filter((t) => t.startedAt.getTime() > Date.now() - DAY).length;
    const open = tries.some((t) => t.status === 'OPEN');
    return {
      course: { slug: course.slug, title: course.title },
      pageId,
      title: lecture.title,
      introHtml: content.intro ?? null,
      questions: questions.length,
      minutes,
      passPct: quiz.passPct,
      open,
      blocked: tries.some((t) => t.status === 'ACCEPTED') ? 'accepted' : tries.some((t) => t.status === 'REVIEW') ? 'review' : !open && today >= EXAM_LIMITS.startsPerDay ? 'limit' : null,
      tries: tries.map((t) => ({ id: t.id, status: t.status, startedAt: t.startedAt.toISOString(), scorePct: t.scorePct, endedBy: t.endedBy as ExamEnd | null, note: t.note })),
    };
  }

  /** Start an exam, or carry on with the one that is open: its time goes on from when it was started. */
  async start(user: SessionUser, slug: string, pageId: string, consent: unknown): Promise<ExamPaper> {
    if (consent !== true) throw new BadRequestException({ code: 'NO_CONSENT', message: 'Agree to the camera photos to take this exam.' });
    const { course, enrolment, lecture, minutes, questions } = await this.examAt(user, slug, pageId);
    const paper = fingerprint(questions);
    await this.closeForgotten({ userId: user.id, lectureId: lecture.id });
    const sitting = await prisma.$transaction(async (tx) => {
      // Two windows starting at once would each make an exam: one learner starts one at a time.
      await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${user.id} FOR UPDATE`;
      const tries = await tx.examSitting.findMany({ where: { userId: user.id, lectureId: lecture.id }, orderBy: { startedAt: 'desc' }, include: { events: { where: { kind: 'left' } } } });
      if (tries.some((t) => t.status === 'ACCEPTED')) throw new ConflictException({ code: 'EXAM_ACCEPTED', message: 'You have already passed this exam.' });
      if (tries.some((t) => t.status === 'REVIEW')) throw new ConflictException({ code: 'EXAM_IN_REVIEW', message: 'You passed this exam. The instructor is reviewing it.' });
      const open = tries.find((t) => t.status === 'OPEN');
      if (open) {
        if (open.paper !== paper) {
          await tx.examSitting.delete({ where: { id: open.id } }); // the course changed under it: this try doesn't count
        } else if (open.endsAt.getTime() <= Date.now()) {
          throw new ConflictException({ code: 'EXAM_OVER', message: 'This exam has ended.' });
        } else {
          await tx.examEvent.create({ data: { sittingId: open.id, kind: 'reloaded' } });
          return { ...open, left: open.events.length };
        }
      }
      if (tries.filter((t) => t !== open && t.startedAt.getTime() > Date.now() - DAY).length >= EXAM_LIMITS.startsPerDay)
        throw new ConflictException({ code: 'EXAM_LIMIT', message: `You can take this exam ${EXAM_LIMITS.startsPerDay} times in 24 hours. Try again tomorrow.` });
      const now = new Date();
      return { ...(await tx.examSitting.create({ data: { userId: user.id, lectureId: lecture.id, paper, startedAt: now, endsAt: new Date(now.getTime() + minutes * 60_000) } })), left: 0 };
    });
    if (await recordActivity(user.id, course.id, enrolment.viaSubscription && course.priceMinor > 0)) await this.achievements.award(user.id);
    // The package's own pictures, at the address the player serves them from.
    const placed = (html: unknown) => String(html ?? '').replace(/(\ssrc=")(?![a-z]+:|\/)/gi, `$1/learn-player/${slug}/`);
    return {
      id: sitting.id,
      endsAt: sitting.endsAt.toISOString(),
      now: new Date().toISOString(),
      leavesLeft: Math.max(0, EXAM_LIMITS.leaves - sitting.left),
      questions: questions.map(
        (q): ExamQuestion => ({
          q: placed(q.q),
          options: Array.isArray(q.options) ? q.options.map(placed) : [],
          typed: !!q.typed,
          choose: q.typed ? 0 : Array.isArray(q.answer) ? q.answer.length : 1,
        }),
      ),
    };
  }

  /** The learner's own exam while it can still be reported on: until its time and the grace are over. */
  private async mine(user: SessionUser, id: string) {
    const sitting = await prisma.examSitting.findFirst({ where: { id, userId: user.id } });
    if (!sitting) throw notFound();
    if (sitting.status !== 'OPEN') throw new ConflictException({ code: 'EXAM_OVER', message: 'This exam has ended.' });
    return sitting;
  }

  /** Something that happened during the exam. Leaving it once too often ends its time now: the page then hands it in. */
  async event(user: SessionUser, id: string, kind: unknown): Promise<{ leavesLeft: number }> {
    if (!isExamEvent(kind)) throw new BadRequestException({ code: 'UNKNOWN_EVENT', message: 'There is no such event.' });
    await this.mine(user, id);
    if ((await prisma.examEvent.count({ where: { sittingId: id } })) < EXAM_LIMITS.events || kind === 'left') await prisma.examEvent.create({ data: { sittingId: id, kind } });
    const left = await prisma.examEvent.count({ where: { sittingId: id, kind: 'left' } });
    if (kind === 'left' && left >= EXAM_LIMITS.leaves) {
      await prisma.examSitting.updateMany({ where: { id, status: 'OPEN', endsAt: { gt: new Date() } }, data: { endsAt: new Date(), endedBy: 'leaving' } });
    }
    return { leavesLeft: Math.max(0, EXAM_LIMITS.leaves - left) };
  }

  async photo(user: SessionUser, id: string, data: Buffer | undefined): Promise<{ ok: true }> {
    const sitting = await this.mine(user, id);
    // A JPEG's first bytes and last ones: a picture cut short is no use to the reviewer.
    if (!data || data.length < 100 || data.readUIntBE(0, 3) !== 0xffd8ff) throw new BadRequestException({ code: 'NOT_A_PHOTO', message: 'Send a JPEG photo.' });
    const [last, taken] = await Promise.all([
      prisma.examPhoto.findFirst({ where: { sittingId: id }, orderBy: { at: 'desc' }, select: { at: true } }),
      prisma.examPhoto.count({ where: { sittingId: id } }),
    ]);
    // Reloading takes a photo at once, so a few come sooner than planned; more than twice the plan is not kept.
    const most = 2 * (Math.ceil((sitting.endsAt.getTime() - sitting.startedAt.getTime()) / 1000 / EXAM_LIMITS.photoEvery) + 2);
    if (taken >= most || (last && Date.now() - last.at.getTime() < 1000)) return { ok: true };
    const file = await saveExamPhoto(data);
    await prisma.examPhoto.create({ data: { sittingId: id, file } });
    return { ok: true };
  }

  /** Mark the exam. A pass waits for the instructor; the right answers are not sent, so the exam stays usable. */
  async submit(user: SessionUser, id: string, answers: unknown): Promise<ExamResult> {
    const sitting = await this.mine(user, id);
    const lecture = await prisma.lecture.findUniqueOrThrow({
      where: { id: sitting.lectureId },
      select: { title: true, sourceKey: true, quiz: { select: { passPct: true } }, section: { select: { course: { select: { slug: true, title: true, contentPath: true, instructorId: true } } } } },
    });
    const course = lecture.section.course;
    const content = this.player.quizOf(course.contentPath, (lecture.sourceKey ?? '').slice(course.slug.length + 1));
    const questions = (content?.questions ?? []) as MarkableQuestion[];
    if (!lecture.quiz || !content?.proctored || fingerprint(questions) !== sitting.paper) {
      await prisma.examSitting.deleteMany({ where: { id, status: 'OPEN', photos: { none: {} } } });
      throw new ConflictException({ code: 'EXAM_CHANGED', message: 'This exam was changed while you were taking it, so it can’t be marked. Start it again: this try doesn’t count.' });
    }
    const problem = checkQuizAnswers(questions, answers);
    if (problem) throw new BadRequestException({ code: 'INVALID_ANSWERS', message: problem });
    const now = new Date();
    const over = now.getTime() - sitting.endsAt.getTime();
    const late = over > QUIZ_LIMITS.graceSeconds * 1000;
    const endedBy: ExamEnd = sitting.endedBy === 'leaving' ? 'leaving' : over >= -1000 ? 'time' : 'learner';
    const marked = markQuiz(questions, answers as QuizAnswer[]);
    const scorePct = late ? 0 : marked.pct;
    const passPct = lecture.quiz.passPct;
    const status = scorePct >= passPct ? 'REVIEW' : 'FAILED';
    const done = await prisma.examSitting.updateMany({
      where: { id, status: 'OPEN' },
      data: { status, submittedAt: now, endedBy, scorePct, correct: marked.correct, total: marked.total, answers: { given: answers as Prisma.InputJsonValue, right: marked.right, late } },
    });
    if (!done.count) throw new ConflictException({ code: 'EXAM_OVER', message: 'This exam has ended.' });
    if (status === 'REVIEW') {
      await this.notifications.notify('assignment-submissions', 'exam.submitted', [
        { userId: course.instructorId, title: `${user.name} passed “${lecture.title}”`, body: `In “${course.title}”, with ${scorePct}%. Look at the photos and accept the exam, so it counts.`, link: `/instructor/exams/${id}` },
      ]);
    }
    return { status, scorePct, passPct, correct: marked.correct, total: marked.total, late, endedBy };
  }

  async photoPath(user: SessionUser, file: string): Promise<string> {
    const photo = EXAM_PHOTO_FILE.test(file)
      ? await prisma.examPhoto.findUnique({ where: { file }, select: { sitting: { select: { userId: true, lecture: { select: { section: { select: { course: { select: { instructorId: true } } } } } } } } } })
      : null;
    const path = examPhotoPath(file);
    if (!photo || (photo.sitting.userId !== user.id && photo.sitting.lecture.section.course.instructorId !== user.id) || !existsSync(path)) {
      throw new NotFoundException({ code: 'PHOTO_NOT_FOUND', message: 'There is no such photo.' });
    }
    return path;
  }

  // ------------------------------------------------------------------------------------------------ the instructor

  private summary(r: SummaryRow): ExamSummary {
    const end = r.submittedAt && r.submittedAt < r.endsAt ? r.submittedAt : r.endsAt;
    const seconds = (end.getTime() - r.startedAt.getTime()) / 1000;
    return {
      id: r.id,
      learner: r.user.name,
      course: r.lecture.section.course,
      title: r.lecture.title,
      status: r.status,
      startedAt: r.startedAt.toISOString(),
      scorePct: r.scorePct,
      // Once the photos were deleted, their number says nothing.
      flags: examFlags({ events: r.events, photos: r.photosDeletedAt ? Infinity : r._count.photos, seconds }),
    };
  }

  async list(user: SessionUser, filter: ExamFilter, cursor?: string): Promise<ExamList> {
    const mine: Prisma.ExamSittingWhereInput = { lecture: { section: { course: { instructorId: user.id } } } };
    await this.closeForgotten(mine);
    const [rows, grouped] = await Promise.all([
      prisma.examSitting.findMany({
        where: { ...mine, status: EXAM_FILTER_STATUS[filter] },
        select: summarySelect,
        orderBy: filter === 'review' ? [{ startedAt: 'asc' }, { id: 'asc' }] : [{ startedAt: 'desc' }, { id: 'desc' }],
        take: EXAM_LIMITS.pageSize + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      }),
      prisma.examSitting.groupBy({ by: ['status'], where: mine, _count: { _all: true } }),
    ]);
    const count = (f: ExamFilter) => grouped.find((g) => g.status === EXAM_FILTER_STATUS[f])?._count._all ?? 0;
    const page = rows.slice(0, EXAM_LIMITS.pageSize);
    return {
      exams: page.map((r) => this.summary(r)),
      counts: { review: count('review'), accepted: count('accepted'), rejected: count('rejected'), failed: count('failed') },
      nextCursor: rows.length > page.length ? page.at(-1)!.id : null,
    };
  }

  async detail(user: SessionUser, id: string): Promise<ExamDetail> {
    const r = await prisma.examSitting.findFirst({
      where: { id, status: { not: 'OPEN' }, lecture: { section: { course: { instructorId: user.id } } } },
      select: { ...summarySelect, endedBy: true, correct: true, total: true, note: true, reviewedAt: true, photos: { select: { file: true, at: true }, orderBy: { at: 'asc' } }, lecture: { select: { ...summarySelect.lecture.select, quiz: { select: { passPct: true } } } } },
    });
    if (!r) throw notFound();
    return {
      ...this.summary(r),
      endedAt: (r.submittedAt ?? r.endsAt).toISOString(),
      endedBy: r.endedBy as ExamEnd | null,
      passPct: r.lecture.quiz?.passPct ?? 0,
      correct: r.correct,
      total: r.total,
      events: r.events.map((e) => ({ kind: e.kind as ExamEventKind, at: e.at.toISOString() })),
      photos: r.photos.map((p) => ({ file: p.file, at: p.at.toISOString() })),
      photosDeleted: !!r.photosDeletedAt,
      note: r.note,
      reviewedAt: r.reviewedAt?.toISOString() ?? null,
    };
  }

  /** Accepting an exam records its score and completes the page; otherwise the learner is told why and can take it again. */
  async decide(user: SessionUser, id: string, body: unknown): Promise<ExamDetail> {
    const d = await this.detail(user, id);
    const checked = checkExamDecision(body);
    if (!checked.ok) throw new BadRequestException({ code: 'BAD_DECISION', message: checked.message });
    const claimed = await prisma.examSitting.updateMany({
      where: { id, status: 'REVIEW' },
      data: { status: checked.accept ? 'ACCEPTED' : 'REJECTED', note: checked.note, reviewedAt: new Date(), reviewedById: user.id },
    });
    if (!claimed.count) throw new ConflictException({ code: 'EXAM_REVIEWED', message: 'This exam has already been reviewed, or was not passed.' });
    const s = await prisma.examSitting.findUniqueOrThrow({ where: { id }, select: { userId: true, lectureId: true, scorePct: true, answers: true, lecture: { select: { sourceKey: true, quiz: { select: { id: true } } } } } });
    if (checked.accept) {
      if (s.lecture.quiz) await prisma.quizAttempt.create({ data: { quizId: s.lecture.quiz.id, userId: s.userId, scorePct: s.scorePct ?? 0, answers: { source: 'exam', exam: id } } });
      await this.learning.completePage(s.userId, s.lectureId);
    }
    const pageId = (s.lecture.sourceKey ?? '').slice(d.course.slug.length + 1);
    await this.notifications.notify('assignment-results', checked.accept ? 'exam.accepted' : 'exam.rejected', [
      {
        userId: s.userId,
        title: checked.accept ? `Your exam “${d.title}” is accepted` : `Your exam “${d.title}” was not accepted`,
        body: checked.accept
          ? `You passed with ${d.scorePct}%, in “${d.course.title}”.${checked.note ? `\n\n${checked.note}` : ''}`
          : `The instructor of “${d.course.title}” reviewed it:\n\n${checked.note}\n\nYou can take the exam again.`,
        link: `/learn/${d.course.slug}/exam/${encodeURIComponent(pageId)}`,
      },
    ]);
    return this.detail(user, id);
  }
}
