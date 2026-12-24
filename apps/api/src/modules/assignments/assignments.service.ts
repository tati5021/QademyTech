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
  checkGrade,
  checkSubmission,
  extensionOf,
  isSubmissionType,
  passes,
  peerGrade,
  SUBMISSION_FILE,
  SUBMISSION_LIMITS,
  type AssignmentInfo,
  type AssignmentView,
  type MySubmission,
  type PeerGradeInfo,
  type PeerTask,
  type SessionUser,
  type SubmissionDetail,
  type SubmissionFileInfo,
  type SubmissionFilter,
  type SubmissionList,
  type SubmissionStatus,
  type SubmissionSummary,
} from '@qademy/shared';
import { LearningService } from '../learning/learning.service';
import { removeSubmissionFiles, saveSubmissionFile, submissionPath } from '../media/media-store';
import { NotificationsService } from '../notifications/notifications.service';
import { AchievementsService } from '../achievements/achievements.service';
import { recordActivity } from '../analytics/activity';

/** A lecture's page id inside its course: its source key without the "<course slug>/" prefix, or its own id. */
const pageIdOf = (lecture: { id: string; sourceKey: string | null }, slug: string) =>
  lecture.sourceKey?.startsWith(`${slug}/`) ? lecture.sourceKey.slice(slug.length + 1) : lecture.id;

/** Uploads a learner may keep for one assignment before handing them in (a guard against filling the disk). */
const MAX_LOOSE_UPLOADS = 20;

const assignmentSelect = {
  id: true,
  points: true,
  passPct: true,
  acceptsText: true,
  acceptsLink: true,
  acceptsFiles: true,
  reviewer: true,
  peerReviews: true,
  rubricHtml: true,
  lecture: { select: { id: true, title: true, sourceKey: true, section: { select: { course: { select: { id: true, slug: true, title: true, instructorId: true } } } } } },
} satisfies Prisma.AssignmentSelect;
type AssignmentRow = Prisma.AssignmentGetPayload<{ select: typeof assignmentSelect }>;

const submissionSelect = {
  id: true,
  userId: true,
  status: true,
  text: true,
  link: true,
  submittedAt: true,
  score: true,
  feedback: true,
  gradedAt: true,
  gradedById: true,
  files: { select: { id: true, file: true, name: true, size: true }, orderBy: { createdAt: 'asc' } },
  peerGrades: { select: { score: true, feedback: true, createdAt: true }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.SubmissionSelect;
type SubmissionRow = Prisma.SubmissionGetPayload<{ select: typeof submissionSelect }>;

/** A file as an upload from multer, kept in memory. */
export interface UploadedSubmissionFile {
  buffer: Buffer;
  size: number;
  originalname: string;
}

const fileInfo = (f: { id: string; file: string; name: string; size: number }): SubmissionFileInfo => ({
  id: f.id,
  name: f.name,
  size: f.size,
  url: `/submission-files/${f.file}`,
});
const peerGrades = (s: Pick<SubmissionRow, 'peerGrades'>): PeerGradeInfo[] =>
  s.peerGrades.map((g) => ({ score: g.score, feedback: g.feedback, createdAt: g.createdAt.toISOString() }));

const info = (a: AssignmentRow): AssignmentInfo => ({
  pageId: pageIdOf(a.lecture, a.lecture.section.course.slug),
  title: a.lecture.title,
  points: a.points,
  pass: a.passPct,
  accepts: { text: a.acceptsText, link: a.acceptsLink, files: a.acceptsFiles },
  reviewer: a.reviewer === 'peers' ? 'peers' : 'instructor',
  peerReviews: a.peerReviews,
  rubricHtml: a.rubricHtml,
});

/**
 * Assignments (FR-INS-007): learners enrolled in a course hand in work for its assignment pages (FR-LRN-008), with
 * text, a link and files as the assignment allows; the course's instructor grades it with feedback or sends it back
 * for changes (FR-INS-016), or, for an assignment graded by peers, other learners who have handed in their own work
 * grade it and its grade is the average of theirs. A pass completes the page (and may complete the course).
 */
@Injectable()
export class AssignmentsService {
  private readonly logger = new Logger(AssignmentsService.name);

  constructor(
    private readonly learning: LearningService,
    private readonly achievements: AchievementsService,
    private readonly notifications: NotificationsService,
  ) {}

  // ------------------------------------------------------------------------------------------------ finding things

  /** The assignment on a page of a course the person can open, and whether they are enrolled in it. */
  private async assignmentAt(user: SessionUser | null, slug: string, pageId: string) {
    if (!user) throw new UnauthorizedException({ code: 'NOT_SIGNED_IN', message: 'Log in to hand in work.' });
    if (!/^[A-Za-z0-9_-]{1,120}$/.test(pageId)) throw new NotFoundException({ code: 'PAGE_NOT_FOUND', message: 'This course has no such page.' });
    const course = await prisma.course.findFirst({
      where: { slug, status: { in: ['PUBLISHED', 'UNPUBLISHED'] } },
      select: { id: true, status: true, instructorId: true },
    });
    if (!course) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no course at this address.' });
    const enrolment = await openEnrolment(user.id, course.id);
    const enrolled = !!enrolment;
    if (course.status !== 'PUBLISHED' && !enrolled) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no course at this address.' });
    const a = await prisma.assignment.findFirst({
      where: { lecture: { section: { courseId: course.id }, OR: [{ sourceKey: `${slug}/${pageId}` }, { id: pageId }] } },
      select: assignmentSelect,
    });
    if (!a) throw new NotFoundException({ code: 'NOT_AN_ASSIGNMENT', message: 'This page has no assignment.' });
    return { a, enrolled, viaSubscription: !!enrolment?.viaSubscription, teaches: course.instructorId === user.id, courseId: course.id };
  }

  /** As assignmentAt, but only for learners enrolled in the course. */
  private async enrolledAssignment(user: SessionUser | null, slug: string, pageId: string) {
    const found = await this.assignmentAt(user, slug, pageId);
    if (!found.enrolled) throw new ForbiddenException({ code: 'NOT_ENROLLED', message: 'Enrol in this course to hand in work.' });
    // Handing in or grading work is learning (FR-ADM-008, FR-INS-018).
    if (await recordActivity(user!.id, found.courseId, found.viaSubscription)) await this.achievements.award(user!.id); // a streak's badge (FR-COM-005)
    return found.a;
  }

  private mine(a: AssignmentRow, s: SubmissionRow): MySubmission {
    const graded = s.status === 'GRADED' && s.score !== null;
    return {
      id: s.id,
      status: s.status as SubmissionStatus,
      text: s.text,
      link: s.link,
      files: s.files.map(fileInfo),
      submittedAt: s.submittedAt.toISOString(),
      score: graded ? s.score : null,
      passed: graded ? passes(s.score!, a.points, a.passPct) : null,
      feedback: s.feedback,
      gradedAt: s.gradedAt?.toISOString() ?? null,
      gradedBy: graded ? (s.gradedById ? 'instructor' : 'peers') : null,
      peerGrades: peerGrades(s),
      // Work some peers have graded stays as they saw it; graded work is final unless the instructor sends it back.
      canEdit: s.status === 'RETURNED' || (s.status === 'SUBMITTED' && s.peerGrades.length === 0),
    };
  }

  // ------------------------------------------------------------------------------------------------ learners

  /** The assignment, the learner's own work on it, and, for peer grading, what they can grade. */
  async view(user: SessionUser | null, slug: string, pageId: string): Promise<AssignmentView> {
    const { a, enrolled, teaches } = await this.assignmentAt(user, slug, pageId);
    if (!enrolled && !teaches && !user!.canReview)
      throw new ForbiddenException({ code: 'NOT_ENROLLED', message: 'Enrol in this course to hand in work.' });
    const own = enrolled
      ? await prisma.submission.findUnique({ where: { assignmentId_userId: { assignmentId: a.id, userId: user!.id } }, select: submissionSelect })
      : null;
    let peer: AssignmentView['peer'] = null;
    if (enrolled && a.reviewer === 'peers') {
      const [given, waiting] = await Promise.all([
        prisma.peerGrade.count({ where: { reviewerId: user!.id, submission: { assignmentId: a.id } } }),
        this.peerQueue(a, user!.id).count(),
      ]);
      peer = { canReview: !!own, given, waiting: own ? waiting : 0 };
    }
    return { assignment: info(a), mine: own ? this.mine(a, own) : null, peer };
  }

  /** Store a file the learner will hand in; it joins their work when they hand it in with this file's id. */
  async upload(user: SessionUser | null, slug: string, pageId: string, upload: UploadedSubmissionFile | undefined): Promise<SubmissionFileInfo> {
    const a = await this.enrolledAssignment(user, slug, pageId);
    if (!a.acceptsFiles) throw new BadRequestException({ code: 'NO_FILES', message: 'This assignment doesn’t take files.' });
    if (!upload) throw new BadRequestException({ code: 'NO_FILE', message: 'Choose a file to upload.' });
    const name = upload.originalname.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim().slice(0, 120) || 'file';
    const ext = extensionOf(name);
    if (!isSubmissionType(name))
      throw new BadRequestException({ code: 'FILE_TYPE', message: `${ext ? `.${ext} files` : 'Files without an extension'} can't be handed in. Hand in a PDF, a document, slides, a spreadsheet, code, text, data, a ZIP or an image.` });
    if (!upload.size) throw new BadRequestException({ code: 'FILE_EMPTY', message: 'The file is empty.' });
    const loose = await prisma.submissionFile.count({ where: { userId: user!.id, assignmentId: a.id, submissionId: null } });
    if (loose >= MAX_LOOSE_UPLOADS)
      throw new BadRequestException({ code: 'TOO_MANY_FILES', message: 'Hand in your work, or remove files, before uploading more.' });
    const file = await saveSubmissionFile(ext, upload.buffer);
    const row = await prisma.submissionFile.create({ data: { file, name, size: upload.size, userId: user!.id, assignmentId: a.id } });
    return fileInfo(row);
  }

  /** Hand in work, or change it before it is graded, or hand it in again after it was sent back. */
  async submit(user: SessionUser | null, slug: string, pageId: string, body: unknown): Promise<AssignmentView> {
    const a = await this.enrolledAssignment(user, slug, pageId);
    const checked = checkSubmission(body, { text: a.acceptsText, link: a.acceptsLink, files: a.acceptsFiles });
    if (!checked.ok) throw new BadRequestException({ code: 'BAD_SUBMISSION', message: checked.message });
    const key = { assignmentId_userId: { assignmentId: a.id, userId: user!.id } };
    const before = await prisma.submission.findUnique({ where: key, select: submissionSelect });
    if (before && !this.mine(a, before).canEdit)
      throw new ConflictException({
        code: 'SUBMISSION_LOCKED',
        message: before.status === 'GRADED' ? 'Your work has been graded, so it can’t be changed.' : 'Other learners have started grading your work, so it can’t be changed.',
      });
    const files = await prisma.submissionFile.findMany({
      where: { id: { in: checked.fileIds }, userId: user!.id, assignmentId: a.id, OR: [{ submissionId: null }, ...(before ? [{ submissionId: before.id }] : [])] },
      select: { id: true },
    });
    if (files.length !== checked.fileIds.length)
      throw new BadRequestException({ code: 'BAD_SUBMISSION', message: 'A file is missing: upload it again.' });

    const resubmitted = before?.status === 'RETURNED';
    const saved = await prisma.$transaction(async (tx) => {
      const s = await tx.submission.upsert({
        where: key,
        create: { assignmentId: a.id, userId: user!.id, text: checked.text, link: checked.link },
        update: { text: checked.text, link: checked.link, status: 'SUBMITTED', submittedAt: new Date(), score: null, gradedAt: null, gradedById: null },
        select: { id: true },
      });
      // Sent back and handed in again: it is graded afresh.
      if (resubmitted) await tx.peerGrade.deleteMany({ where: { submissionId: s.id } });
      await tx.submissionFile.updateMany({ where: { id: { in: checked.fileIds } }, data: { submissionId: s.id } });
      const dropped = await tx.submissionFile.findMany({ where: { submissionId: s.id, id: { notIn: checked.fileIds } }, select: { id: true, file: true } });
      await tx.submissionFile.deleteMany({ where: { id: { in: dropped.map((d) => d.id) } } });
      return { id: s.id, dropped: dropped.map((d) => d.file) };
    });
    await removeSubmissionFiles(saved.dropped);
    this.logger.log(`${user!.id} handed in ${saved.id} for ${slug}/${pageId}${before ? ' again' : ''}`);
    // The instructor hears of work to grade; peer-graded work is for the learners.
    if (a.reviewer === 'instructor' && (!before || resubmitted)) {
      const course = a.lecture.section.course;
      await this.notifications.notify('assignment-submissions', 'assignment.submitted', [
        {
          userId: course.instructorId,
          title: `${user!.name} ${resubmitted ? 'handed in changed work' : 'handed in work'} for “${a.lecture.title}”`,
          body: `In “${course.title}”. It is waiting for your grade.`,
          link: `/instructor/submissions/${saved.id}`,
        },
      ]);
    }
    return this.view(user, slug, pageId);
  }

  /** Remove a file uploaded but not yet handed in. */
  async removeUpload(user: SessionUser | null, slug: string, pageId: string, fileId: string): Promise<{ removed: true }> {
    const a = await this.enrolledAssignment(user, slug, pageId);
    const f = await prisma.submissionFile.findFirst({ where: { id: fileId, userId: user!.id, assignmentId: a.id, submissionId: null }, select: { id: true, file: true } });
    if (!f) throw new NotFoundException({ code: 'FILE_NOT_FOUND', message: 'There is no such file waiting to be handed in.' });
    await prisma.submissionFile.delete({ where: { id: f.id } });
    await removeSubmissionFiles([f.file]);
    return { removed: true };
  }

  // ------------------------------------------------------------------------------------------------ peer grading

  /** Work this learner may grade: others', handed in, not yet graded by them, still needing grades. */
  private peerQueue(a: Pick<AssignmentRow, 'id' | 'peerReviews'>, userId: string) {
    const where: Prisma.SubmissionWhereInput = {
      assignmentId: a.id,
      status: 'SUBMITTED',
      userId: { not: userId },
      peerGrades: { none: { reviewerId: userId } },
    };
    return {
      count: async () => {
        const rows = await prisma.submission.findMany({ where, select: { _count: { select: { peerGrades: true } } } });
        return rows.filter((r) => r._count.peerGrades < a.peerReviews).length;
      },
      next: async () => {
        const rows = await prisma.submission.findMany({
          where,
          select: { ...submissionSelect, _count: { select: { peerGrades: true } } },
          orderBy: { submittedAt: 'asc' },
        });
        // The work with the fewest grades first, so everyone's is graded about as soon.
        return rows.filter((r) => r._count.peerGrades < a.peerReviews).sort((x, y) => x._count.peerGrades - y._count.peerGrades)[0] ?? null;
      },
    };
  }

  private async peerAssignment(user: SessionUser | null, slug: string, pageId: string) {
    const a = await this.enrolledAssignment(user, slug, pageId);
    if (a.reviewer !== 'peers') throw new BadRequestException({ code: 'NOT_PEER_GRADED', message: 'The instructor grades this assignment.' });
    const own = await prisma.submission.count({ where: { assignmentId: a.id, userId: user!.id } });
    if (!own) throw new ForbiddenException({ code: 'SUBMIT_FIRST', message: 'Hand in your own work before you grade others’.' });
    return a;
  }

  /** The next piece of work for this learner to grade, without its author's name; null when there is none. */
  async nextPeerTask(user: SessionUser | null, slug: string, pageId: string): Promise<{ task: PeerTask | null; assignment: AssignmentInfo }> {
    const a = await this.peerAssignment(user, slug, pageId);
    const s = await this.peerQueue(a, user!.id).next();
    return {
      assignment: info(a),
      task: s ? { submissionId: s.id, text: s.text, link: s.link, files: s.files.map(fileInfo), submittedAt: s.submittedAt.toISOString() } : null,
    };
  }

  /** A learner grades another's work. Once it has enough grades, it is graded with their average. */
  async gradeAsPeer(user: SessionUser | null, slug: string, pageId: string, submissionId: string, body: unknown): Promise<AssignmentView> {
    const a = await this.peerAssignment(user, slug, pageId);
    const checked = checkGrade(body, a.points, { feedbackRequired: true });
    if (!checked.ok) throw new BadRequestException({ code: 'BAD_GRADE', message: checked.message === 'Say what to change.' ? 'Write some feedback for the learner.' : checked.message });
    const s = await prisma.submission.findFirst({
      where: { id: submissionId, assignmentId: a.id },
      select: { id: true, userId: true, status: true, _count: { select: { peerGrades: true } } },
    });
    if (!s) throw new NotFoundException({ code: 'SUBMISSION_NOT_FOUND', message: 'There is no such work to grade.' });
    if (s.userId === user!.id) throw new ForbiddenException({ code: 'OWN_WORK', message: 'You can’t grade your own work.' });
    if (s.status !== 'SUBMITTED' || s._count.peerGrades >= a.peerReviews)
      throw new ConflictException({ code: 'ALREADY_GRADED', message: 'This work has all the grades it needs.' });
    try {
      await prisma.peerGrade.create({ data: { submissionId: s.id, reviewerId: user!.id, score: checked.score!, feedback: checked.feedback! } });
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') throw new ConflictException({ code: 'ALREADY_GRADED', message: 'You have already graded this work.' });
      throw e;
    }
    const grades = await prisma.peerGrade.findMany({ where: { submissionId: s.id }, select: { score: true } });
    if (grades.length >= a.peerReviews) {
      const done = await prisma.submission.updateMany({
        where: { id: s.id, status: 'SUBMITTED' },
        data: { status: 'GRADED', score: peerGrade(grades.map((g) => g.score)), gradedAt: new Date(), gradedById: null, feedback: null },
      });
      if (done.count) await this.afterGrade(s.id);
    }
    return this.view(user, slug, pageId);
  }

  // ------------------------------------------------------------------------------------------------ instructors

  /** The work handed in for the assignments of the courses this instructor teaches, newest first. */
  async list(user: SessionUser, opts: { filter: SubmissionFilter; course?: string; cursor?: string }): Promise<SubmissionList> {
    const mine: Prisma.SubmissionWhereInput = { assignment: { lecture: { section: { course: { instructorId: user.id } } } } };
    const inCourse: Prisma.SubmissionWhereInput = opts.course ? { assignment: { lecture: { section: { course: { instructorId: user.id, slug: opts.course } } } } } : mine;
    const status: Record<SubmissionFilter, Prisma.SubmissionWhereInput> = {
      'to-grade': { status: 'SUBMITTED' },
      graded: { status: 'GRADED' },
      returned: { status: 'RETURNED' },
      all: {},
    };
    const where = { AND: [inCourse, status[opts.filter]] };
    const [rows, grouped, courses] = await Promise.all([
      prisma.submission.findMany({
        where,
        select: this.summarySelect,
        // Work to grade: oldest first, as a queue. The rest: the newest first.
        orderBy: opts.filter === 'to-grade' ? [{ submittedAt: 'asc' }, { id: 'asc' }] : [{ submittedAt: 'desc' }, { id: 'desc' }],
        take: SUBMISSION_LIMITS.pageSize + 1,
        ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
      }),
      prisma.submission.groupBy({ by: ['status'], where: inCourse, _count: { _all: true } }),
      prisma.course.findMany({
        where: { instructorId: user.id, sections: { some: { lectures: { some: { assignment: { isNot: null } } } } } },
        select: { slug: true, title: true },
        orderBy: { title: 'asc' },
      }),
    ]);
    const counts: Record<SubmissionStatus, number> = { SUBMITTED: 0, GRADED: 0, RETURNED: 0 };
    for (const g of grouped) if (g.status in counts) counts[g.status as SubmissionStatus] = g._count._all;
    const more = rows.length > SUBMISSION_LIMITS.pageSize;
    const page = rows.slice(0, SUBMISSION_LIMITS.pageSize);
    return { submissions: page.map((r) => this.summary(r)), counts, courses, nextCursor: more ? page.at(-1)!.id : null };
  }

  private readonly summarySelect = {
    ...submissionSelect,
    user: { select: { name: true } },
    assignment: { select: assignmentSelect },
  } satisfies Prisma.SubmissionSelect;

  private summary(r: Prisma.SubmissionGetPayload<{ select: AssignmentsService['summarySelect'] }>): SubmissionSummary {
    const a = r.assignment;
    const course = a.lecture.section.course;
    return {
      id: r.id,
      status: r.status as SubmissionStatus,
      course: { slug: course.slug, title: course.title },
      assignment: { pageId: pageIdOf(a.lecture, course.slug), title: a.lecture.title, points: a.points, reviewer: a.reviewer === 'peers' ? 'peers' : 'instructor' },
      learner: { name: r.user.name },
      submittedAt: r.submittedAt.toISOString(),
      score: r.status === 'GRADED' ? r.score : null,
      peerGrades: r.peerGrades.length,
    };
  }

  /** One piece of work, for the instructor of its course. */
  async detail(user: SessionUser, id: string): Promise<SubmissionDetail> {
    const r = await prisma.submission.findFirst({
      where: { id, assignment: { lecture: { section: { course: { instructorId: user.id } } } } },
      select: this.summarySelect,
    });
    if (!r) throw new NotFoundException({ code: 'SUBMISSION_NOT_FOUND', message: 'There is no such work in your courses.' });
    const a = r.assignment;
    const graded = r.status === 'GRADED' && r.score !== null;
    return {
      ...this.summary(r),
      assignmentInfo: info(a),
      text: r.text,
      link: r.link,
      files: r.files.map(fileInfo),
      feedback: r.feedback,
      gradedAt: r.gradedAt?.toISOString() ?? null,
      passed: graded ? passes(r.score!, a.points, a.passPct) : null,
      peerGradesGiven: peerGrades(r),
    };
  }

  /** The instructor grades the work (or changes its grade), with feedback. */
  async grade(user: SessionUser, id: string, body: unknown): Promise<SubmissionDetail> {
    const d = await this.detail(user, id);
    if (d.status === 'RETURNED')
      throw new ConflictException({ code: 'SUBMISSION_RETURNED', message: 'This work was sent back for changes: grade it once the learner hands it in again.' });
    const checked = checkGrade(body, d.assignment.points);
    if (!checked.ok) throw new BadRequestException({ code: 'BAD_GRADE', message: checked.message });
    await prisma.submission.update({
      where: { id },
      data: { status: 'GRADED', score: checked.score, feedback: checked.feedback, gradedAt: new Date(), gradedById: user.id },
    });
    await this.afterGrade(id);
    return this.detail(user, id);
  }

  /** The instructor sends the work back for changes, saying what to change; the learner can hand it in again. */
  async sendBack(user: SessionUser, id: string, body: unknown): Promise<SubmissionDetail> {
    const d = await this.detail(user, id);
    if (d.status === 'RETURNED') throw new ConflictException({ code: 'SUBMISSION_RETURNED', message: 'This work has already been sent back.' });
    const checked = checkGrade(body, d.assignment.points, { scoreRequired: false, feedbackRequired: true });
    if (!checked.ok) throw new BadRequestException({ code: 'BAD_GRADE', message: checked.message });
    const s = await prisma.submission.update({
      where: { id },
      data: { status: 'RETURNED', score: null, feedback: checked.feedback, gradedAt: new Date(), gradedById: user.id },
      select: { userId: true },
    });
    await this.notifications.notify('assignment-results', 'assignment.returned', [
      {
        userId: s.userId,
        title: `Changes asked for on “${d.assignment.title}”`,
        body: `The instructor of “${d.course.title}” sent your work back:\n\n${checked.feedback}\n\nChange it and hand it in again.`,
        link: `/learn/${d.course.slug}?page=${encodeURIComponent(d.assignment.pageId)}&assignment=1`,
      },
    ]);
    return this.detail(user, id);
  }

  /** After a grade: a pass completes the page, and the learner is told. */
  private async afterGrade(id: string) {
    const s = await prisma.submission.findUniqueOrThrow({ where: { id }, select: { userId: true, score: true, gradedById: true, assignment: { select: assignmentSelect } } });
    const a = s.assignment;
    const course = a.lecture.section.course;
    const passed = passes(s.score!, a.points, a.passPct);
    if (passed) await this.learning.completePage(s.userId, a.lecture.id);
    this.logger.log(`${id} graded ${s.score}/${a.points}${s.gradedById ? '' : ' by peers'}`);
    await this.notifications.notify('assignment-results', 'assignment.graded', [
      {
        userId: s.userId,
        title: `Your work for “${a.lecture.title}” is graded: ${s.score} out of ${a.points}`,
        body: `${passed ? 'You passed' : `You need ${a.passPct}% to pass, so it doesn’t pass yet`}. ${s.gradedById ? 'The instructor' : 'Other learners'} of “${course.title}” graded it; open the assignment to read the feedback.`,
        link: `/learn/${course.slug}?page=${encodeURIComponent(pageIdOf(a.lecture, course.slug))}&assignment=1`,
      },
    ]);
  }

  // ------------------------------------------------------------------------------------------------ files

  /**
   * A handed-in file, for those who may see the work: its author, the course's instructor, course reviewers, and, for
   * peer-graded work, learners who have handed in work for the same assignment.
   */
  async file(user: SessionUser | null, file: string): Promise<{ path: string; name: string }> {
    const notFound = () => new NotFoundException({ code: 'FILE_NOT_FOUND', message: 'There is no such file.' });
    if (!user) throw new UnauthorizedException({ code: 'NOT_SIGNED_IN', message: 'Log in to open this file.' });
    if (!SUBMISSION_FILE.test(file)) throw notFound();
    const f = await prisma.submissionFile.findUnique({
      where: { file },
      select: {
        name: true,
        userId: true,
        assignmentId: true,
        submission: { select: { status: true, assignment: { select: { reviewer: true, lecture: { select: { section: { select: { course: { select: { instructorId: true } } } } } } } } } },
      },
    });
    if (!f) throw notFound();
    let allowed = f.userId === user.id;
    const s = f.submission;
    if (!allowed && s) {
      allowed = s.assignment.lecture.section.course.instructorId === user.id || user.canReview;
      if (!allowed && s.assignment.reviewer === 'peers')
        allowed = (await prisma.submission.count({ where: { assignmentId: f.assignmentId, userId: user.id } })) > 0;
    }
    if (!allowed) throw notFound();
    return { path: submissionPath(file), name: f.name };
  }
}
