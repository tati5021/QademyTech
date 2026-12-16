/**
 * Local development seed: a test learner with a password history, for trying log-in and the
 * forgot-password flow, and a test instructor and content moderator for the course builder and its review.
 * Run: npm run seed -w @qademy/db (re-running resets these accounts).
 *
 * The account's email and passwords are in ./test-fixtures.ts (also used by the test bed in tests/).
 * Reset emails arrive in Mailpit: http://localhost:8025
 */
import { prisma } from './index';
import { hashPassword } from './password-hash';
import { TEST_FINANCE, TEST_INSTRUCTOR, TEST_LEARNER, TEST_MODERATOR, TEST_SUPER_ADMIN, TEST_SUPPORT } from './test-fixtures';

const TEST_EMAIL = TEST_LEARNER.email;
// Oldest first; the last one is the current password.
const PASSWORD_TIMELINE = TEST_LEARNER.passwordTimeline;

async function main() {
  const hashes = [];
  for (const p of PASSWORD_TIMELINE) hashes.push(await hashPassword(p));
  const current = hashes[hashes.length - 1];

  const user = await prisma.user.upsert({
    where: { email: TEST_EMAIL },
    update: { passwordHash: current, name: TEST_LEARNER.name, emailVerifiedAt: new Date() },
    create: { email: TEST_EMAIL, passwordHash: current, name: TEST_LEARNER.name, emailVerifiedAt: new Date() },
  });

  await prisma.passwordHistory.deleteMany({ where: { userId: user.id } });
  await prisma.passwordResetToken.deleteMany({ where: { userId: user.id } });
  const start = Date.now() - hashes.length * 24 * 60 * 60 * 1000;
  for (const [i, passwordHash] of hashes.entries()) {
    await prisma.passwordHistory.create({
      data: { userId: user.id, passwordHash, createdAt: new Date(start + i * 24 * 60 * 60 * 1000) },
    });
  }

  console.log(`Seeded ${TEST_EMAIL} with ${hashes.length} passwords in its history.`);

  // An instructor for the course builder and a content moderator to review what they submit.
  for (const [who, roles, adminRole] of [
    [TEST_INSTRUCTOR, ['LEARNER', 'INSTRUCTOR'], null],
    [TEST_MODERATOR, ['LEARNER', 'ADMIN'], 'CONTENT_MODERATOR'],
    [TEST_SUPER_ADMIN, ['LEARNER', 'ADMIN'], 'SUPER_ADMIN'],
    [TEST_SUPPORT, ['LEARNER', 'ADMIN'], 'SUPPORT'],
    [TEST_FINANCE, ['LEARNER', 'ADMIN'], 'FINANCE'],
  ] as const) {
    const passwordHash = await hashPassword(who.password);
    const profile = 'bio' in who ? { headline: who.headline, bio: who.bio } : {};
    // Staff must use two-step sign-in (FR-ACC-006): theirs is on, so their sign-in codes arrive in Mailpit.
    const twoStep = adminRole ? { twoStepEnabledAt: new Date() } : { twoStepEnabledAt: null };
    const data = { name: who.name, ...profile, passwordHash, emailVerifiedAt: new Date(), roles: [...roles], adminRole, ...twoStep };
    await prisma.user.upsert({ where: { email: who.email }, update: data, create: { email: who.email, ...data } });
    console.log(`Seeded ${who.email} (${roles.join(', ')}${adminRole ? `, ${adminRole}` : ''}).`);
  }

  // The test instructor has accepted the Instructor Terms and given payout details (FR-INS-001): a made-up UPI ID,
  // kept as the local sandbox provider would keep it (a token and a masked label).
  const instructor = await prisma.user.findUniqueOrThrow({ where: { email: TEST_INSTRUCTOR.email }, select: { id: true } });
  const payout = { payoutAccountRef: 'sandbox:fa_seededinstructor', payoutMethod: 'UPI', payoutLabel: 'UPI ID te•••@okhdfcbank', payoutHolder: null, payoutUpdatedAt: new Date() } as const;
  // The version is INSTRUCTOR_TERMS_VERSION in @qademy/shared (which this package does not depend on); keep them the same.
  const terms = { termsAcceptedAt: new Date(), termsVersion: '2026-12-13' };
  await prisma.instructorProfile.upsert({ where: { userId: instructor.id }, update: { ...payout, ...terms }, create: { userId: instructor.id, ...payout, ...terms } });
  console.log(`Seeded ${TEST_INSTRUCTOR.email}'s Instructor Terms and payout details.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
