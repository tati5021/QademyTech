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
} as const;

/** Local test content moderator: reviews submitted courses (/admin/review). Local development only. */
export const TEST_MODERATOR = {
  email: 'moderator@qademy.test',
  name: 'Test Moderator',
  password: 'Review@2026',
} as const;
