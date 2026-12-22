import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { TwoStepErrorCode, type SessionUser } from '@qademy/shared';
import type { HttpRequest, SessionService } from './session.service';

/** The signed-in user, or 401. */
export async function requireSignedIn(sessions: SessionService, req: HttpRequest): Promise<SessionUser> {
  const user = await sessions.current(req);
  if (!user) throw new UnauthorizedException({ code: 'NOT_SIGNED_IN', message: 'Log in to continue.' });
  return user;
}

/**
 * FR-ACC-006: staff must turn on two-step sign-in before using the admin screens. Their own account settings, where
 * they turn it on, stay open to them.
 */
export function requireTwoStep(user: SessionUser): SessionUser {
  if (user.mustTurnOnTwoStep) {
    throw new ForbiddenException({ code: TwoStepErrorCode.REQUIRED, message: 'Turn on two-step sign-in (Account › Signing in) to use the admin screens.' });
  }
  return user;
}

/** A signed-in instructor, or 401/403. */
export async function requireTeacher(sessions: SessionService, req: HttpRequest): Promise<SessionUser> {
  const user = await requireSignedIn(sessions, req);
  if (!user.canTeach) throw new ForbiddenException({ code: 'NOT_INSTRUCTOR', message: 'Only instructors can build courses.' });
  return user;
}

/**
 * Someone who may have a course open in the course builder: an instructor, or a reviewer editing a course directly
 * (FR-ADM-003). Which drafts they may change is decided per draft (mayChangeDraft).
 */
export async function requireBuilder(sessions: SessionService, req: HttpRequest): Promise<SessionUser> {
  const user = await requireSignedIn(sessions, req);
  if (user.canTeach) return user;
  if (!user.canReview) throw new ForbiddenException({ code: 'NOT_INSTRUCTOR', message: 'Only instructors can build courses.' });
  return requireTwoStep(user);
}

/** A draft that changes a course its author doesn't teach: a reviewer's direct edit (FR-ADM-003). */
export const isStaffEdit = (draft: { authorId: string; course: { instructorId: string } | null }) => !!draft.course && draft.course.instructorId !== draft.authorId;

/** Its author may change a draft while they still teach, or, for a reviewer's direct edit, while they are still a reviewer. */
export function mayChangeDraft(user: SessionUser, draft: { authorId: string; course: { instructorId: string } | null }): boolean {
  if (draft.authorId !== user.id) return false;
  return isStaffEdit(draft) ? user.canReview && !user.mustTurnOnTwoStep : user.canTeach;
}

/** A signed-in admin or content moderator, or 401/403. */
export async function requireReviewer(sessions: SessionService, req: HttpRequest): Promise<SessionUser> {
  const user = await requireSignedIn(sessions, req);
  if (!user.canReview) throw new ForbiddenException({ code: 'NOT_REVIEWER', message: 'Only admins and content moderators can review courses.' });
  return requireTwoStep(user);
}

/** A signed-in super admin or support admin, who manages accounts (FR-ADM-001), or 401/403. */
export async function requireUserAdmin(sessions: SessionService, req: HttpRequest): Promise<SessionUser> {
  const user = await requireSignedIn(sessions, req);
  if (!user.canManageUsers) throw new ForbiddenException({ code: 'NOT_USER_ADMIN', message: 'Only super admins and support admins can manage accounts.' });
  return requireTwoStep(user);
}

/** A signed-in super admin, who sees the whole audit log (FR-ADM-012), or 401/403. */
export async function requireAuditor(sessions: SessionService, req: HttpRequest): Promise<SessionUser> {
  const user = await requireSignedIn(sessions, req);
  if (!user.canViewAudit) throw new ForbiddenException({ code: 'NOT_AUDITOR', message: 'Only super admins can see the audit log.' });
  return requireTwoStep(user);
}

/** A signed-in finance admin or super admin, who verifies instructors' identity and tax details (FR-ADM-009), or 401/403. */
export const requireVerifier = (sessions: SessionService, req: HttpRequest) => financeOnly(sessions, req, 'NOT_VERIFIER', 'Only finance admins and super admins can verify instructors.');

/** A signed-in finance admin or super admin, who keeps the revenue share (FR-PAY-007), or 401/403. */
export const requireFinance = (sessions: SessionService, req: HttpRequest) => financeOnly(sessions, req, 'NOT_FINANCE', 'Only finance admins and super admins can see or change the revenue share.');

async function financeOnly(sessions: SessionService, req: HttpRequest, code: string, message: string): Promise<SessionUser> {
  const user = await requireSignedIn(sessions, req);
  if (!user.canVerifyInstructors) throw new ForbiddenException({ code, message });
  return requireTwoStep(user);
}

/** Any staff: an admin of any role or a content moderator (FR-ADM-008's dashboard), or 401/403. */
export async function requireStaff(sessions: SessionService, req: HttpRequest): Promise<SessionUser> {
  const user = await requireSignedIn(sessions, req);
  if (!(user.canReview || user.canManageUsers || user.canVerifyInstructors || user.canViewAudit)) {
    throw new ForbiddenException({ code: 'NOT_STAFF', message: 'Only Qademy staff can see the admin dashboard.' });
  }
  return requireTwoStep(user);
}
