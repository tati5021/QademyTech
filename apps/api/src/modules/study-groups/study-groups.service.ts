import { BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import {
  ACTIVITY_TIME_ZONE,
  checkGroupMessage,
  cleanStudyGroup,
  plannedPct,
  reviewerName,
  STUDY_GROUP_LIMITS as LIMITS,
  StudyGroupErrorCode as Code,
  studyGroupProblem,
  todayIn,
  type MyStudyGroup,
  type SessionUser,
  type StudyGroupInput,
  type StudyGroupList,
  type StudyGroupMember,
  type StudyGroupMessage,
  type StudyGroupMessages,
  type StudyGroupSummary,
  type StudyGroupView,
} from '@qademy/shared';
import { ModerationService } from '../community/moderation.service';
import { openEnrolment, openNow } from '../learning/access';
import { NotificationsService } from '../notifications/notifications.service';
import { leaveGroup, lockGroup } from './leave';

type Tx = Prisma.TransactionClient;

/** Someone who opened the group this recently is looking at it (the page says so every 20 s), so isn't told of a message. */
const LOOKING_MS = 30_000;

const active = { removedAt: null, user: { suspendedAt: null, deletedAt: null } } satisfies Prisma.StudyGroupMemberWhereInput;
const courseSelect = { select: { id: true, slug: true, title: true, instructorId: true, status: true } } as const;
const groupSelect = {
  id: true,
  ownerId: true,
  name: true,
  about: true,
  size: true,
  startsOn: true,
  endsOn: true,
  hiddenAt: true,
  owner: { select: { name: true } },
  course: courseSelect,
  _count: { select: { members: { where: active } } },
} satisfies Prisma.StudyGroupSelect;
type GroupRow = Prisma.StudyGroupGetPayload<{ select: typeof groupSelect }>;
type CourseRow = GroupRow['course'];

/** Learners and the instructor take part; reviewers (admins and content moderators) only read. */
type Role = 'learner' | 'instructor' | 'staff';

const day = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
const dates = (g: StudyGroupInput) => ({ startsOn: g.startsOn ? new Date(g.startsOn) : null, endsOn: g.endsOn ? new Date(g.endsOn) : null });
const notFound = () => new NotFoundException({ code: Code.NOT_FOUND, message: 'This study group is no longer here.' });
const messageNotFound = () => new NotFoundException({ code: Code.NOT_FOUND, message: 'This message is no longer here.' });
const link = (id: string) => `/study-groups/${id}`;

/**
 * Study groups for a course (FR-COM-004). Learners enrolled in a course, and its instructor, start and join them, up to
 * three each in a course. Only members, the instructor and reviewers see a group's people and messages; other learners
 * of the course see its name, description and plan. The organiser, or the instructor, changes a group, removes people
 * and deletes it. Members are told of a new message once, until they open the group (FR-NOT-007).
 */
@Injectable()
export class StudyGroupsService {
  private readonly logger = new Logger(StudyGroupsService.name);

  constructor(
    private readonly moderation: ModerationService,
    private readonly notifications: NotificationsService,
  ) {}

  // ------------------------------------------------------------------------------------------------ access

  private async role(user: SessionUser, course: CourseRow): Promise<Role | null> {
    if (course.instructorId === user.id) return 'instructor';
    if (await openEnrolment(user.id, course.id)) return 'learner';
    return user.canReview ? 'staff' : null;
  }

  private async course(user: SessionUser, slug: string): Promise<{ course: CourseRow; role: Role }> {
    const course = await prisma.course.findFirst({ where: { slug, status: { in: ['PUBLISHED', 'UNPUBLISHED'] } }, ...courseSelect });
    const role = course && (await this.role(user, course));
    if (course && role) return { course, role };
    if (course?.status === 'PUBLISHED') throw new ForbiddenException({ code: 'NOT_ENROLLED', message: 'Enrol in this course to see its study groups and join one.' });
    throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no course at this address.' });
  }

  /** A group the person may see, and their part in it. A hidden one is there only for reviewers. */
  private async group(user: SessionUser, id: string) {
    const group = await prisma.studyGroup.findUnique({ where: { id }, select: groupSelect });
    if (!group || (group.hiddenAt && !user.canReview)) throw notFound();
    const role = await this.role(user, group.course);
    if (!role) throw notFound();
    const member = await prisma.studyGroupMember.findUnique({ where: { groupId_userId: { groupId: id, userId: user.id } } });
    const joined = !!member && !member.removedAt && role !== 'staff';
    return { group, role, joined, removed: !!member?.removedAt, canRead: joined || role === 'instructor' || user.canReview };
  }

  private async managed(user: SessionUser, id: string) {
    const g = await this.group(user, id);
    if (g.role !== 'instructor' && !(g.joined && g.group.ownerId === user.id)) throw new ForbiddenException({ code: Code.NOT_YOURS, message: 'Only the group’s organiser or the course’s instructor can do that.' });
    return g;
  }

  private async readable(user: SessionUser, id: string) {
    const g = await this.group(user, id);
    if (!g.canRead) throw new ForbiddenException({ code: Code.NOT_MEMBER, message: 'Join the group to read its messages.' });
    return g;
  }

  private joinedIn(userId: string, courseId: string, db: Tx = prisma) {
    return db.studyGroupMember.count({ where: { userId, removedAt: null, group: { courseId, hiddenAt: null } } });
  }

  // ------------------------------------------------------------------------------------------------ reading

  private summary(g: GroupRow, joined: boolean): StudyGroupSummary {
    return {
      id: g.id,
      name: g.name,
      about: g.about,
      size: g.size,
      members: g._count.members,
      startsOn: day(g.startsOn),
      endsOn: day(g.endsOn),
      byInstructor: g.ownerId === g.course.instructorId,
      organiser: reviewerName(g.owner.name),
      joined,
    };
  }

  async list(user: SessionUser, slug: string): Promise<StudyGroupList> {
    const { course, role } = await this.course(user, slug);
    const mine = new Set((await prisma.studyGroupMember.findMany({ where: { userId: user.id, removedAt: null, group: { courseId: course.id } }, select: { groupId: true } })).map((m) => m.groupId));
    const where = { courseId: course.id, hiddenAt: null };
    const [own, others] = await Promise.all([
      prisma.studyGroup.findMany({ where: { ...where, id: { in: [...mine] } }, select: groupSelect, orderBy: { createdAt: 'desc' } }),
      prisma.studyGroup.findMany({ where: { ...where, id: { notIn: [...mine] } }, select: groupSelect, orderBy: { createdAt: 'desc' }, take: LIMITS.listed }),
    ]);
    const full = (g: GroupRow) => Number(g._count.members >= g.size);
    others.sort((a, b) => full(a) - full(b)); // a stable sort: the newest first stays within each
    return {
      course: { slug: course.slug, title: course.title },
      groups: [...own.map((g) => this.summary(g, true)), ...others.map((g) => this.summary(g, false))],
      canJoin: role !== 'staff' && own.length < LIMITS.perCourse,
      joined: own.length,
    };
  }

  async view(user: SessionUser, id: string): Promise<StudyGroupView> {
    const { group: g, role, joined, removed, canRead } = await this.group(user, id);
    const [people, messages, count] = await Promise.all([canRead ? this.people(user, g) : null, canRead ? this.page(user, g) : null, this.joinedIn(user.id, g.course.id)]);
    return {
      ...this.summary(g, joined),
      course: { slug: g.course.slug, title: g.course.title },
      canWrite: !g.hiddenAt && (joined || role === 'instructor'),
      canManage: !g.hiddenAt && (role === 'instructor' || (joined && g.ownerId === user.id)),
      canJoin: !joined && !removed && !g.hiddenAt && role !== 'staff' && g._count.members < g.size && count < LIMITS.perCourse,
      hidden: !!g.hiddenAt,
      people,
      messages,
      plannedPct: plannedPct(day(g.startsOn), day(g.endsOn), todayIn(ACTIVITY_TIME_ZONE)),
    };
  }

  private async people(user: SessionUser, g: GroupRow): Promise<StudyGroupMember[]> {
    const rows = await prisma.studyGroupMember.findMany({ where: { groupId: g.id, ...active }, orderBy: [{ joinedAt: 'asc' }, { id: 'asc' }], select: { id: true, userId: true, user: { select: { name: true, avatarUrl: true } } } });
    const progress = new Map((await prisma.enrollment.findMany({ where: { courseId: g.course.id, userId: { in: rows.map((r) => r.userId) } }, select: { userId: true, progressPct: true } })).map((e) => [e.userId, Math.round(e.progressPct)]));
    return rows
      .map((r) => ({
        id: r.id,
        name: reviewerName(r.user.name),
        avatarUrl: r.user.avatarUrl,
        you: r.userId === user.id,
        organiser: r.userId === g.ownerId,
        instructor: r.userId === g.course.instructorId,
        progressPct: progress.get(r.userId) ?? null,
      }))
      .sort((a, b) => Number(b.organiser) - Number(a.organiser));
  }

  private async page(user: SessionUser, g: GroupRow, before?: string): Promise<StudyGroupMessages> {
    const from = before ? await prisma.studyGroupMessage.findFirst({ where: { id: before, groupId: g.id }, select: { id: true, createdAt: true } }) : null;
    if (before && !from) throw messageNotFound();
    const rows = await prisma.studyGroupMessage.findMany({
      where: { groupId: g.id, hiddenAt: null, ...(from ? { OR: [{ createdAt: { lt: from.createdAt } }, { createdAt: from.createdAt, id: { lt: from.id } }] } : {}) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: LIMITS.pageSize + 1,
      select: { id: true, body: true, createdAt: true, userId: true, user: { select: { name: true, avatarUrl: true } } },
    });
    const shown = rows.slice(0, LIMITS.pageSize);
    return {
      messages: shown.map(
        (m): StudyGroupMessage => ({
          id: m.id,
          body: m.body,
          createdAt: m.createdAt.toISOString(),
          author: { name: reviewerName(m.user.name), avatarUrl: m.user.avatarUrl, instructor: m.userId === g.course.instructorId },
          own: m.userId === user.id,
        }),
      ),
      nextCursor: rows.length > shown.length ? shown.at(-1)!.id : null,
    };
  }

  async messages(user: SessionUser, id: string, before?: string): Promise<StudyGroupMessages> {
    return this.page(user, (await this.readable(user, id)).group, before);
  }

  /** The reader's groups in courses open to them, those with something new first. */
  async mine(user: SessionUser): Promise<MyStudyGroup[]> {
    const rows = await prisma.studyGroupMember.findMany({
      where: { userId: user.id, removedAt: null, group: { hiddenAt: null, course: { OR: [{ instructorId: user.id }, { enrollments: { some: { userId: user.id, ...openNow() } } }] } } },
      orderBy: { joinedAt: 'desc' },
      select: { seenAt: true, group: { select: { id: true, name: true, course: { select: { slug: true, title: true } }, _count: { select: { members: { where: active } } } } } },
    });
    const unread = await Promise.all(rows.map((r) => prisma.studyGroupMessage.count({ where: { groupId: r.group.id, hiddenAt: null, userId: { not: user.id }, createdAt: { gt: r.seenAt } } })));
    return rows.map((r, i) => ({ id: r.group.id, name: r.group.name, course: r.group.course, members: r.group._count.members, unread: unread[i]! })).sort((a, b) => Number(b.unread > 0) - Number(a.unread > 0));
  }

  async seen(user: SessionUser, id: string): Promise<{ ok: true }> {
    await prisma.studyGroupMember.updateMany({ where: { groupId: id, userId: user.id, removedAt: null }, data: { seenAt: new Date() } });
    return { ok: true };
  }

  // ------------------------------------------------------------------------------------------------ joining

  private checked(body: unknown, members = 0): StudyGroupInput {
    const g = cleanStudyGroup(body);
    const problem = studyGroupProblem(g, members);
    if (problem) throw new BadRequestException({ code: Code.INVALID, message: problem });
    return g;
  }

  /** One at a time for each person, so that several clicks can't take them over the limit. */
  private async roomForMore(tx: Tx, userId: string, courseId: string) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`study-groups:${userId}`}))`;
    if ((await this.joinedIn(userId, courseId, tx)) >= LIMITS.perCourse) throw new ConflictException({ code: Code.LIMIT, message: `You can be in ${LIMITS.perCourse} study groups in a course. Leave one first.` });
  }

  async create(user: SessionUser, slug: string, body: unknown): Promise<StudyGroupView> {
    const { course, role } = await this.course(user, slug);
    if (role === 'staff') throw new ForbiddenException({ code: 'NOT_ENROLLED', message: 'Enrol in this course to start a study group.' });
    const g = this.checked(body);
    const { id } = await prisma.$transaction(async (tx) => {
      await this.roomForMore(tx, user.id, course.id);
      return tx.studyGroup.create({ data: { courseId: course.id, ownerId: user.id, name: g.name, about: g.about, size: g.size, ...dates(g), members: { create: { userId: user.id } } }, select: { id: true } });
    });
    this.logger.log(`${user.id} started study group ${id} in ${course.slug}`);
    return this.view(user, id);
  }

  async join(user: SessionUser, id: string): Promise<StudyGroupView> {
    const { group, role, joined, removed } = await this.group(user, id);
    if (group.hiddenAt) throw notFound();
    if (role === 'staff') throw new ForbiddenException({ code: 'NOT_ENROLLED', message: 'Enrol in this course to join its study groups.' });
    if (removed) throw new ForbiddenException({ code: Code.REMOVED, message: 'You were removed from this group, so you can’t join it again.' });
    if (joined) return this.view(user, id);
    await prisma.$transaction(async (tx) => {
      await this.roomForMore(tx, user.id, group.course.id);
      await lockGroup(tx, id);
      const now = await tx.studyGroup.findUnique({ where: { id }, select: { size: true, members: { select: { userId: true, removedAt: true } } } });
      if (!now) throw notFound();
      if (now.members.some((m) => m.userId === user.id)) return; // another click got here first
      if (now.members.filter((m) => !m.removedAt).length >= now.size) throw new ConflictException({ code: Code.FULL, message: 'This group is full. Join another, or start your own.' });
      await tx.studyGroupMember.create({ data: { groupId: id, userId: user.id } });
    });
    return this.view(user, id);
  }

  async leave(user: SessionUser, id: string): Promise<{ left: true }> {
    const { group, joined } = await this.group(user, id);
    if (!joined) throw new ConflictException({ code: Code.NOT_MEMBER, message: 'You aren’t in this group.' });
    const { newOwnerId } = await prisma.$transaction((tx) => leaveGroup(tx, id, user.id));
    if (newOwnerId) await this.notifications.notify('study-groups', 'group.organiser', [{ userId: newOwnerId, title: `You now run the study group “${group.name}”`, body: 'Its organiser left, and you have been in it the longest.', link: link(id) }]);
    return { left: true };
  }

  // ------------------------------------------------------------------------------------------------ running it

  async update(user: SessionUser, id: string, body: unknown): Promise<StudyGroupView> {
    await this.managed(user, id);
    await prisma.$transaction(async (tx) => {
      await lockGroup(tx, id);
      const g = this.checked(body, await tx.studyGroupMember.count({ where: { groupId: id, removedAt: null } }));
      await tx.studyGroup.update({ where: { id }, data: { name: g.name, about: g.about, size: g.size, ...dates(g) } });
    });
    return this.view(user, id);
  }

  async remove(user: SessionUser, id: string): Promise<{ deleted: true }> {
    const { group } = await this.managed(user, id);
    const others = await prisma.studyGroupMember.findMany({ where: { groupId: id, ...active, userId: { not: user.id } }, select: { userId: true } });
    await prisma.studyGroup.deleteMany({ where: { id } });
    this.logger.log(`${user.id} deleted study group ${id}`);
    await this.notifications.notify('study-groups', 'group.deleted', others.map((o) => ({ userId: o.userId, title: `The study group “${group.name}” was deleted`, body: `You can join or start another one in “${group.course.title}”.`, link: `/courses/${group.course.slug}/study-groups`, ctaLabel: 'See the study groups' })));
    return { deleted: true };
  }

  async removeMember(user: SessionUser, id: string, memberId: string): Promise<StudyGroupView> {
    const { group } = await this.managed(user, id);
    const member = await prisma.$transaction(async (tx) => {
      await lockGroup(tx, id);
      const m = await tx.studyGroupMember.findFirst({ where: { id: memberId, groupId: id, removedAt: null }, select: { userId: true, group: { select: { ownerId: true } } } });
      if (!m) throw new NotFoundException({ code: Code.NOT_FOUND, message: 'They are no longer in the group.' });
      if (m.userId === m.group.ownerId || m.userId === user.id) throw new ConflictException({ code: Code.INVALID, message: 'The organiser can’t be removed.' });
      await tx.studyGroupMember.update({ where: { id: memberId }, data: { removedAt: new Date() } });
      return m;
    });
    await this.notifications.notify('study-groups', 'group.removed', [{ userId: member.userId, title: `You were removed from the study group “${group.name}”`, body: `You can join or start another one in “${group.course.title}”.`, link: `/courses/${group.course.slug}/study-groups`, ctaLabel: 'See the study groups' }]);
    return this.view(user, id);
  }

  // ------------------------------------------------------------------------------------------------ messages

  async write(user: SessionUser, id: string, body: unknown): Promise<StudyGroupMessages> {
    const { group, role, joined } = await this.readable(user, id);
    if (group.hiddenAt) throw notFound();
    if (!joined && role !== 'instructor') throw new ForbiddenException({ code: Code.NOT_MEMBER, message: 'Join the group to write in it.' });
    const checked = checkGroupMessage(body);
    if (!checked.ok) throw new BadRequestException({ code: Code.INVALID, message: checked.message });
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`study-groups:${user.id}`}))`;
      if ((await tx.studyGroupMessage.count({ where: { userId: user.id, createdAt: { gt: new Date(Date.now() - 3_600_000) } } })) >= LIMITS.messagesPerHour)
        throw new HttpException({ code: Code.TOO_MANY_MESSAGES, message: `You can write ${LIMITS.messagesPerHour} messages an hour. Please try again later.` }, HttpStatus.TOO_MANY_REQUESTS);
      await tx.studyGroupMessage.create({ data: { groupId: id, userId: user.id, body: checked.body } });
    });
    await this.seen(user, id);
    await this.tell(user, group, checked.body);
    return this.page(user, group);
  }

  /** Tell the members who aren't looking at the group, once each until they next open it. */
  private async tell(author: SessionUser, group: GroupRow, body: string) {
    try {
      const now = new Date();
      const taken = await prisma.$queryRaw<{ userId: string }[]>`
        UPDATE "StudyGroupMember" SET "notifiedAt" = ${now}
        WHERE "groupId" = ${group.id} AND "userId" <> ${author.id} AND "removedAt" IS NULL
          AND "seenAt" < ${new Date(now.getTime() - LOOKING_MS)} AND ("notifiedAt" IS NULL OR "notifiedAt" <= "seenAt")
        RETURNING "userId"`;
      const ids = taken.map((t) => t.userId);
      const open = await prisma.user.findMany({
        where: { id: { in: ids }, suspendedAt: null, OR: [{ id: group.course.instructorId }, { enrollments: { some: { courseId: group.course.id, ...openNow(now) } } }] },
        select: { id: true },
      });
      const text = body.length > 300 ? `${body.slice(0, 300).trimEnd()}…` : body;
      await this.notifications.notify('study-groups', 'group.message', open.map((u) => ({ userId: u.id, title: `${reviewerName(author.name)} wrote in “${group.name}”`, body: text, link: link(group.id), ctaLabel: 'Open the group' })));
    } catch (e) {
      this.logger.warn(`Members of study group ${group.id} were not told of a message: ${(e as Error).message}`);
    }
  }

  async removeMessage(user: SessionUser, id: string, messageId: string): Promise<{ deleted: true }> {
    await this.readable(user, id);
    const { count } = await prisma.studyGroupMessage.deleteMany({ where: { id: messageId, groupId: id, userId: user.id, hiddenAt: null } });
    if (!count) throw messageNotFound();
    return { deleted: true };
  }

  /** Report a group, or a message in one, as inappropriate (FR-COM-006): learners and the instructor, never their own. */
  async report(user: SessionUser, id: string, messageId: string | null, body: unknown) {
    const { group, role } = messageId ? await this.readable(user, id) : await this.group(user, id);
    if (role === 'staff') throw new ForbiddenException({ code: 'NOT_ENROLLED', message: 'Only learners of this course and its instructor report its study groups.' });
    if (!messageId) return this.moderation.file(user, 'group', group.id, group.ownerId, body);
    const m = await prisma.studyGroupMessage.findFirst({ where: { id: messageId, groupId: id, hiddenAt: null }, select: { id: true, userId: true } });
    if (!m) throw messageNotFound();
    return this.moderation.file(user, 'message', m.id, m.userId, body);
  }
}
