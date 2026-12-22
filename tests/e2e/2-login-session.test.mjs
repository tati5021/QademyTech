import assert from 'node:assert/strict';
import { randomBytes, scryptSync } from 'node:crypto';
import { after, before } from 'node:test';
import { tc } from '../scripts/tc.mjs';
import { api, assertStackUp, cleanUp, createAccount, login, prisma, reseed, sha256, TEST_LEARNER, uniqueEmail } from './helpers.mjs';

const current = () => TEST_LEARNER.passwordTimeline.at(-1);
let account; // a throwaway account for the wrong-password checks, so the seeded one is never locked

before(async () => {
  await assertStackUp();
  await reseed();
  account = await createAccount('login');
});
after(async () => {
  await cleanUp();
  await prisma.$disconnect();
});

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

tc('API-LOG-01', async () => {
  const res = await login(TEST_LEARNER.email, current());
  assert.equal(res.status, 200);
  assert.equal(res.body.user.email, TEST_LEARNER.email);
  assert.equal(res.body.user.name, TEST_LEARNER.name);
  assert.equal(res.body.user.initials, 'TL');
  assert.ok(res.session, 'a qademy_session cookie is set');
  assert.equal(res.session.attributes.httponly, true);
  assert.equal(String(res.session.attributes.samesite).toLowerCase(), 'lax');

  const me = await api('GET', '/auth/me', { session: res.session.value });
  assert.equal(me.status, 200);
  assert.deepEqual(me.body.user, res.body.user);
});

tc('API-LOG-02', async () => {
  const res = await login(TEST_LEARNER.email.toUpperCase(), current());
  assert.equal(res.status, 200);
  assert.equal(res.body.user.email, TEST_LEARNER.email);
});

tc('API-LOG-03', async () => {
  const wrong = await login(account.email, `${account.password}x`);
  const unknown = await login(uniqueEmail('nobody'), account.password);
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.deepEqual(wrong.body, unknown.body, 'the two replies are identical');
  assert.equal(wrong.body.code, 'INVALID_CREDENTIALS');
  assert.equal(wrong.body.message, 'The email or password is incorrect.');
  assert.equal(wrong.session, undefined);
  // A success clears the failure count, so later tests start from zero.
  assert.equal((await login(account.email, account.password)).status, 200);
});

tc('API-LOG-04', async () => {
  const wrongTimes = [];
  const unknownTimes = [];
  for (let i = 0; i < 3; i++) {
    wrongTimes.push((await login(account.email, `${account.password}x`)).ms);
    unknownTimes.push((await login(uniqueEmail('timing'), account.password)).ms);
  }
  assert.equal((await login(account.email, account.password)).status, 200, 'reset the failure count');
  const ratio = median(unknownTimes) / median(wrongTimes);
  assert.ok(ratio > 1 / 3 && ratio < 3, `unknown-email median ${median(unknownTimes).toFixed(0)} ms vs wrong-password median ${median(wrongTimes).toFixed(0)} ms`);
});

tc('API-LOG-05', async () => {
  const email = uniqueEmail('lockout');
  for (let i = 1; i <= 5; i++) assert.equal((await login(email, 'Wrong#123')).status, 401, `failure ${i}`);
  const locked = await login(email, 'Wrong#123');
  assert.equal(locked.status, 429);
  assert.equal(locked.body.code, 'TOO_MANY_ATTEMPTS');
  assert.ok(locked.body.retryAfterSeconds > 0 && locked.body.retryAfterSeconds <= 15 * 60, `retryAfterSeconds ${locked.body.retryAfterSeconds}`);
  assert.match(locked.body.message, /reset your password/);
});

tc('API-LOG-06', async () => {
  assert.equal((await api('POST', '/auth/login', { body: { email: 'not-an-email', password: 'Whatever#1' } })).status, 400);
  assert.equal((await api('POST', '/auth/login', { body: { email: TEST_LEARNER.email, password: '' } })).status, 400);
  assert.equal((await api('POST', '/auth/login', { body: {} })).status, 400);
});

tc('API-LOG-07', async () => {
  assert.deepEqual((await api('GET', '/auth/me')).body, { user: null });
  assert.deepEqual((await api('GET', '/auth/me', { session: 'made-up-token' })).body, { user: null });
});

tc('API-LOG-08', async () => {
  const { session } = await login(account.email, account.password);
  const row = await prisma.session.findUnique({ where: { refreshTokenHash: sha256(session.value) } });
  assert.ok(row, 'the Session row is found by the SHA-256 of the cookie value');
  assert.equal(await prisma.session.count({ where: { refreshTokenHash: session.value } }), 0, 'the token itself is not stored');
  const days = (row.expiresAt - row.createdAt) / 86_400_000;
  assert.ok(Math.abs(days - 30) < 0.01, `session lasts ${days} days`);
});

tc('API-LOG-09', async () => {
  const { session } = await login(account.email, account.password);
  const hash = sha256(session.value);
  await prisma.session.update({ where: { refreshTokenHash: hash }, data: { expiresAt: new Date(Date.now() - 1000) } });
  assert.deepEqual((await api('GET', '/auth/me', { session: session.value })).body, { user: null });
  assert.equal(await prisma.session.count({ where: { refreshTokenHash: hash } }), 0, 'the expired session is deleted');
});

tc('API-LOG-10', async () => {
  const { session } = await login(account.email, account.password);
  const res = await api('POST', '/auth/logout', { session: session.value });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { ok: true });
  const cleared = res.setCookies.find((c) => c.startsWith('qademy_session='));
  assert.ok(cleared, 'the cookie is cleared');
  assert.match(cleared, /qademy_session=;/);
  assert.match(cleared, /Expires=Thu, 01 Jan 1970/);
  assert.deepEqual((await api('GET', '/auth/me', { session: session.value })).body, { user: null }, 'the old cookie no longer works');
  assert.equal(await prisma.session.count({ where: { refreshTokenHash: sha256(session.value) } }), 0);
});

tc('API-LOG-11', async () => {
  const user = await prisma.user.findUnique({ where: { email: account.email }, select: { id: true } });
  const hashes = async () => ({
    current: (await prisma.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } })).passwordHash,
    history: (await prisma.passwordHistory.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'asc' } })).map((h) => h.passwordHash),
  });
  const oldHash = (password) => {
    const salt = randomBytes(16);
    return ['scrypt', 16384, 8, 1, salt.toString('base64url'), scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString('base64url')].join('$');
  };
  const old = oldHash(account.password);
  const earlier = oldHash('Earlier#1');
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: old } });
  await prisma.passwordHistory.deleteMany({ where: { userId: user.id } });
  await prisma.passwordHistory.create({ data: { userId: user.id, passwordHash: earlier, createdAt: new Date(Date.now() - 86_400_000) } });
  await prisma.passwordHistory.create({ data: { userId: user.id, passwordHash: old, createdAt: new Date() } });

  assert.equal((await login(account.email, `${account.password}x`)).status, 401);
  assert.deepEqual(await hashes(), { current: old, history: [earlier, old] }, 'a wrong password changes nothing');

  assert.equal((await login(account.email, account.password)).status, 200);
  const after = await hashes();
  assert.match(after.current, /^scrypt\$16384\$8\$5\$/);
  assert.deepEqual(after.history, [earlier, after.current], 'the history keeps the new hash, and earlier passwords as they were');

  assert.equal((await login(account.email, account.password)).status, 200, 'the same password still works');
  assert.deepEqual(await hashes(), after, 'a hash with the present settings is left alone');
});
