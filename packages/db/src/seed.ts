/**
 * Local development seed: a test learner with a password history, for trying log-in and the
 * forgot-password flow. Run: npm run seed -w @qademy/db (re-running resets this account).
 *
 * The account's email and passwords are in ./test-fixtures.ts (also used by the test bed in tests/).
 * Reset emails arrive in Mailpit: http://localhost:8025
 */
import { prisma } from './index';
import { hashPassword } from './password-hash';
import { TEST_LEARNER } from './test-fixtures';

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
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
