/**
 * User management in the admin console (FR-ADM-001): search, view, suspend, reactivate and delete accounts.
 *
 * Who: super admins, support admins, and admins without a narrower admin role. Content moderators and finance admins
 * don't manage accounts. Nobody acts on their own account here, and only a super admin acts on a staff account.
 */
import type { AdminRole, UserRole } from './roles';

/** A full admin: ADMIN with no narrower admin role, or a super admin. */
export const isSuperAdmin = (roles: readonly UserRole[], adminRole: AdminRole | null) =>
  roles.includes('ADMIN') && (adminRole === null || adminRole === 'SUPER_ADMIN');

/** Where someone lands after logging in when they weren't on their way to a page: super admins on Admin, others on My learning. */
export const homePathFor = (user: { canViewAudit: boolean } | null | undefined) => (user?.canViewAudit ? '/admin' : '/my-learning');

/** Can open Admin › Users: full admins, super admins and support admins. */
export const canManageUsers = (roles: readonly UserRole[], adminRole: AdminRole | null) =>
  isSuperAdmin(roles, adminRole) || (roles.includes('ADMIN') && adminRole === 'SUPPORT');

/** Staff: anyone with the ADMIN role or an admin role. */
export const isStaff = (roles: readonly UserRole[], adminRole: AdminRole | null) => roles.includes('ADMIN') || adminRole !== null;

export const ADMIN_USER_LIMITS = {
  /** The search box. */
  query: 100,
  /** Why an account is suspended or deleted: the person is told, in an email. */
  reasonMin: 10,
  reasonMax: 1000,
  pageSize: 25,
} as const;

export type AdminUserStatus = 'active' | 'suspended' | 'deleted';
/** Which accounts the list shows: active and suspended ones (the default), or only one status. */
export const ADMIN_USER_FILTERS = ['current', 'active', 'suspended', 'deleted'] as const;
export type AdminUserFilter = (typeof ADMIN_USER_FILTERS)[number];
export const ADMIN_USER_ROLES = ['any', 'learner', 'instructor', 'staff'] as const;
export type AdminUserRoleFilter = (typeof ADMIN_USER_ROLES)[number];

export const AdminUserErrorCode = {
  NOT_FOUND: 'USER_NOT_FOUND',
  SELF: 'USER_SELF',
  STAFF: 'USER_STAFF',
  STATE: 'USER_STATE',
  DELETE_BLOCKED: 'USER_DELETE_BLOCKED',
  ROLE_BLOCKED: 'USER_ROLE_BLOCKED',
  EMAIL_TAKEN: 'USER_EMAIL_TAKEN',
  INVALID: 'USER_INVALID',
  NO_CHANGE: 'USER_NO_CHANGE',
} as const;

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  /** "Learner", "Instructor", "Super admin", ... */
  roles: string[];
  status: AdminUserStatus;
  createdAt: string;
  suspendedAt: string | null;
  deletedAt: string | null;
  enrollments: number;
  orders: number;
}

export interface AdminUserList {
  users: AdminUserRow[];
  total: number;
  page: number;
  pageSize: number;
}

/** One entry of an account's history: what an admin (or the person) did to it. */
export interface AdminUserEvent {
  action: string;
  /** "Suspended", "Reactivated", "Deleted by an admin", ... */
  label: string;
  by: string;
  reason: string | null;
  at: string;
}

export interface AdminUserDetail extends AdminUserRow {
  /** For the edit form. */
  adminRole: AdminRole | null;
  instructor: boolean;
  emailVerified: boolean;
  country: string | null;
  /** "Password", "Google", ... */
  signIns: string[];
  lastSignInAt: string | null;
  /** FR-ACC-006: two-step sign-in is on. */
  twoStepOn: boolean;
  activeSessions: number;
  certificates: number;
  /** Paid orders, and what they came to (minor units, per currency). */
  paidOrders: number;
  paid: { currency: string; totalMinor: number }[];
  coursesTaught: { slug: string; title: string; status: string }[];
  drafts: number;
  /** Instructor Terms and payout details (FR-INS-001), masked; null when never given. */
  teaching: null | {
    termsVersion: string | null;
    /** Null for an affiliate who hasn't accepted them (FR-PAY-011). */
    termsAcceptedAt: string | null;
    payoutLabel: string | null;
    payoutUpdatedAt: string | null;
    verifiedAt: string | null;
    /** FR-ADM-009: the identity and tax details, the PAN masked; null before they are given. */
    verification: null | { status: 'IN_REVIEW' | 'VERIFIED' | 'REJECTED'; pan: string; submittedAt: string };
  };
  /** Why the account is suspended (from its history), while it is. */
  suspendReason: string | null;
  history: AdminUserEvent[];
  /** What the signed-in admin may do to this account, and why not. */
  can: {
    suspend: boolean;
    reactivate: boolean;
    delete: boolean;
    /** Change the name, email and instructor role. */
    edit: boolean;
    /** Give or take away an admin role: super admins only. */
    editRoles: boolean;
    /** FR-ACC-006: support turns it off for someone locked out (staff accounts: super admins only). */
    turnOffTwoStep: boolean;
    why: string | null;
    deleteBlocked: string | null;
  };
}

/** The checks on a suspend or delete reason, shared by the form and the API. */
export function reasonProblem(reason: unknown): string | null {
  const text = typeof reason === 'string' ? reason.trim() : '';
  if (text.length < ADMIN_USER_LIMITS.reasonMin) return `Give a reason of at least ${ADMIN_USER_LIMITS.reasonMin} characters; the person is told it in an email.`;
  if (text.length > ADMIN_USER_LIMITS.reasonMax) return `Keep the reason to ${ADMIN_USER_LIMITS.reasonMax} characters.`;
  return null;
}

// ------------------------------------------------------------------------------------------------ editing an account

/** Super admins (and full admins) see the whole audit log (FR-ADM-012). */
export const canViewAudit = isSuperAdmin;

export const ADMIN_ROLE_OPTIONS = ['SUPER_ADMIN', 'CONTENT_MODERATOR', 'FINANCE', 'SUPPORT'] as const;
export const ADMIN_ROLE_NAMES: Record<AdminRole, string> = {
  SUPER_ADMIN: 'Super admin',
  CONTENT_MODERATOR: 'Content moderator',
  FINANCE: 'Finance admin',
  SUPPORT: 'Support admin',
};

/** PATCH /admin/users/:id: only the fields given change. adminRole null takes away admin access. */
export interface AdminUserUpdate {
  name?: string;
  email?: string;
  emailVerified?: boolean;
  instructor?: boolean;
  adminRole?: AdminRole | null;
  /** Why (optional): kept in the history and told to the person. */
  note?: string;
}

export const ADMIN_EDIT_LIMITS = { name: 120, email: 254, note: 1000 } as const;
/** A plain address check (the same shape the sign-up form accepts). */
export const ADMIN_EMAIL = /^[^\s@"<>]+@[^\s@"<>]+\.[^\s@"<>]+$/;

/** The checks on an edit, shared by the form and the API; returns the problems, empty when fine. */
export function accountEditProblems(u: AdminUserUpdate): string[] {
  const out: string[] = [];
  if (u.name !== undefined) {
    const n = u.name.replace(/\s+/g, ' ').trim();
    if (!n) out.push('Give a name.');
    else if (n.length > ADMIN_EDIT_LIMITS.name) out.push(`Keep the name to ${ADMIN_EDIT_LIMITS.name} characters.`);
  }
  if (u.email !== undefined) {
    const e = u.email.trim();
    if (!ADMIN_EMAIL.test(e) || e.length > ADMIN_EDIT_LIMITS.email) out.push('Give a valid email address.');
    else if (/@deleted\.qademy\.invalid$/i.test(e)) out.push('That address is reserved for deleted accounts.');
  }
  if (u.adminRole !== undefined && u.adminRole !== null && !(ADMIN_ROLE_OPTIONS as readonly string[]).includes(u.adminRole)) out.push('Choose an admin role from the list.');
  if (u.note !== undefined && u.note.trim().length > ADMIN_EDIT_LIMITS.note) out.push(`Keep the note to ${ADMIN_EDIT_LIMITS.note} characters.`);
  return out;
}

// ------------------------------------------------------------------------------------------------ bulk actions

export const ADMIN_BULK_ACTIONS = ['suspend', 'reactivate', 'delete'] as const;
export type AdminBulkAction = (typeof ADMIN_BULK_ACTIONS)[number];
/** At most this many accounts in one bulk action. */
export const ADMIN_BULK_MAX = 100;

export interface AdminBulkResult {
  id: string;
  name: string;
  ok: boolean;
  /** What happened, or why it was skipped. */
  message: string;
}

// ------------------------------------------------------------------------------------------------ the audit log (FR-ADM-012)

/** What each audit action is called on screen. */
export const AUDIT_ACTION_LABELS: Record<string, string> = {
  'course.approve': 'Course approved and published',
  'course.approve-update': 'Course change approved',
  'course.edit': 'Course edited and published by a reviewer',
  'course.reject': 'Course sent back',
  'course.assign': 'Course given to an instructor',
  'course.programs': 'Course’s subscription and sale choices changed',
  'course.unpublish': 'Course unpublished',
  'course.republish': 'Course published again',
  'course.delete': 'Course deleted',
  'category.create': 'Category added',
  'category.update': 'Category renamed or moved',
  'category.reorder': 'Categories put in another order',
  'user.suspend': 'Account suspended',
  'user.reactivate': 'Account reactivated',
  'user.update': 'Account edited',
  'user.delete': 'Account deleted by an admin',
  'account.delete': 'Account deleted by its owner',
  'instructor.apply': 'Became an instructor',
  'instructor.verification.submit': 'Identity and tax details sent for checking',
  'instructor.verification.view': 'Identity and tax details opened by staff',
  'instructor.verification.approve': 'Instructor verified',
  'instructor.verification.reject': 'Instructor verification sent back',
  'instructor.payout': 'Payout details changed',
  'instructor.revenue-share': 'Instructor’s own revenue share changed',
  'revenue-share.update': 'Revenue share changed',
  'affiliate.join': 'Joined the affiliate program',
  'affiliate.suspend': 'Affiliate links suspended',
  'affiliate.reinstate': 'Affiliate links allowed again',
  'affiliate-settings.update': 'Affiliate program changed',
  'payout-settings.update': 'Payout rules changed',
  'subscription-settings.update': 'Subscription prices or share changed',
  'learning-reminders.run': 'Learning reminders sent by hand',
  'payout.run': 'Payout run started',
  'price-tier.add': 'Price tier added',
  'price-tier.remove': 'Price tier removed',
  'price-region.create': 'Price region added',
  'price-region.update': 'Price region changed',
  'price-region.delete': 'Price region removed',
  'banner.create': 'Home page banner added',
  'banner.update': 'Home page banner changed',
  'banner.delete': 'Home page banner deleted',
  'banner.reorder': 'Home page banners put in another order',
  'featured.update': 'Featured courses changed',
  'landing-page.create': 'Landing page added',
  'landing-page.update': 'Landing page changed',
  'landing-page.delete': 'Landing page deleted',
  'newsletter.create': 'Newsletter written',
  'newsletter.update': 'Newsletter changed',
  'newsletter.delete': 'Newsletter deleted',
  'newsletter.send': 'Newsletter sent',
  'newsletter.stop': 'Newsletter stopped',
  'learning-path.create': 'Learning path added',
  'learning-path.update': 'Learning path changed',
  'learning-path.delete': 'Learning path deleted',
  'skill-test.create': 'Skill test added',
  'skill-test.update': 'Skill test changed',
  'skill-test.delete': 'Skill test deleted',
  'career-track.create': 'Career track added',
  'career-track.update': 'Career track changed',
  'career-track.delete': 'Career track deleted',
  'coupon.create': 'Platform coupon made',
  'coupon.end': 'Platform coupon ended',
  'sale.create': 'Sale set up',
  'sale.end': 'Sale ended',
  'content.hide': 'Post hidden',
  'content.remove': 'Post removed',
  'content.restore': 'Post restored',
  'reports.dismiss': 'Reports dismissed',
  'payout.create': 'Instructor paid on their own',
  'payout.hold': 'Payout held',
  'payout.release': 'Payout released',
  'instructor.payouts-hold': 'Instructor’s payouts held',
  'instructor.payouts-release': 'Instructor’s payouts released',
  'user.two-step-off': 'Two-step sign-in turned off by support',
};
export const auditActionLabel = (action: string) => AUDIT_ACTION_LABELS[action] ?? action;

export const AUDIT_PAGE_SIZE = 50;
/** The most rows one CSV download holds. */
export const AUDIT_EXPORT_MAX = 5000;

export interface AuditQuery {
  /** An action ("user.suspend"), or a group: "course", "category" or "user" (accounts). */
  action?: string;
  /** Part of the name or email of who did it. */
  actor?: string;
  /** An exact target id (an account, course or draft id). */
  target?: string;
  /** Dates, YYYY-MM-DD, India time, both included. */
  from?: string;
  to?: string;
  page?: number;
}

export interface AuditEntry {
  id: string;
  at: string;
  action: string;
  label: string;
  actor: { id: string; name: string; email: string };
  target: { type: string; id: string; label: string; href: string | null };
  /** The reason or note given, when there was one. */
  reason: string | null;
  before: unknown;
  after: unknown;
}

export interface AuditPage {
  entries: AuditEntry[];
  total: number;
  page: number;
  pageSize: number;
  /** Every action in the log, for the filter. */
  actions: { action: string; label: string; count: number }[];
}

export const AUDIT_DATE = /^\d{4}-\d{2}-\d{2}$/;
