/** Spent sign-ins, codes and links are deleted (NFR-005): suite API-RET. Runs the worker's own clean-up. */
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before } from 'node:test';
import { tc } from '../scripts/tc.mjs';
import { cleanUpSpentSignIns } from '../../apps/worker/dist/jobs/housekeeping.js';
import { assertStackUp, cleanUp, createAccount, prisma } from './helpers.mjs';

const ago = (days) => new Date(Date.now() - days * 86_400_000);
const hash = () => randomBytes(32).toString('hex');

before(assertStackUp);
after(async () => {
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-RET-01', async () => {
  const [active, gone] = [await createAccount('ret-a'), await createAccount('ret-b')];
  await prisma.session.deleteMany({ where: { userId: gone.user.id } });
  const add = (userId, made, ends) => prisma.session.create({ data: { userId, refreshTokenHash: hash(), userAgent: 'Old browser', ipAddress: '203.0.113.9', createdAt: ago(made), expiresAt: ago(ends) } });
  const old = await add(active.user.id, 80, 31);
  const recent = await add(active.user.id, 70, 29);
  const first = await add(gone.user.id, 200, 170);
  const last = await add(gone.user.id, 100, 70);
  const codes = await Promise.all([31, 29].map((d) => prisma.emailVerification.create({ data: { email: `${'tb-ret'}-${d}@qademy.test`, codeHash: hash(), expiresAt: ago(d) } })));
  const links = await Promise.all([31, 29].map((d) => prisma.passwordResetToken.create({ data: { userId: gone.user.id, tokenHash: hash(), expiresAt: ago(d) } })));

  assert.ok((await cleanUpSpentSignIns()) >= 4);
  const kept = await prisma.session.findMany({ where: { id: { in: [old, recent, first, last].map((s) => s.id) } } });
  assert.deepEqual(new Set(kept.map((s) => s.id)), new Set([recent.id, last.id]));
  // The newest of somebody who no longer comes: only the date of their last log-in.
  const only = kept.find((s) => s.id === last.id);
  assert.deepEqual([only.ipAddress, only.userAgent, only.createdAt.getTime()], [null, null, last.createdAt.getTime()]);
  assert.equal(kept.find((s) => s.id === recent.id).ipAddress, '203.0.113.9');
  assert.deepEqual((await prisma.emailVerification.findMany({ where: { id: { in: codes.map((c) => c.id) } } })).map((c) => c.id), [codes[1].id]);
  assert.deepEqual((await prisma.passwordResetToken.findMany({ where: { id: { in: links.map((l) => l.id) } } })).map((l) => l.id), [links[1].id]);
  // Those signed in stay signed in.
  assert.equal(await prisma.session.count({ where: { userId: active.user.id, expiresAt: { gt: new Date() } } }), 1);
  assert.equal(await cleanUpSpentSignIns(), 0, 'safe to run twice');
});
