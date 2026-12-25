import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { prisma, Prisma } from '@qademy/db';
import {
  checkModeration,
  checkReport,
  MODERATION_LIMITS,
  MODERATION_REASON_TEXT,
  ModerationErrorCode,
  REPORT_REASONS,
  REPORT_TARGETS,
  reviewerName,
  type ModerationItem,
  type ModerationQueue,
  type ReportReason,
  type ReportTarget,
  type SessionUser,
} from '@qademy/shared';
import { NotificationsService } from '../notifications/notifications.service';
import { refreshCourseRatings } from './ratings';

const appUrl = () => (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');

const pageIdOf = (lecture: { id: string; sourceKey: string | null }, slug: string) =>
  lecture.sourceKey?.startsWith(`${slug}/`) ? lecture.sourceKey.slice(slug.length + 1) : lecture.id;

const person = { select: { id: true, name: true, email: true, deletedAt: true } } as const;
const lectureOf = { select: { id: true, sourceKey: true, section: { select: { course: { select: { id: true, slug: true, title: true } } } } } } as const;
const reviewSelect = { id: true, userId: true, rating: true, body: true, createdAt: true, hiddenAt: true, hiddenReason: true, user: person, course: { select: { id: true, slug: true, title: true } } } satisfies Prisma.ReviewSelect;
const replySelect = {
  id: true,
  rating: true,
  instructorReply: true,
  repliedAt: true,
  replyAuthorId: true,
  replyHiddenAt: true,
  replyHiddenReason: true,
  replyAuthor: person,
  user: { select: { name: true } },
  course: { select: { id: true, slug: true, title: true, instructorId: true } },
} satisfies Prisma.ReviewSelect;
const questionSelect = { id: true, userId: true, title: true, body: true, createdAt: true, hiddenAt: true, hiddenReason: true, user: person, lecture: lectureOf } satisfies Prisma.QuestionSelect;
const answerSelect = { id: true, userId: true, body: true, createdAt: true, hiddenAt: true, hiddenReason: true, user: person, question: { select: { id: true, title: true, lecture: lectureOf } } } satisfies Prisma.AnswerSelect;

const groupSelect = { id: true, ownerId: true, name: true, about: true, createdAt: true, hiddenAt: true, hiddenReason: true, owner: person, course: { select: { id: true, slug: true, title: true } } } satisfies Prisma.StudyGroupSelect;
const messageSelect = { id: true, userId: true, body: true, createdAt: true, hiddenAt: true, hiddenReason: true, user: person, group: { select: { id: true, name: true, course: { select: { id: true, slug: true, title: true } } } } } satisfies Prisma.StudyGroupMessageSelect;

/** A post as the moderation page needs it, whichever kind it is. */
interface Post {
  type: ReportTarget;
  id: string;
  authorId: string;
  author: { name: string; email: string; deleted: boolean };
  course: { id: string; slug: string; title: string };
  title: string | null;
  body: string | null;
  rating: number | null;
  createdAt: Date;
  hiddenAt: Date | null;
  hiddenReason: string | null;
  link: string;
  /** How the author is told which post: "your review of “Course”". */
  what: string;
}

const questionLink = (lecture: { id: string; sourceKey: string | null }, slug: string, questionId: string) =>
  `/learn/${slug}?page=${encodeURIComponent(pageIdOf(lecture, slug))}&question=${encodeURIComponent(questionId)}`;

const fromReview = (r: Prisma.ReviewGetPayload<{ select: typeof reviewSelect }>): Post => ({
  type: 'review',
  id: r.id,
  authorId: r.userId,
  author: { name: r.user.name, email: r.user.email, deleted: !!r.user.deletedAt },
  course: r.course,
  title: null,
  body: r.body,
  rating: r.rating,
  createdAt: r.createdAt,
  hiddenAt: r.hiddenAt,
  hiddenReason: r.hiddenReason,
  link: `/courses/${r.course.slug}#reviews`,
  what: `your review of “${r.course.title}”`,
});
const fromReply = (r: Prisma.ReviewGetPayload<{ select: typeof replySelect }>): Post => ({
  type: 'reply',
  id: r.id,
  authorId: r.replyAuthorId ?? '',
  author: r.replyAuthor ? { name: r.replyAuthor.name, email: r.replyAuthor.email, deleted: !!r.replyAuthor.deletedAt } : { name: '', email: '', deleted: true },
  course: { id: r.course.id, slug: r.course.slug, title: r.course.title },
  title: `Reply to ${reviewerName(r.user.name)}’s ${r.rating}-star review`,
  body: r.instructorReply,
  rating: null,
  createdAt: r.repliedAt ?? new Date(0),
  hiddenAt: r.replyHiddenAt,
  hiddenReason: r.replyHiddenReason,
  link: `/courses/${r.course.slug}#review-${r.id}`,
  what: `your reply to a review of “${r.course.title}”`,
});
const fromQuestion = (q: Prisma.QuestionGetPayload<{ select: typeof questionSelect }>): Post => {
  const course = q.lecture.section.course;
  return {
    type: 'question',
    id: q.id,
    authorId: q.userId,
    author: { name: q.user.name, email: q.user.email, deleted: !!q.user.deletedAt },
    course,
    title: q.title,
    body: q.body || null,
    rating: null,
    createdAt: q.createdAt,
    hiddenAt: q.hiddenAt,
    hiddenReason: q.hiddenReason,
    link: questionLink(q.lecture, course.slug, q.id),
    what: `your question “${q.title}” in “${course.title}”`,
  };
};
const fromAnswer = (a: Prisma.AnswerGetPayload<{ select: typeof answerSelect }>): Post => {
  const course = a.question.lecture.section.course;
  return {
    type: 'answer',
    id: a.id,
    authorId: a.userId,
    author: { name: a.user.name, email: a.user.email, deleted: !!a.user.deletedAt },
    course,
    title: a.question.title,
    body: a.body,
    rating: null,
    createdAt: a.createdAt,
    hiddenAt: a.hiddenAt,
    hiddenReason: a.hiddenReason,
    link: questionLink(a.question.lecture, course.slug, a.question.id),
    what: `your answer to “${a.question.title}” in “${course.title}”`,
  };
};

const fromGroup = (g: Prisma.StudyGroupGetPayload<{ select: typeof groupSelect }>): Post => ({
  type: 'group',
  id: g.id,
  authorId: g.ownerId,
  author: { name: g.owner.name, email: g.owner.email, deleted: !!g.owner.deletedAt },
  course: g.course,
  title: g.name,
  body: g.about || null,
  rating: null,
  createdAt: g.createdAt,
  hiddenAt: g.hiddenAt,
  hiddenReason: g.hiddenReason,
  link: `/study-groups/${g.id}`,
  what: `your study group “${g.name}” in “${g.course.title}”`,
});
const fromMessage = (m: Prisma.StudyGroupMessageGetPayload<{ select: typeof messageSelect }>): Post => ({
  type: 'message',
  id: m.id,
  authorId: m.userId,
  author: { name: m.user.name, email: m.user.email, deleted: !!m.user.deletedAt },
  course: m.group.course,
  title: m.group.name,
  body: m.body,
  rating: null,
  createdAt: m.createdAt,
  hiddenAt: m.hiddenAt,
  hiddenReason: m.hiddenReason,
  link: `/study-groups/${m.group.id}`,
  what: `your message in the study group “${m.group.name}”`,
});
/** Where to send an author whose post is out of sight: a hidden or removed group can't be opened. */
const linkAfter = (post: Post, action: 'hide' | 'remove' | 'restore'): string => {
  if (post.type === 'group' && action !== 'restore') return `/courses/${post.course.slug}/study-groups`;
  if (action !== 'remove' || post.type === 'message') return post.link;
  return post.type === 'review' || post.type === 'reply' ? `/courses/${post.course.slug}#reviews` : `/learn/${post.course.slug}`;
};

const notFound = () => new NotFoundException({ code: ModerationErrorCode.NOT_FOUND, message: 'There is no such post, or it has been taken down.' });
const asReason = (r: string | null): ReportReason | null => ((REPORT_REASONS as readonly string[]).includes(r ?? '') ? (r as ReportReason) : null);
const AUDIT_TYPE: Record<ReportTarget, string> = { review: 'Review', reply: 'ReviewReply', question: 'Question', answer: 'Answer', group: 'StudyGroup', message: 'StudyGroupMessage' };
const KINDS = REPORT_TARGETS;

/**
 * Reporting (FR-COM-006) and moderation (FR-ADM-005), of reviews, instructors' replies to them (FR-INS-014), questions,
 * answers, and study groups and their messages (FR-COM-004). Who may report a post is checked by the service that shows it
 * (reviews here; questions and answers in QaService; study groups in StudyGroupsService); this files the report, once per person and post, never on their
 * own. Content moderators and super admins see the reports and hide the post (it can be restored), remove it for good,
 * or dismiss the reports; each is audit-logged, and the author is told with the reason, always (not a topic they can
 * turn off). Nothing is hidden until a moderator acts.
 */
@Injectable()
export class ModerationService {
  private readonly logger = new Logger(ModerationService.name);

  constructor(private readonly notifications: NotificationsService) {}

  // ------------------------------------------------------------------------------------------------ reporting

  /** File a report of a post the person can see, by its author `authorId`. */
  async file(user: SessionUser, type: ReportTarget, targetId: string, authorId: string, body: unknown): Promise<{ reported: true }> {
    if (authorId === user.id) throw new ForbiddenException({ code: ModerationErrorCode.OWN_POST, message: 'You can’t report what you wrote yourself.' });
    const checked = checkReport(body);
    if (!checked.ok) throw new BadRequestException({ code: ModerationErrorCode.INVALID, message: checked.message, field: checked.field });
    try {
      await prisma.report.create({ data: { reporterId: user.id, targetType: type, targetId, reason: checked.reason, details: checked.details } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
        throw new ConflictException({ code: ModerationErrorCode.ALREADY_REPORTED, message: 'You’ve already reported this. A moderator will look at it.' });
      throw e;
    }
    this.logger.log(`${user.id} reported ${type} ${targetId} (${checked.reason})`);
    return { reported: true };
  }

  /** Report a visible review of a published course: anyone signed in who can see it. */
  async reportReview(user: SessionUser | null, slug: string, id: string, body: unknown) {
    if (!user) throw new UnauthorizedException({ code: 'NOT_SIGNED_IN', message: 'Log in to report a review.' });
    const r = await prisma.review.findFirst({ where: { id, hiddenAt: null, course: { slug, status: 'PUBLISHED' } }, select: { id: true, userId: true } });
    if (!r) throw notFound();
    return this.file(user, 'review', r.id, r.userId, body);
  }

  /** Report the instructor's visible reply to a visible review of a published course (FR-INS-014): anyone signed in. */
  async reportReply(user: SessionUser | null, slug: string, id: string, body: unknown) {
    if (!user) throw new UnauthorizedException({ code: 'NOT_SIGNED_IN', message: 'Log in to report a reply.' });
    const r = await prisma.review.findFirst({
      where: { id, hiddenAt: null, instructorReply: { not: null }, replyHiddenAt: null, course: { slug, status: 'PUBLISHED' } },
      select: { id: true, replyAuthorId: true, course: { select: { instructorId: true } } },
    });
    if (!r) throw notFound();
    return this.file(user, 'reply', r.id, r.replyAuthorId ?? r.course.instructorId, body);
  }

  // ------------------------------------------------------------------------------------------------ the queue

  private async load(type: ReportTarget, where: { id?: { in: string[] } | string; hidden?: boolean }, take?: number): Promise<Post[]> {
    const w = { ...(where.id !== undefined ? { id: where.id } : {}), ...(where.hidden !== undefined ? { hiddenAt: where.hidden ? { not: null } : null } : {}) };
    const order = where.hidden ? { hiddenAt: 'desc' as const } : undefined;
    if (type === 'review') return (await prisma.review.findMany({ where: w, select: reviewSelect, orderBy: order, take })).map(fromReview);
    if (type === 'reply') {
      // A reply is a part of its review: there while it has text; hidden on its own; out of sight with a hidden review.
      const rw: Prisma.ReviewWhereInput = {
        ...(where.id !== undefined ? { id: where.id } : {}),
        instructorReply: { not: null },
        ...(where.hidden === true ? { replyHiddenAt: { not: null } } : where.hidden === false ? { replyHiddenAt: null, hiddenAt: null } : {}),
      };
      return (await prisma.review.findMany({ where: rw, select: replySelect, orderBy: where.hidden ? { replyHiddenAt: 'desc' } : undefined, take })).map(fromReply);
    }
    if (type === 'question') return (await prisma.question.findMany({ where: w, select: questionSelect, orderBy: order, take })).map(fromQuestion);
    if (type === 'group') return (await prisma.studyGroup.findMany({ where: w, select: groupSelect, orderBy: order, take })).map(fromGroup);
    if (type === 'message') return (await prisma.studyGroupMessage.findMany({ where: where.hidden === false ? { ...w, group: { hiddenAt: null } } : w, select: messageSelect, orderBy: order, take })).map(fromMessage);
    // An answer to a hidden question is out of sight too, so not in the open list (its reports wait for the question).
    const aw = where.hidden === false ? { ...w, question: { hiddenAt: null } } : w;
    return (await prisma.answer.findMany({ where: aw, select: answerSelect, orderBy: order, take })).map(fromAnswer);
  }

  private async post(type: ReportTarget, id: string): Promise<Post> {
    const [p] = await this.load(type, { id });
    if (!p) throw notFound();
    return p;
  }

  private async reportsOf(posts: Post[], statuses: ('OPEN' | 'ACTIONED')[]) {
    if (!posts.length) return new Map<string, ModerationItem['reports']>();
    const rows = await prisma.report.findMany({
      where: { status: { in: statuses }, OR: posts.map((p) => ({ targetType: p.type, targetId: p.id })) },
      select: { targetType: true, targetId: true, reason: true, details: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
    const by = new Map<string, ModerationItem['reports']>();
    for (const r of rows) {
      const key = `${r.targetType}:${r.targetId}`;
      const reason = asReason(r.reason) ?? 'other';
      const e = by.get(key) ?? { total: 0, byReason: [], latest: [], firstAt: null };
      e.total += 1;
      const g = e.byReason.find((x) => x.reason === reason);
      if (g) g.count += 1;
      else e.byReason.push({ reason, count: 1 });
      if (e.latest.length < 5) e.latest.push({ reason, details: r.details, at: r.createdAt.toISOString() });
      e.firstAt = r.createdAt.toISOString();
      by.set(key, e);
    }
    for (const e of by.values()) e.byReason.sort((a, b) => b.count - a.count || REPORT_REASONS.indexOf(a.reason) - REPORT_REASONS.indexOf(b.reason));
    return by;
  }

  private item(p: Post, reports: ModerationItem['reports'] | undefined): ModerationItem {
    return {
      type: p.type,
      id: p.id,
      course: { slug: p.course.slug, title: p.course.title },
      author: p.author.deleted ? null : { name: p.author.name },
      title: p.title,
      body: p.body,
      rating: p.rating,
      createdAt: p.createdAt.toISOString(),
      link: p.link,
      hiddenAt: p.hiddenAt?.toISOString() ?? null,
      hiddenReason: asReason(p.hiddenReason),
      reports: reports ?? { total: 0, byReason: [], latest: [], firstAt: null },
    };
  }

  /** Admin › Reported content: visible posts with open reports, and hidden posts. */
  async queue(): Promise<ModerationQueue> {
    const groups = await prisma.report.groupBy({ by: ['targetType', 'targetId'], where: { status: 'OPEN' } });
    const ids = (t: ReportTarget) => groups.filter((g) => g.targetType === t).map((g) => g.targetId);
    const live = (await Promise.all(KINDS.map((t) => this.load(t, { id: { in: ids(t) }, hidden: false })))).flat();
    // Reports of posts their authors have since deleted are closed.
    const [reviews, replies, questions, answers, studyGroups, messages] = await Promise.all([
      prisma.review.findMany({ where: { id: { in: ids('review') } }, select: { id: true } }),
      prisma.review.findMany({ where: { id: { in: ids('reply') }, instructorReply: { not: null } }, select: { id: true } }),
      prisma.question.findMany({ where: { id: { in: ids('question') } }, select: { id: true } }),
      prisma.answer.findMany({ where: { id: { in: ids('answer') } }, select: { id: true } }),
      prisma.studyGroup.findMany({ where: { id: { in: ids('group') } }, select: { id: true } }),
      prisma.studyGroupMessage.findMany({ where: { id: { in: ids('message') } }, select: { id: true } }),
    ]);
    const exists = new Set([
      ...reviews.map((r) => `review:${r.id}`),
      ...replies.map((r) => `reply:${r.id}`),
      ...questions.map((q) => `question:${q.id}`),
      ...answers.map((a) => `answer:${a.id}`),
      ...studyGroups.map((g) => `group:${g.id}`),
      ...messages.map((m) => `message:${m.id}`),
    ]);
    const gone = groups.filter((g) => !exists.has(`${g.targetType}:${g.targetId}`));
    if (gone.length)
      await prisma.report.updateMany({
        where: { status: 'OPEN', OR: gone.map((g) => ({ targetType: g.targetType, targetId: g.targetId })) },
        data: { status: 'DISMISSED', resolvedAt: new Date() },
      });
    const openReports = await this.reportsOf(live, ['OPEN']);
    const open = live
      .map((p) => this.item(p, openReports.get(`${p.type}:${p.id}`)))
      .sort((a, b) => b.reports.total - a.reports.total || (a.reports.firstAt ?? '').localeCompare(b.reports.firstAt ?? ''));

    const hiddenPosts = (await Promise.all(KINDS.map((t) => this.load(t, { hidden: true }, MODERATION_LIMITS.pageSize)))).flat();
    const hiddenReports = await this.reportsOf(hiddenPosts, ['ACTIONED']);
    const hidden = hiddenPosts.map((p) => this.item(p, hiddenReports.get(`${p.type}:${p.id}`))).sort((a, b) => (b.hiddenAt ?? '').localeCompare(a.hiddenAt ?? ''));
    const hiddenCounts = await Promise.all([
      prisma.review.count({ where: { hiddenAt: { not: null } } }),
      prisma.review.count({ where: { replyHiddenAt: { not: null }, instructorReply: { not: null } } }),
      prisma.question.count({ where: { hiddenAt: { not: null } } }),
      prisma.answer.count({ where: { hiddenAt: { not: null } } }),
      prisma.studyGroup.count({ where: { hiddenAt: { not: null } } }),
      prisma.studyGroupMessage.count({ where: { hiddenAt: { not: null } } }),
    ]);
    return { open: open.slice(0, MODERATION_LIMITS.pageSize), hidden: hidden.slice(0, MODERATION_LIMITS.pageSize), counts: { open: open.length, hidden: hiddenCounts.reduce((a, b) => a + b, 0) } };
  }

  // ------------------------------------------------------------------------------------------------ acting

  /** Hide, remove or restore a post, or dismiss its reports; replies with the page as it is now. */
  async act(admin: SessionUser, type: string, id: string, body: unknown): Promise<ModerationQueue> {
    if (!(KINDS as readonly string[]).includes(type) || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw notFound();
    const t = type as ReportTarget;
    const checked = checkModeration(body);
    if (!checked.ok) throw new BadRequestException({ code: ModerationErrorCode.BAD_ACTION, message: checked.message, field: checked.field });
    const { action, reason, note } = checked;
    const post = await this.post(t, id);
    const refuse = (message: string) => new ConflictException({ code: ModerationErrorCode.BAD_ACTION, message });
    if (action === 'hide' && post.hiddenAt) throw refuse('It is already hidden.');
    if (action === 'restore' && !post.hiddenAt) throw refuse('It isn’t hidden.');
    if (action === 'dismiss' && post.hiddenAt) throw refuse('It is hidden: restore it or remove it.');

    const now = new Date();
    const resolved = { resolvedAt: now, resolvedById: admin.id };
    const target = { targetType: t, targetId: id };
    const snapshot = { course: post.course.slug, author: post.author.deleted ? null : post.author.name, title: post.title, body: post.body, rating: post.rating, hiddenReason: post.hiddenReason };
    await prisma.$transaction(async (tx) => {
      const audit = (action: string, before: object | null, after: object | null) =>
        tx.auditLog.create({ data: { actorId: admin.id, action, targetType: AUDIT_TYPE[t], targetId: id, before: before ?? Prisma.JsonNull, after: after ?? Prisma.JsonNull } });
      const setHidden = (data: { hiddenAt: Date | null; hiddenReason: string | null }) =>
        t === 'review'
          ? tx.review.update({ where: { id }, data })
          : t === 'reply'
            ? tx.review.update({ where: { id }, data: { replyHiddenAt: data.hiddenAt, replyHiddenReason: data.hiddenReason } })
            : t === 'question'
              ? tx.question.update({ where: { id }, data })
              : t === 'group'
                ? tx.studyGroup.update({ where: { id }, data })
                : t === 'message'
                  ? tx.studyGroupMessage.update({ where: { id }, data })
                  : tx.answer.update({ where: { id }, data });
      if (action === 'dismiss') {
        const { count } = await tx.report.updateMany({ where: { ...target, status: 'OPEN' }, data: { status: 'DISMISSED', ...resolved } });
        if (!count) throw refuse('It has no open reports.');
        await audit('reports.dismiss', null, { reports: count });
      } else if (action === 'hide') {
        await setHidden({ hiddenAt: now, hiddenReason: reason });
        const { count } = await tx.report.updateMany({ where: { ...target, status: 'OPEN' }, data: { status: 'ACTIONED', ...resolved } });
        await audit('content.hide', { hidden: false }, { hidden: true, reason, note, reports: count });
      } else if (action === 'restore') {
        await setHidden({ hiddenAt: null, hiddenReason: null });
        await audit('content.restore', { hidden: true, reason: post.hiddenReason }, { hidden: false });
      } else {
        // Remove for good; the audit log keeps what it said. A question goes with its answers, a study group with its
        // messages, and their reports close.
        const answerIds = t === 'question' ? (await tx.answer.findMany({ where: { questionId: id }, select: { id: true } })).map((a) => a.id) : [];
        const messageIds = t === 'group' ? (await tx.studyGroupMessage.findMany({ where: { groupId: id }, select: { id: true } })).map((m) => m.id) : [];
        await tx.report.updateMany({
          where: { status: 'OPEN', OR: [target, { targetType: 'answer', targetId: { in: answerIds } }, { targetType: 'message', targetId: { in: messageIds } }] },
          data: { status: 'ACTIONED', ...resolved },
        });
        if (t === 'review') await tx.review.delete({ where: { id } });
        else if (t === 'reply')
          await tx.review.update({
            where: { id },
            data: { instructorReply: null, replyAuthorId: null, repliedAt: null, replyEditedAt: null, replyHiddenAt: null, replyHiddenReason: null },
          });
        else if (t === 'question') await tx.question.delete({ where: { id } });
        else if (t === 'group') await tx.studyGroup.delete({ where: { id } });
        else if (t === 'message') await tx.studyGroupMessage.delete({ where: { id } });
        else await tx.answer.delete({ where: { id } });
        await audit('content.remove', snapshot, { removed: true, reason, note, answers: answerIds.length || undefined, messages: messageIds.length || undefined });
      }
    });
    if (t === 'review' && action !== 'dismiss') await refreshCourseRatings([post.course.id]);
    this.logger.log(`${admin.id} ${action} ${t} ${id}`);
    if (action !== 'dismiss') await this.tell(post, action, reason, note);
    return this.queue();
  }

  /** The author is always told (in-app and by email): what was done to which post, and why. */
  private async tell(post: Post, action: 'hide' | 'remove' | 'restore', reason: ReportReason | null, note: string | null) {
    if (post.author.deleted) return;
    try {
      const because = reason ? MODERATION_REASON_TEXT[reason] : '';
      const done = { hide: 'hid', remove: 'removed', restore: 'restored' }[action];
      const title = `A moderator ${done} ${post.what}`;
      const body =
        action === 'restore'
          ? 'Everyone can see it again.'
          : `${action === 'hide' ? 'Others can’t see it now.' : 'It has been deleted.'} It was found to be ${because}.${note ? `\n\n${note}` : ''}`;
      const link = linkAfter(post, action);
      await prisma.notification.create({ data: { userId: post.authorId, type: `content.${action}`, title, body, link } });
      await this.notifications.sendEmail({
        to: post.author.email,
        template: 'content-moderated',
        data: { name: post.author.name, action, what: post.what, reason: because, note, text: post.title ?? post.body ?? '', url: `${appUrl()}${link}` },
      });
    } catch (e) {
      this.logger.warn(`The author of ${post.type} ${post.id} was not told: ${(e as Error).message}`);
    }
  }
}
