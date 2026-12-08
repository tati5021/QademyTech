/** User roles (FRD section 2). One account can hold several roles. */
export const UserRole = {
  LEARNER: 'LEARNER',
  INSTRUCTOR: 'INSTRUCTOR',
  ADMIN: 'ADMIN',
  BUSINESS_ADMIN: 'BUSINESS_ADMIN',
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

/** Admin permission groups (FR-ADM-011). */
export const AdminRole = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  CONTENT_MODERATOR: 'CONTENT_MODERATOR',
  FINANCE: 'FINANCE',
  SUPPORT: 'SUPPORT',
} as const;
export type AdminRole = (typeof AdminRole)[keyof typeof AdminRole];
