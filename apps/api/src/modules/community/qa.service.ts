import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import { openEnrolment } from '../learning/access';
import {
  checkAnswer,
  checkQuestion,
  QA_LIMITS,
  reviewerName,
  type QaAnswer,
  type QaAuthor,
  type QaInbox,
  type QaInboxDetail,
  type QaInboxFilter,
  type QaInboxQuestion,
  type QaQuestion,
  type QaQuestionList,
  type QaQuestionSummary,
  type QaSort,
  type SessionUser,
} from '@qademy/shared';
import { AchievementsService } from '../achievements/achievements.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ModerationService } from './moderation.service';

/** A lecture's page id inside its course: its source key without the "<course slug>/" prefix, or its own id. */
const pageIdOf = (lecture: { id: string; sourceKey: string | null }, slug: string) =>
  lecture.sourceKey?.startsWith(`${slug}/`) ? lecture.sourceKey.slice(slug.length + 1) : lecture.id;

const authorSelect = { select: { name: true, avatarUrl: true, deletedAt: true } } as const;

const questionSelect = {
  id: true,
  userId: true,
  title: true,
  body: true,
  upvotes: true,
  createdAt: true,
  editedAt: true,
  user: authorSelect,
  lecture: { select: { id: true, sourceKey: true, title: true } },
  _count: { select: { answers: { where: { hiddenAt: null } } } },
} satisfies Prisma.QuestionSelect;
type QuestionRow = Prisma.QuestionGetPayload<{ select: typeof questionSelect }>;

const answerSelect = {
  id: true,
  userId: true,
  body: true,
  upvotes: true,
  isAccepted: true,
  createdAt: true,
  editedAt: true,
  user: authorSelect,
} satisfies Prisma.AnswerSelect;
type AnswerRow = Prisma.AnswerGetPayload<{ select: typeof answerSelect }>;

/** The course as Q&A needs it, and what the person reading may do in it. */
interface Access {
  course: { id: string; slug: string; title: string; instructorId: string };
  user: SessionUser;
  /** Enrolled learners ask; enrolled learners and the instructor answer and vote; reviewers only read. */
  role: 'learner' | 'instructor' | 'staff';
}

const notFound = () =>
  new NotFoundException({ code: 'QUESTION_NOT_FOUND', message: 'This question is no longer here.' });
const answerNotFound = () =>
  new NotFoundException({ code: 'ANSWER_NOT_FOUND', message: 'This answer is no longer here.' });

/**
 * Lecture Q&A (FR-COM-001). Learners enrolled in a course ask questions on its pages; other enrolled learners and the
 * course's instructor answer them; each of them upvotes questions and answers, once each and never their own. Authors
 * change or delete what they wrote, except that a question others have answered can't be deleted. Course reviewers
 * (admins and content moderators) can read it all. Questions and answers hidden by a moderator (hiddenAt) are left out.
 * The asker is told of each new answer, as they choose (FR-NOT-007).
 *
 * The instructor (FR-INS-013) marks one answer to each question as accepted, and its author is told; Instructor › Q&A
 * lists the questions on all their courses, those waiting for them first (inbox), and they are told of new questions.
 */
@Injectable()
export class QaService {
  private readonly logger = new Logger(QaService.name);

  constructor(
    private readonly notifications: NotificationsService,
    private readonly moderation: ModerationService,
    private readonly achievements: AchievementsService,
  ) {}

  // ------------------------------------------------------------------------------------------------ access

  /** The course (published, or unpublished for those enrolled), and the person's part in it; 401, 403 or 404 otherwise. */
  private async access(user: SessionUser | null, slug: string): Promise<Access> {
    if (!user)
      throw new UnauthorizedException({ code: 'NOT_SIGNED_IN', message: 'Log in to see the questions on this course.' });
    const course = await prisma.course.findFirst({
      where: { slug, status: { in: ['PUBLISHED', 'UNPUBLISHED'] } },
      select: { id: true, slug: true, title: true, instructorId: true, status: true },
    });
    if (!course) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no course at this address.' });
    const enrolled = await openEnrolment(user.id, course.id);
    const role: Access['role'] | null =
      course.instructorId === user.id
        ? 'instructor'
        : enrolled
          ? 'learner'
          : user.canReview && course.status === 'PUBLISHED'
            ? 'staff'
            : null;
    if (!role) {
      if (course.status !== 'PUBLISHED')
        throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no course at this address.' });
      throw new ForbiddenException({ code: 'NOT_ENROLLED', message: 'Enrol in this course to see its questions and ask your own.' });
    }
    return { course, user, role };
  }

  /** Answering and voting: enrolled learners and the instructor. */
  private takePart(a: Access) {
    if (a.role === 'staff')
      throw new ForbiddenException({ code: 'NOT_ENROLLED', message: 'Only learners enrolled in this course and its instructor take part in its Q&A.' });
  }

  /** A page of the course, by its page id; 404 when the course has no such page. */
  private async lecture(a: Access, pageId: unknown) {
    if (typeof pageId !== 'string' || !/^[A-Za-z0-9_-]{1,120}$/.test(pageId))
      throw new BadRequestException({ code: 'BAD_PAGE', message: 'Say which page of the course the question is about.' });
    const lecture = await prisma.lecture.findFirst({
      where: { section: { courseId: a.course.id }, OR: [{ sourceKey: `${a.course.slug}/${pageId}` }, { id: pageId }] },
      select: { id: true, sourceKey: true, title: true },
    });
    if (!lecture) throw new NotFoundException({ code: 'PAGE_NOT_FOUND', message: 'This course has no such page.' });
    return lecture;
  }

  /** A visible question of the course. */
  private async question(a: Access, id: string) {
    const q = await prisma.question.findFirst({
      where: { id, hiddenAt: null, lecture: { section: { courseId: a.course.id } } },
      select: { id: true, userId: true, title: true, lecture: { select: { id: true, sourceKey: true } } },
    });
    if (!q) throw notFound();
    return q;
  }

  /** A visible answer to a visible question of the course. */
  private async answer(a: Access, id: string) {
    const ans = await prisma.answer.findFirst({
      where: { id, hiddenAt: null, question: { hiddenAt: null, lecture: { section: { courseId: a.course.id } } } },
      select: { id: true, userId: true, questionId: true },
    });
    if (!ans) throw answerNotFound();
    return ans;
  }

  /**
   * Report a question or answer as inappropriate (FR-COM-006): learners enrolled in the course and its instructor, once
   * each, never their own. Moderators act on reports in Admin › Reported content (FR-ADM-005).
   */
  async report(user: SessionUser | null, slug: string, type: 'question' | 'answer', id: string, body: unknown) {
    const a = await this.access(user, slug);
    this.takePart(a);
    const post = type === 'question' ? await this.question(a, id) : await this.answer(a, id);
    return this.moderation.file(a.user, type, post.id, post.userId, body);
  }

  private own(a: Access, authorId: string, what: 'question' | 'answer') {
    if (authorId !== a.user.id)
      throw new ForbiddenException({ code: 'NOT_YOURS', message: `You can only change your own ${what}.` });
  }

  // ------------------------------------------------------------------------------------------------ shaping

  private author(a: Access, userId: string, user: { name: string; avatarUrl: string | null; deletedAt: Date | null }): QaAuthor {
    if (user.deletedAt) return { name: 'Deleted user', avatarUrl: null, instructor: false };
    return { name: reviewerName(user.name), avatarUrl: user.avatarUrl, instructor: userId === a.course.instructorId };
  }

  private async summaries(a: Access, rows: QuestionRow[]): Promise<QaQuestionSummary[]> {
    const ids = rows.map((r) => r.id);
    const [votes, taught, accepted] = await Promise.all([
      prisma.qaVote.findMany({ where: { userId: a.user.id, questionId: { in: ids } }, select: { questionId: true } }),
      prisma.answer.findMany({
        where: { questionId: { in: ids }, userId: a.course.instructorId, hiddenAt: null },
        select: { questionId: true },
        distinct: ['questionId'],
      }),
      prisma.answer.findMany({ where: { questionId: { in: ids }, isAccepted: true, hiddenAt: null }, select: { questionId: true } }),
    ]);
    const voted = new Set(votes.map((v) => v.questionId));
    const answeredByInstructor = new Set(taught.map((t) => t.questionId));
    const withAccepted = new Set(accepted.map((t) => t.questionId));
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body,
      upvotes: r.upvotes,
      answerCount: r._count.answers,
      instructorAnswered: answeredByInstructor.has(r.id),
      hasAccepted: withAccepted.has(r.id),
      createdAt: r.createdAt.toISOString(),
      editedAt: r.editedAt?.toISOString() ?? null,
      author: this.author(a, r.userId, r.user),
      page: { pageId: pageIdOf(r.lecture, a.course.slug), title: r.lecture.title },
      own: r.userId === a.user.id,
      voted: voted.has(r.id),
    }));
  }

  private answers(a: Access, rows: AnswerRow[], voted: Set<string | null>): QaAnswer[] {
    return rows.map((r) => ({
      id: r.id,
      body: r.body,
      upvotes: r.upvotes,
      accepted: r.isAccepted,
      createdAt: r.createdAt.toISOString(),
      editedAt: r.editedAt?.toISOString() ?? null,
      author: this.author(a, r.userId, r.user),
      own: r.userId === a.user.id,
      voted: voted.has(r.id),
    }));
  }

  // ------------------------------------------------------------------------------------------------ reading

  /**
   * Questions on one page of the course (pageId) or on all of it, most upvoted or newest first, 20 at a time,
   * optionally only those whose title or details contain `search`.
   */
  async list(
    user: SessionUser | null,
    slug: string,
    opts: { pageId?: string; sort: QaSort; search?: string; cursor?: string },
  ): Promise<QaQuestionList> {
    const a = await this.access(user, slug);
    const lecture = opts.pageId ? await this.lecture(a, opts.pageId) : null;
    const search = (opts.search ?? '').trim().slice(0, QA_LIMITS.search);
    const where: Prisma.QuestionWhereInput = {
      hiddenAt: null,
      lecture: lecture ? { id: lecture.id } : { section: { courseId: a.course.id } },
      ...(search
        ? { OR: [{ title: { contains: search, mode: 'insensitive' } }, { body: { contains: search, mode: 'insensitive' } }] }
        : {}),
    };
    const orderBy: Prisma.QuestionOrderByWithRelationInput[] =
      opts.sort === 'new' ? [{ createdAt: 'desc' }, { id: 'desc' }] : [{ upvotes: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }];
    let cursor = opts.cursor;
    if (cursor && !(await prisma.question.count({ where: { ...where, id: cursor } }))) cursor = undefined;
    const [rows, total] = await Promise.all([
      prisma.question.findMany({
        where,
        select: questionSelect,
        orderBy,
        take: QA_LIMITS.pageSize + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      }),
      prisma.question.count({ where }),
    ]);
    const more = rows.length > QA_LIMITS.pageSize;
    const page = rows.slice(0, QA_LIMITS.pageSize);
    return {
      questions: await this.summaries(a, page),
      nextCursor: more ? page.at(-1)!.id : null,
      total,
      page: lecture ? { pageId: pageIdOf(lecture, a.course.slug), title: lecture.title } : null,
      canAsk: a.role === 'learner',
      askBlocker: a.role === 'instructor' ? 'own-course' : null,
    };
  }

  /** One question with its answers, most upvoted first, then oldest first. */
  async get(user: SessionUser | null, slug: string, id: string): Promise<QaQuestion> {
    return this.read(await this.access(user, slug), id);
  }

  private async read(a: Access, id: string): Promise<QaQuestion> {
    const row = await prisma.question.findFirst({
      where: { id, hiddenAt: null, lecture: { section: { courseId: a.course.id } } },
      select: questionSelect,
    });
    if (!row) throw notFound();
    const [answers, votes, othersAnswered] = await Promise.all([
      prisma.answer.findMany({
        where: { questionId: id, hiddenAt: null },
        select: answerSelect,
        orderBy: [{ isAccepted: 'desc' }, { upvotes: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
      }),
      prisma.qaVote.findMany({
        where: { userId: a.user.id, OR: [{ questionId: id }, { answer: { questionId: id } }] },
        select: { questionId: true, answerId: true },
      }),
      prisma.answer.count({ where: { questionId: id, userId: { not: row.userId } } }),
    ]);
    const [summary] = await this.summaries(a, [row]);
    return {
      ...summary!,
      answers: this.answers(a, answers, new Set(votes.map((v) => v.answerId))),
      canDelete: row.userId === a.user.id && othersAnswered === 0,
      canAccept: a.role === 'instructor',
    };
  }

  // ------------------------------------------------------------------------------------------------ writing

  /** An enrolled learner asks a question on a page of the course. */
  async ask(user: SessionUser | null, slug: string, body: unknown): Promise<QaQuestion> {
    const a = await this.access(user, slug);
    if (a.role === 'instructor')
      throw new ForbiddenException({ code: 'OWN_COURSE', message: 'You teach this course: answer questions here rather than ask them.' });
    this.takePart(a);
    const lecture = await this.lecture(a, (body as { pageId?: unknown } | null)?.pageId);
    const checked = checkQuestion(body);
    if (!checked.ok) throw new BadRequestException({ code: 'BAD_QUESTION', message: checked.message });
    const q = await prisma.question.create({
      data: { lectureId: lecture.id, userId: a.user.id, title: checked.title, body: checked.body },
      select: { id: true },
    });
    this.logger.log(`${a.user.id} asked ${q.id} on ${a.course.slug}`);
    // The instructor is told, to answer it (FR-INS-013).
    await this.notifications.notify('qa-questions', 'qa.question', [
      {
        userId: a.course.instructorId,
        title: `New question in “${a.course.title}”`,
        body: `${reviewerName(a.user.name)} asked on “${lecture.title}”:\n\n${checked.title}${checked.body ? `\n\n${checked.body.slice(0, 500)}${checked.body.length > 500 ? '…' : ''}` : ''}`,
        link: `/instructor/questions/${q.id}`,
      },
    ]);
    return this.read(a, q.id);
  }

  /** The author changes their question. */
  async editQuestion(user: SessionUser | null, slug: string, id: string, body: unknown): Promise<QaQuestion> {
    const a = await this.access(user, slug);
    const q = await this.question(a, id);
    this.own(a, q.userId, 'question');
    const checked = checkQuestion(body);
    if (!checked.ok) throw new BadRequestException({ code: 'BAD_QUESTION', message: checked.message });
    await prisma.question.update({ where: { id }, data: { title: checked.title, body: checked.body, editedAt: new Date() } });
    return this.read(a, id);
  }

  /** The author deletes their question, unless someone else has answered it. */
  async deleteQuestion(user: SessionUser | null, slug: string, id: string): Promise<{ deleted: true }> {
    const a = await this.access(user, slug);
    const q = await this.question(a, id);
    this.own(a, q.userId, 'question');
    if (await prisma.answer.count({ where: { questionId: id, userId: { not: a.user.id } } }))
      throw new ConflictException({
        code: 'QUESTION_HAS_ANSWERS',
        message: 'Others have answered this question, so it stays for them; you can still change it.',
      });
    await prisma.question.delete({ where: { id } });
    return { deleted: true };
  }

  /** An enrolled learner or the instructor answers a question; its author is told. */
  async reply(user: SessionUser | null, slug: string, id: string, body: unknown): Promise<QaQuestion> {
    const a = await this.access(user, slug);
    this.takePart(a);
    const q = await this.question(a, id);
    const checked = checkAnswer(body);
    if (!checked.ok) throw new BadRequestException({ code: 'BAD_ANSWER', message: checked.message });
    await prisma.answer.create({ data: { questionId: id, userId: a.user.id, body: checked.body } });
    if (q.userId !== a.user.id) {
      const who = reviewerName(a.user.name) + (a.role === 'instructor' ? ', the instructor,' : '');
      const pageId = pageIdOf(q.lecture, a.course.slug);
      await this.notifications.notify('qa-replies', 'qa.answer', [
        {
          userId: q.userId,
          title: `New answer to your question “${q.title.length > 80 ? `${q.title.slice(0, 80)}…` : q.title}”`,
          body: `${who} answered your question in “${a.course.title}”:\n\n${checked.body.slice(0, 500)}${checked.body.length > 500 ? '…' : ''}`,
          link: `/learn/${a.course.slug}?page=${encodeURIComponent(pageId)}&question=${encodeURIComponent(q.id)}`,
        },
      ]);
    }
    return this.read(a, id);
  }

  /** The author changes their answer. */
  async editAnswer(user: SessionUser | null, slug: string, id: string, body: unknown): Promise<QaQuestion> {
    const a = await this.access(user, slug);
    const ans = await this.answer(a, id);
    this.own(a, ans.userId, 'answer');
    const checked = checkAnswer(body);
    if (!checked.ok) throw new BadRequestException({ code: 'BAD_ANSWER', message: checked.message });
    await prisma.answer.update({ where: { id }, data: { body: checked.body, editedAt: new Date() } });
    return this.read(a, ans.questionId);
  }

  /** The author deletes their answer. */
  async deleteAnswer(user: SessionUser | null, slug: string, id: string): Promise<QaQuestion> {
    const a = await this.access(user, slug);
    const ans = await this.answer(a, id);
    this.own(a, ans.userId, 'answer');
    await prisma.answer.delete({ where: { id } });
    return this.read(a, ans.questionId);
  }

  // ------------------------------------------------------------------------------------------------ accepted answers

  /**
   * The course's instructor marks an answer as the accepted one (on), in place of any other accepted answer to the same
   * question, or takes the mark back (off) (FR-INS-013). The answer's author is told when it is accepted, unless it is
   * the instructor's own.
   */
  async accept(user: SessionUser | null, slug: string, id: string, on: boolean): Promise<QaQuestion> {
    const a = await this.access(user, slug);
    if (a.role !== 'instructor')
      throw new ForbiddenException({ code: 'NOT_INSTRUCTOR', message: 'Only the course’s instructor marks the accepted answer.' });
    const ans = await this.answer(a, id);
    const was = await prisma.answer.findUniqueOrThrow({ where: { id }, select: { isAccepted: true } });
    await prisma.$transaction(async (tx) => {
      if (on) await tx.answer.updateMany({ where: { questionId: ans.questionId, isAccepted: true, id: { not: id } }, data: { isAccepted: false } });
      await tx.answer.update({ where: { id }, data: { isAccepted: on } });
    });
    if (on && !was.isAccepted && ans.userId !== a.user.id) {
      const q = await this.question(a, ans.questionId);
      const pageId = pageIdOf(q.lecture, a.course.slug);
      await this.notifications.notify('qa-replies', 'qa.accepted', [
        {
          userId: ans.userId,
          title: 'The instructor accepted your answer',
          body: `${reviewerName(a.user.name)}, the instructor of “${a.course.title}”, marked your answer to “${q.title.length > 80 ? `${q.title.slice(0, 80)}…` : q.title}” as the accepted answer.`,
          link: `/learn/${a.course.slug}?page=${encodeURIComponent(pageId)}&question=${encodeURIComponent(q.id)}`,
        },
      ]);
      await this.achievements.award(ans.userId); // FR-COM-005
    }
    this.logger.log(`${a.user.id} ${on ? 'accepted' : 'unaccepted'} answer ${id} on ${a.course.slug}`);
    return this.read(a, ans.questionId);
  }

  // ------------------------------------------------------------------------------------------------ Instructor › Q&A

  /** Questions on the instructor's courses: what each filter means. */
  private static readonly INBOX: Record<QaInboxFilter, (instructorId: string) => Prisma.QuestionWhereInput> = {
    open: (me) => ({ answers: { none: { hiddenAt: null, OR: [{ userId: me }, { isAccepted: true }] } } }),
    answered: (me) => ({ answers: { some: { hiddenAt: null, OR: [{ userId: me }, { isAccepted: true }] } } }),
    all: () => ({}),
  };

  /**
   * Instructor › Q&A (FR-INS-013): the visible questions on the courses this person teaches, those waiting for them
   * oldest first, the others newest first, optionally on one course; with the count in each filter.
   */
  async inbox(user: SessionUser, opts: { filter: QaInboxFilter; course?: string; cursor?: string }): Promise<QaInbox> {
    const mine: Prisma.QuestionWhereInput = {
      hiddenAt: null,
      lecture: { section: { course: { instructorId: user.id, ...(opts.course ? { slug: opts.course } : {}) } } },
    };
    const where: Prisma.QuestionWhereInput = { AND: [mine, QaService.INBOX[opts.filter](user.id)] };
    const orderBy: Prisma.QuestionOrderByWithRelationInput[] =
      opts.filter === 'open' ? [{ createdAt: 'asc' }, { id: 'asc' }] : [{ createdAt: 'desc' }, { id: 'desc' }];
    let cursor = opts.cursor;
    if (cursor && !(await prisma.question.count({ where: { AND: [where, { id: cursor }] } }))) cursor = undefined;
    const [rows, open, answered, all, courses] = await Promise.all([
      prisma.question.findMany({
        where,
        select: { ...questionSelect, lecture: { select: { id: true, sourceKey: true, title: true, section: { select: { course: { select: { slug: true, title: true, instructorId: true } } } } } } },
        orderBy,
        take: QA_LIMITS.pageSize + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      }),
      prisma.question.count({ where: { AND: [mine, QaService.INBOX.open(user.id)] } }),
      prisma.question.count({ where: { AND: [mine, QaService.INBOX.answered(user.id)] } }),
      prisma.question.count({ where: mine }),
      prisma.course.findMany({
        where: { instructorId: user.id, sections: { some: { lectures: { some: { questions: { some: { hiddenAt: null } } } } } } },
        select: { slug: true, title: true },
        orderBy: { title: 'asc' },
      }),
    ]);
    const more = rows.length > QA_LIMITS.pageSize;
    const page = rows.slice(0, QA_LIMITS.pageSize);
    const ids = page.map((r) => r.id);
    const [taught, accepted] = await Promise.all([
      prisma.answer.findMany({ where: { questionId: { in: ids }, userId: user.id, hiddenAt: null }, select: { questionId: true }, distinct: ['questionId'] }),
      prisma.answer.findMany({ where: { questionId: { in: ids }, isAccepted: true, hiddenAt: null }, select: { questionId: true } }),
    ]);
    const byMe = new Set(taught.map((t) => t.questionId));
    const withAccepted = new Set(accepted.map((t) => t.questionId));
    const questions: QaInboxQuestion[] = page.map((r) => {
      const course = r.lecture.section.course;
      const a = { course: { id: '', slug: course.slug, title: course.title, instructorId: course.instructorId }, user, role: 'instructor' as const };
      return {
        id: r.id,
        title: r.title,
        body: r.body,
        course: { slug: course.slug, title: course.title },
        page: { pageId: pageIdOf(r.lecture, course.slug), title: r.lecture.title },
        author: this.author(a, r.userId, r.user),
        createdAt: r.createdAt.toISOString(),
        upvotes: r.upvotes,
        answerCount: r._count.answers,
        instructorAnswered: byMe.has(r.id),
        hasAccepted: withAccepted.has(r.id),
      };
    });
    return { questions, counts: { open, answered, all }, courses, nextCursor: more ? page.at(-1)!.id : null };
  }

  /** One question on a course this person teaches, with its course, for Instructor › Q&A; 404 otherwise. */
  async inboxQuestion(user: SessionUser, id: string): Promise<QaInboxDetail> {
    const row = await prisma.question.findFirst({
      where: { id, hiddenAt: null, lecture: { section: { course: { instructorId: user.id } } } },
      select: { lecture: { select: { section: { select: { course: { select: { slug: true } } } } } } },
    });
    if (!row) throw new NotFoundException({ code: 'QUESTION_NOT_FOUND', message: 'There is no such question on your courses.' });
    const a = await this.access(user, row.lecture.section.course.slug);
    return { course: { slug: a.course.slug, title: a.course.title }, question: await this.read(a, id) };
  }

  // ------------------------------------------------------------------------------------------------ votes

  /** Upvote a question (on) or take the vote back (off); once per person, never on their own. */
  async voteQuestion(user: SessionUser | null, slug: string, id: string, on: boolean): Promise<{ upvotes: number; voted: boolean }> {
    const a = await this.access(user, slug);
    this.takePart(a);
    const q = await this.question(a, id);
    if (q.userId === a.user.id) throw new ForbiddenException({ code: 'OWN_POST', message: 'You can’t upvote your own question.' });
    await this.vote(a.user.id, { questionId: id }, on);
    const { upvotes } = await prisma.question.findUniqueOrThrow({ where: { id }, select: { upvotes: true } });
    return { upvotes, voted: on };
  }

  /** Upvote an answer (on) or take the vote back (off); once per person, never on their own. */
  async voteAnswer(user: SessionUser | null, slug: string, id: string, on: boolean): Promise<{ upvotes: number; voted: boolean }> {
    const a = await this.access(user, slug);
    this.takePart(a);
    const ans = await this.answer(a, id);
    if (ans.userId === a.user.id) throw new ForbiddenException({ code: 'OWN_POST', message: 'You can’t upvote your own answer.' });
    await this.vote(a.user.id, { answerId: id }, on);
    const { upvotes } = await prisma.answer.findUniqueOrThrow({ where: { id }, select: { upvotes: true } });
    return { upvotes, voted: on };
  }

  /** Add or remove the vote and keep the count equal to the votes, in one transaction; a repeat changes nothing. */
  private async vote(userId: string, target: { questionId: string } | { answerId: string }, on: boolean) {
    const counter = (tx: Prisma.TransactionClient, by: number) =>
      'questionId' in target
        ? tx.question.update({ where: { id: target.questionId }, data: { upvotes: { increment: by } } })
        : tx.answer.update({ where: { id: target.answerId }, data: { upvotes: { increment: by } } });
    const key = 'questionId' in target ? { userId_questionId: { userId, questionId: target.questionId } } : { userId_answerId: { userId, answerId: target.answerId } };
    await prisma
      .$transaction(async (tx) => {
        const had = await tx.qaVote.findUnique({ where: key, select: { id: true } });
        if (on && !had) {
          await tx.qaVote.create({ data: { userId, ...target } });
          await counter(tx, 1);
        } else if (!on && had) {
          await tx.qaVote.delete({ where: { id: had.id } });
          await counter(tx, -1);
        }
      })
      .catch((e: { code?: string }) => {
        if (e.code !== 'P2002') throw e; // voted at the same moment in another tab: counted once
      });
  }
}
