import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before } from 'node:test';
import { tc } from '../scripts/tc.mjs';
import { api, assertStackUp, cleanUp, inbox, login, prisma, reseed, resetTokenFrom, sha256, sleep, TEST_LEARNER, uniqueEmail, waitForMail } from './helpers.mjs';

// These tests change the seeded account's password, so it is reset before and after.
const { email, passwordTimeline } = TEST_LEARNER;
const [oldest, ...lastThree] = passwordTimeline; // oldest may be reused; the last three may not
const RESET_SUBJECT = 'Reset your Qademy password';
const CHANGED_SUBJECT = 'Your Qademy password was changed';

let token; // the link from API-PWR-02, used by the following cases
let resetMailsBefore;

before(async () => {
  await assertStackUp();
  await reseed();
  resetMailsBefore = (await inbox(email, RESET_SUBJECT)).length;
});
after(async () => {
  await reseed();
  await cleanUp();
  await prisma.$disconnect();
});

const check = (t) => api('POST', '/auth/password/reset/check', { body: { token: t } });
const reset = (t, password) => api('POST', '/auth/password/reset', { body: { token: t, password } });
/** Move the account's reset links back in time, past the 60-second wait between emails. */
const backdateLinks = async () => {
  const user = await prisma.user.findUnique({ where: { email } });
  await prisma.$executeRaw`UPDATE "PasswordResetToken" SET "createdAt" = "createdAt" - interval '61 seconds' WHERE "userId" = ${user.id}`;
};

tc('API-PWR-01', async () => {
  const nobody = uniqueEmail('noaccount');
  const res = await api('POST', '/auth/password/forgot', { body: { email: nobody } });
  assert.equal(res.status, 202);
  assert.deepEqual(res.body, { ok: true });
  await sleep(5000);
  assert.equal((await inbox(nobody)).length, 0, 'no email was sent');
});

tc('API-PWR-02', async () => {
  const unknown = await api('POST', '/auth/password/forgot', { body: { email: uniqueEmail('compare') } });
  const res = await api('POST', '/auth/password/forgot', { body: { email } });
  assert.equal(res.status, 202);
  assert.deepEqual(res.body, unknown.body, 'same reply as for an unknown email');

  const [mail] = await waitForMail(email, { subject: RESET_SUBJECT, count: resetMailsBefore + 1 });
  token = resetTokenFrom(mail);
  assert.ok(token && token.length >= 40, 'the email holds a /reset-password?token= link');
  assert.match(mail.text, /expires in 30 minutes/);

  const user = await prisma.user.findUnique({ where: { email } });
  const row = await prisma.passwordResetToken.findFirst({ where: { userId: user.id }, orderBy: { createdAt: 'desc' } });
  assert.equal(row.tokenHash, sha256(token), 'only the SHA-256 of the link is stored');
  const minutes = (row.expiresAt - row.createdAt) / 60_000;
  assert.ok(Math.abs(minutes - 30) < 0.1, `link valid for ${minutes} minutes`);
});

tc('API-PWR-03', async () => {
  const res = await api('POST', '/auth/password/forgot', { body: { email } });
  assert.equal(res.status, 202);
  await sleep(3000);
  assert.equal((await inbox(email, RESET_SUBJECT)).length, resetMailsBefore + 1, 'still only one new reset email');
});

tc('API-PWR-04', async () => {
  const res = await check(token);
  assert.equal(res.status, 200);
  assert.equal(res.body.valid, true);
  const [local, domain] = email.split('@');
  assert.equal(res.body.email, `${local.slice(0, 2)}${'•'.repeat(local.length - 2)}@${domain}`);
});

tc('API-PWR-05', async () => {
  assert.deepEqual((await check(randomBytes(32).toString('base64url'))).body, { valid: false });
  assert.equal((await check('short')).status, 400);
});

tc('API-PWR-06', async () => {
  const res = await reset(token, 'password1');
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'PASSWORD_RULES');
  assert.deepEqual([...res.body.failed].sort(), ['special', 'uppercase']);
  assert.equal((await check(token)).body.valid, true, 'the link still works');
});

tc('API-PWR-07', async () => {
  for (const [i, previous] of lastThree.entries()) {
    const res = await reset(token, previous);
    assert.equal(res.status, 400, `password ${i + 1} of the last three`);
    assert.equal(res.body.code, 'PASSWORD_REUSED');
    assert.deepEqual(res.body.failed, ['history']);
  }
  assert.equal((await check(token)).body.valid, true, 'the link still works');
});

tc('API-PWR-08', async () => {
  const user = await prisma.user.findUnique({ where: { email } });
  const row = await prisma.passwordResetToken.findFirst({ where: { userId: user.id, tokenHash: sha256(token) } });
  await prisma.passwordResetToken.update({ where: { id: row.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  try {
    assert.deepEqual((await check(token)).body, { valid: false });
    const res = await reset(token, oldest);
    assert.equal(res.status, 400);
    assert.equal(res.body.code, 'RESET_TOKEN_INVALID');
  } finally {
    await prisma.passwordResetToken.update({ where: { id: row.id }, data: { expiresAt: row.expiresAt } });
  }
  assert.equal((await check(token)).body.valid, true, 'restored for the next cases');
});

tc('API-PWR-09', async () => {
  await backdateLinks();
  const before = (await inbox(email, RESET_SUBJECT)).length;
  assert.equal((await api('POST', '/auth/password/forgot', { body: { email } })).status, 202);
  const [mail] = await waitForMail(email, { subject: RESET_SUBJECT, count: before + 1 });
  const newer = resetTokenFrom(mail);
  assert.notEqual(newer, token);
  assert.equal((await check(token)).body.valid, false, 'the older link stopped working');
  assert.equal((await check(newer)).body.valid, true, 'the newest link works');
  token = newer;
});

tc('API-PWR-10', async () => {
  const signedIn = await login(email, lastThree.at(-1));
  assert.equal(signedIn.status, 200, 'a session from before the reset');
  const changedBefore = (await inbox(email, CHANGED_SUBJECT)).length;

  const res = await reset(token, oldest);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { ok: true });

  assert.deepEqual((await api('GET', '/auth/me', { session: signedIn.session.value })).body, { user: null }, 'signed out everywhere');
  const user = await prisma.user.findUnique({ where: { email } });
  assert.equal(await prisma.session.count({ where: { userId: user.id } }), 0);
  const [mail] = await waitForMail(email, { subject: CHANGED_SUBJECT, count: changedBefore + 1 });
  assert.match(mail.text, /\/login/);
});

tc('API-PWR-11', async () => {
  assert.deepEqual((await check(token)).body, { valid: false });
  const res = await reset(token, 'Again#2026');
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'RESET_TOKEN_INVALID');
});

tc('API-PWR-12', async () => {
  assert.equal((await login(email, lastThree.at(-1))).status, 401, 'the previous password no longer works');
  const res = await login(email, oldest);
  assert.equal(res.status, 200, 'the new password works');
});
