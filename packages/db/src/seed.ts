/**
 * Local development seed: a test learner with a password history, for trying log-in and the
 * forgot-password flow. Run: npm run seed -w @qademy/db (re-running resets this account).
 *
 * TEST ACCOUNT (local development only, never use in production)
 *   Email:    learner@qademy.test
 *   Password: Learn@2026            (current)
 *   History, newest first: Learn@2026, Quant!2026, Study#2025  -> these three cannot be reused
 *                          Begin&2024                          -> older than the last three, may be reused
 * Reset emails arrive in Mailpit: http://localhost:8025
 */
import { prisma } from './index';
import { hashPassword } from './password-hash';

const TEST_EMAIL = 'learner@qademy.test';
// Oldest first; the last one is the current password.
const PASSWORD_TIMELINE = ['Begin&2024', 'Study#2025', 'Quant!2026', 'Learn@2026'];

async function main() {
  const hashes = [];
  for (const p of PASSWORD_TIMELINE) hashes.push(await hashPassword(p));
  const current = hashes[hashes.length - 1];

  const user = await prisma.user.upsert({
    where: { email: TEST_EMAIL },
    update: { passwordHash: current, name: 'Test Learner', emailVerifiedAt: new Date() },
    create: { email: TEST_EMAIL, passwordHash: current, name: 'Test Learner', emailVerifiedAt: new Date() },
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
