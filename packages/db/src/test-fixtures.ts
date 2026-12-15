/**
 * The local test account, shared by the seed script and the test bed (tests/), so the values live in one place.
 * Local development only: never create this account in production.
 */
export const TEST_LEARNER = {
  email: 'learner@qademy.test',
  name: 'Test Learner',
  /**
   * Oldest first; the last one is the current password. The newest three cannot be reused on reset;
   * the first is older than the last three, so it may be reused.
   */
  passwordTimeline: ['Begin&2024', 'Study#2025', 'Quant!2026', 'Learn@2026'],
} as const;

/** Local test instructor: builds courses in the course builder (/instructor). Local development only. */
export const TEST_INSTRUCTOR = {
  email: 'instructor@qademy.test',
  name: 'Test Instructor',
  password: 'Teach@2026',
  // Shown on the course pages of the courses this account owns (FR-DSC-004 asks for the instructor's bio).
  headline: 'Course author for Qademy (local test account)',
  bio: 'The local test instructor. Builds courses in the course builder so they can be reviewed and published while developing Qademy.',
} as const;

/** Local test content moderator: reviews submitted courses (/admin/review). Local development only. */
export const TEST_MODERATOR = {
  email: 'moderator@qademy.test',
  name: 'Test Moderator',
  password: 'Review@2026',
} as const;

/** Local test super admin: manages accounts (/admin/users), staff ones too, and reviews courses. Local development only. */
export const TEST_SUPER_ADMIN = {
  email: 'superadmin@qademy.test',
  name: 'Test Super Admin',
  password: 'Govern@2026',
} as const;

/** Local test support admin: manages learner and instructor accounts (/admin/users), not staff ones. Local development only. */
export const TEST_SUPPORT = {
  email: 'support@qademy.test',
  name: 'Test Support',
  password: 'Assist@2026',
} as const;

/** Local test finance admin: checks instructors' identity and tax details (/admin/verifications). Local development only. */
export const TEST_FINANCE = {
  email: 'finance@qademy.test',
  name: 'Test Finance',
  password: 'Ledger@2026',
} as const;
