import { BadRequestException, ConflictException, ForbiddenException, HttpException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { prisma, type AdminRole, type Prisma, type UserRole } from '@qademy/db';
import {
  accountEditProblems,
  ADMIN_BULK_MAX,
  ADMIN_ROLE_NAMES,
  ADMIN_USER_LIMITS,
  cleanLine,
  reasonProblem,
  type AdminBulkAction,
  type AdminBulkResult,
  type AdminUserUpdate,
  AdminUserErrorCode,
  isStaff,
  isSuperAdmin,
  type AdminUserDetail,
  type AdminUserEvent,
  type AdminUserFilter,
  type AdminUserList,
  type AdminUserRoleFilter,
  type AdminUserRow,
  type AdminUserStatus,
  type SessionUser,
} from '@qademy/shared';
import { NotificationsService } from '../notifications/notifications.service';
import { RenewalsService } from '../commerce/renewals.service';
import { eraseAccount } from '../users/erase-account';
import { TwoStepService } from '../auth/two-step.service';

const appUrl = () => (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');
const iso = (d: Date | null | undefined) => d?.toISOString() ?? null;

const ROLE_LABEL: Record<UserRole, string> = { LEARNER: 'Learner', INSTRUCTOR: 'Instructor', ADMIN: 'Admin', BUSINESS_ADMIN: 'Business admin' };
const ADMIN_ROLE_LABEL: Record<AdminRole, string> = { SUPER_ADMIN: 'Super admin', CONTENT_MODERATOR: 'Content moderator', FINANCE: 'Finance admin', SUPPORT: 'Support admin' };
const PROVIDER_LABEL: Record<string, string> = { GOOGLE: 'Google', LINKEDIN: 'LinkedIn', GITHUB: 'GitHub' };
const EVENT_LABEL: Record<string, string> = {
  'user.suspend': 'Suspended',
  'user.reactivate': 'Reactivated',
  'user.update': 'Edited',
  'user.delete': 'Deleted by an admin',
  'account.delete': 'Deleted by its owner',
  'instructor.apply': 'Became an instructor',
  'instructor.payout': 'Changed payout details',
  'instructor.revenue-share': 'Own revenue share changed',
  'affiliate.join': 'Joined the affiliate program',
  'affiliate.suspend': 'Affiliate links suspended',
  'affiliate.reinstate': 'Affiliate links allowed again',
  'user.two-step-off': 'Two-step sign-in turned off by support',
};

/** "Learner", "Instructor", "Super admin"...: the roles as people say them. */
const roleLabels = (roles: UserRole[], adminRole: AdminRole | null) => [
  ...roles.filter((r) => r !== 'ADMIN').map((r) => ROLE_LABEL[r]),
  ...(adminRole ? [ADMIN_ROLE_LABEL[adminRole]] : roles.includes('ADMIN') ? ['Admin'] : []),
];
const TARGET_FIELDS = { id: true, name: true, email: true, emailVerifiedAt: true, avatarUrl: true, roles: true, adminRole: true, suspendedAt: true, deletedAt: true } as const;
type Target = Prisma.UserGetPayload<{ select: typeof TARGET_FIELDS }>;

const statusOf = (u: { suspendedAt: Date | null; deletedAt: Date | null }): AdminUserStatus => (u.deletedAt ? 'deleted' : u.suspendedAt ? 'suspended' : 'active');

const ROW_FIELDS = {
  id: true,
  name: true,
  email: true,
  roles: true,
  adminRole: true,
  createdAt: true,
  suspendedAt: true,
  deletedAt: true,
  _count: { select: { enrollments: true, orders: true } },
} as const;
type RowUser = Prisma.UserGetPayload<{ select: typeof ROW_FIELDS }>;

const toRow = (u: RowUser): AdminUserRow => ({
  id: u.id,
  name: u.name,
  email: u.email,
  roles: roleLabels(u.roles, u.adminRole),
  status: statusOf(u),
  createdAt: u.createdAt.toISOString(),
  suspendedAt: iso(u.suspendedAt),
  deletedAt: iso(u.deletedAt),
  enrollments: u._count.enrollments,
  orders: u._count.orders,
});

/**
 * User management (FR-ADM-001): search, view, suspend, reactivate and delete accounts.
 *
 * Suspending signs the person out everywhere and stops them logging in (with a password or a social sign-in) until an
 * admin reactivates the account; nothing else changes, so their courses, progress and purchases are there when they
 * are back. Deleting removes their personal data exactly as deleting their own account does (FR-ACC-008), keeping the
 * orders anonymously for tax. Each change is written to the audit log with the admin and the reason, and the person is
 * emailed. Nobody acts on their own account here, only a super admin acts on staff accounts, and an instructor who
 * still teaches courses can't be deleted until the courses are handed to someone else.
 */
@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly notifications: NotificationsService,
    private readonly twoStep: TwoStepService,
    private readonly renewals: RenewalsService,
  ) {}

  /** Search by name, email or exact account id; newest first, a page at a time. */
  async users(query: { q?: string; status?: AdminUserFilter; role?: AdminUserRoleFilter; page?: number }): Promise<AdminUserList> {
    const q = (query.q ?? '').trim().slice(0, ADMIN_USER_LIMITS.query);
    const pageSize = ADMIN_USER_LIMITS.pageSize;
    const where: Prisma.UserWhereInput = {};
    const and: Prisma.UserWhereInput[] = [];
    if (q) and.push({ OR: [{ id: q }, { email: { contains: q, mode: 'insensitive' } }, { name: { contains: q, mode: 'insensitive' } }] });
    switch (query.status ?? 'current') {
      case 'active':
        and.push({ deletedAt: null, suspendedAt: null });
        break;
      case 'suspended':
        and.push({ deletedAt: null, suspendedAt: { not: null } });
        break;
      case 'deleted':
        and.push({ deletedAt: { not: null } });
        break;
      default:
        and.push({ deletedAt: null });
    }
    switch (query.role ?? 'any') {
      case 'learner':
        and.push({ roles: { equals: ['LEARNER'] }, adminRole: null });
        break;
      case 'instructor':
        and.push({ roles: { has: 'INSTRUCTOR' } });
        break;
      case 'staff':
        and.push({ OR: [{ roles: { has: 'ADMIN' } }, { adminRole: { not: null } }] });
        break;
    }
    if (and.length) where.AND = and;
    const total = await prisma.user.count({ where });
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(Math.max(1, Math.floor(query.page ?? 1) || 1), pages);
    const users = await prisma.user.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], skip: (page - 1) * pageSize, take: pageSize, select: ROW_FIELDS });
    return { users: users.map(toRow), total, page, pageSize };
  }

  /** One account: who they are, how they sign in, what they bought and learn and teach, and its history. */
  async user(me: SessionUser, id: string): Promise<AdminUserDetail> {
    const u = await prisma.user.findUnique({
      where: { id },
      select: {
        ...ROW_FIELDS,
        emailVerifiedAt: true,
        passwordHash: true,
        twoStepEnabledAt: true,
        country: true,
        accounts: { select: { provider: true } },
        coursesTaught: { orderBy: { title: 'asc' }, select: { slug: true, title: true, status: true } },
        instructorProfile: { select: { termsVersion: true, termsAcceptedAt: true, payoutLabel: true, payoutUpdatedAt: true, verifiedAt: true } },
        verification: { select: { status: true, panMasked: true, submittedAt: true } },
        _count: { select: { enrollments: true, orders: true, courseDrafts: { where: { status: { not: 'APPROVED' } } } } },
      },
    });
    if (!u) throw new NotFoundException({ code: AdminUserErrorCode.NOT_FOUND, message: 'There is no account with that id.' });
    const now = new Date();
    const [sessions, lastSession, certificates, paid, events] = await Promise.all([
      prisma.session.count({ where: { userId: id, expiresAt: { gt: now } } }),
      prisma.session.findFirst({ where: { userId: id }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } }),
      Promise.all([prisma.certificate.count({ where: { enrollment: { userId: id } } }), prisma.pathCertificate.count({ where: { userId: id } })]).then(([own, paths]) => own + paths),
      prisma.order.groupBy({ by: ['currency'], where: { userId: id, status: { in: ['PAID', 'PARTIALLY_REFUNDED'] } }, _sum: { totalMinor: true }, _count: true }),
      prisma.auditLog.findMany({ where: { targetType: 'user', targetId: id }, orderBy: { createdAt: 'desc' }, take: 50, include: { actor: { select: { name: true } } } }),
    ]);
    const history: AdminUserEvent[] = events.map((e) => ({
      action: e.action,
      label: EVENT_LABEL[e.action] ?? e.action,
      by: e.actorId === id ? (e.action.startsWith('account.') || e.action.startsWith('instructor.') || e.action.startsWith('affiliate.') ? 'Themselves' : u.name) : e.actor.name,
      reason: typeof (e.after as { reason?: unknown } | null)?.reason === 'string' ? (e.after as { reason: string }).reason : null,
      at: e.createdAt.toISOString(),
    }));
    const status = statusOf(u);
    const actor = await this.actor(me);
    const why = this.refusal(actor, u);
    const deleteBlocked = u.coursesTaught.length
      ? `${u.name} teaches ${u.coursesTaught.length === 1 ? 'a course' : `${u.coursesTaught.length} courses`}. Hand ${u.coursesTaught.length === 1 ? 'it' : 'them'} to another instructor in Courses and instructors first.`
      : null;
    return {
      ...toRow(u),
      adminRole: u.adminRole,
      instructor: u.roles.includes('INSTRUCTOR'),
      emailVerified: !!u.emailVerifiedAt,
      country: u.country,
      signIns: [...(u.passwordHash ? ['Password'] : []), ...u.accounts.map((a) => PROVIDER_LABEL[a.provider] ?? a.provider)],
      lastSignInAt: iso(lastSession?.createdAt),
      twoStepOn: !!u.twoStepEnabledAt,
      activeSessions: sessions,
      certificates,
      paidOrders: paid.reduce((n, p) => n + p._count, 0),
      paid: paid.map((p) => ({ currency: p.currency, totalMinor: p._sum.totalMinor ?? 0 })),
      coursesTaught: u.coursesTaught,
      drafts: u._count.courseDrafts,
      teaching: u.instructorProfile && {
        termsVersion: u.instructorProfile.termsVersion,
        termsAcceptedAt: iso(u.instructorProfile.termsAcceptedAt),
        payoutLabel: u.instructorProfile.payoutLabel,
        payoutUpdatedAt: iso(u.instructorProfile.payoutUpdatedAt),
        verifiedAt: iso(u.instructorProfile.verifiedAt),
        // FR-ADM-009: where the identity and tax details stand, with the PAN masked.
        verification: u.verification && { status: u.verification.status, pan: u.verification.panMasked, submittedAt: u.verification.submittedAt.toISOString() },
      },
      suspendReason: status === 'suspended' ? (history.find((h) => h.action === 'user.suspend')?.reason ?? null) : null,
      history,
      can: {
        suspend: !why && status === 'active',
        reactivate: !why && status === 'suspended',
        delete: !why && status !== 'deleted' && !deleteBlocked,
        edit: !why && status !== 'deleted',
        editRoles: !why && status !== 'deleted' && actor.superAdmin,
        turnOffTwoStep: !why && status !== 'deleted' && !!u.twoStepEnabledAt,
        why,
        deleteBlocked: status === 'deleted' ? null : deleteBlocked,
      },
    };
  }

  /** Suspend: sign them out everywhere and refuse log-ins until reactivated; then email them the reason. */
  async suspend(me: SessionUser, id: string, reason: string): Promise<AdminUserDetail> {
    await this.doSuspend(me, await this.target(me, id), reason);
    return this.user(me, id);
  }

  /** Reactivate: they can log in again (their old sessions are gone, so they log in afresh); then email them. */
  async reactivate(me: SessionUser, id: string): Promise<AdminUserDetail> {
    await this.doReactivate(me, await this.target(me, id));
    return this.user(me, id);
  }

  /** Delete: the same erasure as deleting your own account, plus their unpublished drafts; then email the old address. */
  async remove(me: SessionUser, id: string, reason: string): Promise<AdminUserDetail> {
    await this.doRemove(me, await this.target(me, id), reason);
    return this.user(me, id);
  }

  /**
   * FR-ACC-006: turn off two-step sign-in for someone who can reach neither their email nor a backup code, once
   * support has checked who they are. The reason goes into the audit log, and the person is emailed. Support admins
   * may do it for learners and instructors; only a super admin for staff (who then must turn it on again).
   */
  async turnOffTwoStep(me: SessionUser, id: string, reason: string): Promise<AdminUserDetail> {
    const u = await this.target(me, id);
    const on = await prisma.user.findUniqueOrThrow({ where: { id }, select: { twoStepEnabledAt: true } });
    if (!on.twoStepEnabledAt) throw new ConflictException({ code: AdminUserErrorCode.STATE, message: `Two-step sign-in is already off for ${u.name}.` });
    const text = reason.trim();
    await prisma.auditLog.create({
      data: { actorId: me.id, action: 'user.two-step-off', targetType: 'user', targetId: u.id, before: { twoStepEnabledAt: on.twoStepEnabledAt.toISOString() }, after: { twoStepEnabledAt: null, reason: text } },
    });
    await this.twoStep.turnOffBySupport(u, text);
    this.logger.log(`Two-step sign-in turned off for ${u.id} by ${me.id}`);
    return this.user(me, id);
  }

  /**
   * Edit an account: name, email (and whether it is verified), the instructor role and, for super admins, the admin
   * role. Only what is given and different changes; the change and its note go into the history and the person is
   * emailed (at the old address too, when the email changes). Roles take effect at once, without signing them out.
   */
  async update(me: SessionUser, id: string, body: AdminUserUpdate): Promise<AdminUserDetail> {
    const u = await this.target(me, id);
    const problems = accountEditProblems(body);
    if (problems.length) throw new BadRequestException({ code: AdminUserErrorCode.INVALID, message: problems.join(' '), problems });
    const actor = await this.actor(me);
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    const lines: string[] = [];
    const data: Prisma.UserUpdateInput = {};

    const name = body.name === undefined ? undefined : cleanLine(body.name);
    if (name !== undefined && name !== u.name) {
      before.name = u.name;
      after.name = name;
      data.name = name;
      lines.push(`Name: ${u.name} → ${name}`);
    }
    const email = body.email === undefined ? undefined : body.email.trim().toLowerCase();
    const emailChanged = email !== undefined && email !== u.email.toLowerCase();
    if (emailChanged) {
      const taken = await prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' }, deletedAt: null, id: { not: id } }, select: { id: true } });
      if (taken) throw new ConflictException({ code: AdminUserErrorCode.EMAIL_TAKEN, message: 'Another account already uses that email address.' });
      before.email = u.email;
      after.email = email;
      data.email = email;
      lines.push(`Email: ${u.email} → ${email}`);
    }
    // A new address is unverified unless the admin says it is verified.
    const verified = body.emailVerified ?? (emailChanged ? false : !!u.emailVerifiedAt);
    if (verified !== !!u.emailVerifiedAt) {
      before.emailVerified = !!u.emailVerifiedAt;
      after.emailVerified = verified;
      data.emailVerifiedAt = verified ? new Date() : null;
      lines.push(verified ? 'Email address: marked as verified' : 'Email address: marked as not verified');
    }

    let roles = [...u.roles];
    if (body.instructor !== undefined && body.instructor !== roles.includes('INSTRUCTOR')) {
      if (!body.instructor) {
        const taught = await prisma.course.count({ where: { instructorId: id } });
        if (taught) throw new ConflictException({ code: AdminUserErrorCode.ROLE_BLOCKED, message: `${u.name} teaches ${taught === 1 ? 'a course' : `${taught} courses`}. Hand ${taught === 1 ? 'it' : 'them'} to another instructor before taking away the instructor role.` });
      }
      roles = body.instructor ? [...roles, 'INSTRUCTOR'] : roles.filter((r) => r !== 'INSTRUCTOR');
      lines.push(body.instructor ? 'Instructor: can now build courses' : 'Instructor: can no longer build courses');
    }
    let adminRole = u.adminRole;
    if (body.adminRole !== undefined && body.adminRole !== u.adminRole) {
      if (!actor.superAdmin) throw new ForbiddenException({ code: AdminUserErrorCode.STAFF, message: 'Only a super admin can give or take away admin roles.' });
      adminRole = body.adminRole;
      roles = adminRole ? [...new Set([...roles, 'ADMIN' as const])] : roles.filter((r) => r !== 'ADMIN');
      before.adminRole = u.adminRole;
      after.adminRole = adminRole;
      data.adminRole = adminRole;
      lines.push(`Admin role: ${u.adminRole ? ADMIN_ROLE_NAMES[u.adminRole] : 'none'} → ${adminRole ? ADMIN_ROLE_NAMES[adminRole] : 'none'}`);
    }
    if (!roles.includes('LEARNER')) roles.unshift('LEARNER');
    if (roles.join() !== u.roles.join()) {
      before.roles = u.roles;
      after.roles = roles;
      data.roles = roles;
    }
    if (!lines.length) throw new BadRequestException({ code: AdminUserErrorCode.NO_CHANGE, message: 'Nothing was changed.' });

    const note = body.note?.trim() || null;
    if (note) after.reason = note;
    await prisma.$transaction([
      prisma.user.update({ where: { id }, data }),
      prisma.auditLog.create({ data: { actorId: me.id, action: 'user.update', targetType: 'user', targetId: id, before: before as Prisma.InputJsonValue, after: after as Prisma.InputJsonValue } }),
    ]);
    this.logger.log(`Account ${id} edited by ${me.id}: ${Object.keys(after).join(', ')}`);
    const mail = { name: name ?? u.name, changes: lines, note };
    await this.mail(email ?? u.email, 'account-updated', mail, id);
    if (emailChanged) await this.mail(u.email, 'account-updated', mail, id);
    return this.user(me, id);
  }

  /**
   * One action on many accounts (at most 100). Each account goes through the same checks as on its own page; the ones
   * that can't be changed are skipped and said why. The rest are changed and emailed one by one.
   */
  async bulk(me: SessionUser, ids: string[], action: AdminBulkAction, reason?: string): Promise<AdminBulkResult[]> {
    const unique = [...new Set(ids)];
    if (!unique.length || unique.length > ADMIN_BULK_MAX) {
      throw new BadRequestException({ code: AdminUserErrorCode.INVALID, message: `Choose between 1 and ${ADMIN_BULK_MAX} accounts.` });
    }
    if (action !== 'reactivate') {
      const problem = reasonProblem(reason);
      if (problem) throw new BadRequestException({ code: AdminUserErrorCode.INVALID, message: problem });
    }
    const names = new Map((await prisma.user.findMany({ where: { id: { in: unique } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
    const results: AdminBulkResult[] = [];
    for (const id of unique) {
      let name = names.get(id) ?? id;
      try {
        const u = await this.target(me, id);
        name = u.name;
        if (action === 'suspend') await this.doSuspend(me, u, reason!);
        else if (action === 'reactivate') await this.doReactivate(me, u);
        else await this.doRemove(me, u, reason!);
        results.push({ id, name, ok: true, message: action === 'suspend' ? 'Suspended' : action === 'reactivate' ? 'Reactivated' : 'Deleted' });
      } catch (err) {
        const message = err instanceof HttpException ? String((err.getResponse() as { message?: unknown }).message ?? err.message) : 'Something went wrong.';
        if (!(err instanceof HttpException)) this.logger.error(`Bulk ${action} of ${id} failed: ${(err as Error).message}`);
        results.push({ id, name, ok: false, message });
      }
    }
    this.logger.log(`Bulk ${action} by ${me.id}: ${results.filter((r) => r.ok).length} of ${results.length} changed`);
    return results;
  }

  private async doSuspend(me: SessionUser, u: Target, reason: string) {
    if (u.suspendedAt) throw new ConflictException({ code: AdminUserErrorCode.STATE, message: `${u.name}’s account is already suspended.` });
    const now = new Date();
    const text = reason.trim();
    await prisma.$transaction([
      prisma.user.update({ where: { id: u.id }, data: { suspendedAt: now } }),
      prisma.session.deleteMany({ where: { userId: u.id } }),
      prisma.passwordResetToken.deleteMany({ where: { userId: u.id } }),
      prisma.auditLog.create({ data: { actorId: me.id, action: 'user.suspend', targetType: 'user', targetId: u.id, before: { suspendedAt: null }, after: { suspendedAt: now.toISOString(), reason: text } } }),
    ]);
    this.logger.log(`Account ${u.id} suspended by ${me.id}`);
    await this.stopRenewal(u.id);
    await this.mail(u.email, 'account-suspended', { name: u.name, reason: text }, u.id);
  }

  private async doReactivate(me: SessionUser, u: Target) {
    if (!u.suspendedAt) throw new ConflictException({ code: AdminUserErrorCode.STATE, message: `${u.name}’s account is not suspended.` });
    await prisma.$transaction([
      prisma.user.update({ where: { id: u.id }, data: { suspendedAt: null } }),
      prisma.auditLog.create({ data: { actorId: me.id, action: 'user.reactivate', targetType: 'user', targetId: u.id, before: { suspendedAt: u.suspendedAt.toISOString() }, after: { suspendedAt: null } } }),
    ]);
    this.logger.log(`Account ${u.id} reactivated by ${me.id}`);
    await this.mail(u.email, 'account-reactivated', { name: u.name, loginUrl: `${appUrl()}/login` }, u.id);
  }

  /** No more automatic charges (FR-PAY-008). If Razorpay can't be reached, the hourly check tries again. */
  private stopRenewal(userId: string) {
    return this.renewals.stopFor(userId).catch((e: unknown) => this.logger.warn(`Automatic renewal of ${userId} is still to be stopped: ${(e as Error).message}`));
  }

  private async doRemove(me: SessionUser, u: Target, reason: string) {
    const taught = await prisma.course.count({ where: { instructorId: u.id } });
    if (taught) {
      throw new ConflictException({
        code: AdminUserErrorCode.DELETE_BLOCKED,
        message: `${u.name} teaches ${taught === 1 ? 'a course' : `${taught} courses`}. Hand ${taught === 1 ? 'it' : 'them'} to another instructor in Courses and instructors first.`,
      });
    }
    const text = reason.trim();
    await this.stopRenewal(u.id);
    await eraseAccount(u, { actorId: me.id, action: 'user.delete', reason: text, drafts: true });
    this.logger.log(`Account ${u.id} deleted by ${me.id}`);
    await this.mail(u.email, 'account-closed', { name: u.name, reason: text }, u.id);
  }

  /** The account to change, if the signed-in admin may change it. */
  private async target(me: SessionUser, id: string): Promise<Target> {
    const u = await prisma.user.findUnique({
      where: { id },
      select: TARGET_FIELDS,
    });
    if (!u || u.deletedAt) throw new NotFoundException({ code: AdminUserErrorCode.NOT_FOUND, message: 'There is no account with that id, or it was deleted.' });
    const actor = await this.actor(me);
    const why = this.refusal(actor, u);
    if (why) throw new ForbiddenException({ code: u.id === me.id ? AdminUserErrorCode.SELF : AdminUserErrorCode.STAFF, message: why });
    return u;
  }

  /** Why the signed-in admin can't change this account, or null. */
  private refusal(me: { id: string; superAdmin: boolean }, u: { id: string; roles: UserRole[]; adminRole: AdminRole | null }): string | null {
    if (u.id === me.id) return 'This is your own account. Change it from your account settings.';
    if (isStaff(u.roles, u.adminRole) && !me.superAdmin) return 'Only a super admin can change, suspend or delete a staff account.';
    return null;
  }

  /** The signed-in admin, and whether they are a super admin (who may also change staff accounts). */
  private async actor(me: SessionUser) {
    const a = await prisma.user.findUniqueOrThrow({ where: { id: me.id }, select: { roles: true, adminRole: true } });
    return { id: me.id, superAdmin: isSuperAdmin(a.roles, a.adminRole) };
  }

  private async mail(to: string, template: string, data: Record<string, unknown>, id: string) {
    await this.notifications.sendEmail({ to, template, data }).catch((e: unknown) => this.logger.warn(`"${template}" email for ${id} was not queued: ${(e as Error).message}`));
  }
}

