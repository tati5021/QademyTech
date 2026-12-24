import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { tc } from '../scripts/tc.mjs';
import {
  api, assertStackUp, cleanUp, clearSignupCodes, codeFrom, getProof, getSignupCode, inbox, prisma, sha256, signupDetails,
  TEST_LEARNER, uniqueEmail, waitForMail,
} from './helpers.mjs';

before(async () => {
  await assertStackUp();
  await clearSignupCodes(TEST_LEARNER.email);
});
after(async () => {
  await clearSignupCodes(TEST_LEARNER.email);
  await cleanUp();
  await prisma.$disconnect();
});

/** Move an email's sign-up codes back in time, past the 60-second wait. */
const backdateCodes = (email, seconds = 61) =>
  prisma.$executeRaw`UPDATE "EmailVerification" SET "createdAt" = "createdAt" - make_interval(secs => ${seconds}) WHERE email = ${email}`;

tc('API-SUP-01', async () => {
  const email = uniqueEmail('signup');
  const res = await api('POST', '/auth/signup/code', { body: { email } });
  assert.equal(res.status, 202);
  assert.deepEqual(res.body, { ok: true });

  const [mail] = await waitForMail(email, { subject: 'verification code' });
  const code = codeFrom(mail);
  assert.match(code, /^\d{6}$/);
  assert.equal(mail.subject, `${code} is your Qademy verification code`);
  assert.ok(mail.text.includes(code), 'the code is in the email text');
  assert.match(mail.text, /10 minutes/);

  const row = await prisma.emailVerification.findFirst({ where: { email }, orderBy: { createdAt: 'desc' } });
  assert.notEqual(row.codeHash, code, 'the code is not stored as typed');
  assert.ok(!row.codeHash.includes(code));
});

tc('API-SUP-02', async () => {
  const fresh = await api('POST', '/auth/signup/code', { body: { email: uniqueEmail('compare') } });
  const before = (await inbox(TEST_LEARNER.email, 'already have')).length;
  const res = await api('POST', '/auth/signup/code', { body: { email: TEST_LEARNER.email } });
  assert.equal(res.status, fresh.status);
  assert.deepEqual(res.body, fresh.body, 'same reply as for a new email');

  const [mail] = await waitForMail(TEST_LEARNER.email, { subject: 'already have', count: before + 1 });
  assert.equal(mail.subject, 'You already have a Qademy account');
  assert.match(mail.text, /\/login/);
  assert.match(mail.text, /\/forgot-password/);
  assert.doesNotMatch(mail.text, /\b\d{6}\b/, 'no code in the email');
});

tc('API-SUP-03', async () => {
  const email = uniqueEmail('cooldown');
  assert.equal((await api('POST', '/auth/signup/code', { body: { email } })).status, 202);
  const again = await api('POST', '/auth/signup/code', { body: { email } });
  assert.equal(again.status, 429);
  assert.equal(again.body.code, 'TOO_MANY_ATTEMPTS');
  assert.ok(again.body.retryAfterSeconds >= 1 && again.body.retryAfterSeconds <= 60, `retryAfterSeconds ${again.body.retryAfterSeconds}`);
});

tc('API-SUP-04', async () => {
  const email = uniqueEmail('hourly');
  for (let i = 1; i <= 5; i++) {
    assert.equal((await api('POST', '/auth/signup/code', { body: { email } })).status, 202, `code ${i}`);
    await backdateCodes(email);
  }
  const sixth = await api('POST', '/auth/signup/code', { body: { email } });
  assert.equal(sixth.status, 429);
  assert.equal(sixth.body.code, 'TOO_MANY_ATTEMPTS');
  assert.equal(sixth.body.retryAfterSeconds, 3600);
  assert.match(sixth.body.message, /Too many codes/);
});

tc('API-SUP-05', async () => {
  assert.equal((await api('POST', '/auth/signup/code', { body: { email: 'not-an-email' } })).status, 400);
  assert.equal((await api('POST', '/auth/signup/code', { body: {} })).status, 400);
  const email = uniqueEmail('format');
  for (const code of ['12345', 'abcdef', '1234567']) {
    assert.equal((await api('POST', '/auth/signup/verify', { body: { email, code } })).status, 400, `code "${code}"`);
  }
});

tc('API-SUP-06', async () => {
  const email = uniqueEmail('wrong');
  const code = await getSignupCode(email);
  const wrong = code === '000000' ? '111111' : '000000';
  const res = await api('POST', '/auth/signup/verify', { body: { email, code: wrong } });
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'SIGNUP_CODE_INVALID');
  assert.match(res.body.message, /4 tries left/);
});

tc('API-SUP-07', async () => {
  const email = uniqueEmail('tries');
  const code = await getSignupCode(email);
  const wrong = code === '000000' ? '111111' : '000000';
  for (let i = 1; i <= 5; i++) {
    const res = await api('POST', '/auth/signup/verify', { body: { email, code: wrong } });
    assert.equal(res.body.code, i < 5 ? 'SIGNUP_CODE_INVALID' : 'SIGNUP_CODE_EXPIRED', `wrong try ${i}`);
  }
  const right = await api('POST', '/auth/signup/verify', { body: { email, code } });
  assert.equal(right.status, 400);
  assert.equal(right.body.code, 'SIGNUP_CODE_EXPIRED');
});

tc('API-SUP-08', async () => {
  const email = uniqueEmail('expiry');
  const code = await getSignupCode(email);
  const row = await prisma.emailVerification.findFirst({ where: { email } });
  const ttlMinutes = (row.expiresAt - row.createdAt) / 60_000;
  assert.ok(Math.abs(ttlMinutes - 10) < 0.1, `code valid for ${ttlMinutes} minutes`);

  await prisma.emailVerification.update({ where: { id: row.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  const res = await api('POST', '/auth/signup/verify', { body: { email, code } });
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'SIGNUP_CODE_EXPIRED');
});

tc('API-SUP-09', async () => {
  const email = uniqueEmail('newest');
  const first = await getSignupCode(email);
  await backdateCodes(email);
  let second = await getSignupCode(email);
  // In the rare case both codes are the same, the check below cannot tell them apart: ask for a third.
  if (second === first) {
    await backdateCodes(email);
    second = await getSignupCode(email);
  }
  const old = await api('POST', '/auth/signup/verify', { body: { email, code: first } });
  assert.equal(old.status, 400);
  assert.equal(old.body.code, 'SIGNUP_CODE_INVALID');
  const latest = await api('POST', '/auth/signup/verify', { body: { email, code: second } });
  assert.equal(latest.status, 200);
  assert.ok(latest.body.proof);
});

tc('API-SUP-10', async () => {
  const email = uniqueEmail('proof');
  const code = await getSignupCode(email);
  const res = await api('POST', '/auth/signup/verify', { body: { email, code } });
  assert.equal(res.status, 200);
  assert.ok(res.body.proof.length >= 40, 'proof is long and random');
  const row = await prisma.emailVerification.findFirst({ where: { email }, orderBy: { createdAt: 'desc' } });
  assert.equal(row.proofHash, sha256(res.body.proof), 'only the SHA-256 of the proof is stored');
  assert.ok(row.verifiedAt);
});

tc('API-SUP-11', async () => {
  const email = uniqueEmail('weak');
  const res = await api('POST', '/auth/signup', { body: signupDetails(await getProof(email), { password: 'short' }) });
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'PASSWORD_RULES');
  assert.deepEqual([...res.body.failed].sort(), ['length', 'special', 'uppercase']);
  assert.equal(await prisma.user.count({ where: { email } }), 0);
});

tc('API-SUP-12', async () => {
  const email = uniqueEmail('terms');
  const res = await api('POST', '/auth/signup', { body: signupDetails(await getProof(email), { termsAccepted: false }) });
  assert.equal(res.status, 400);
  assert.match(JSON.stringify(res.body.message), /Terms of Use/);
  assert.equal(await prisma.user.count({ where: { email } }), 0);
});

tc('API-SUP-13', async () => {
  const res = await api('POST', '/auth/signup', { body: signupDetails('made-up-proof-made-up-proof-made-up-proof') });
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'EMAIL_VERIFICATION_REQUIRED');
});

tc('API-SUP-14', async () => {
  const email = uniqueEmail('stale');
  const proof = await getProof(email);
  await prisma.emailVerification.updateMany({ where: { email }, data: { verifiedAt: new Date(Date.now() - 61 * 60_000) } });
  const res = await api('POST', '/auth/signup', { body: signupDetails(proof) });
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'EMAIL_VERIFICATION_REQUIRED');
  assert.equal(await prisma.user.count({ where: { email } }), 0);
});

let created; // shared with API-SUP-16
tc('API-SUP-15', async () => {
  const email = uniqueEmail('create');
  const details = signupDetails(await getProof(email), { firstName: 'Ada', lastName: 'Lovelace', country: 'GB', marketingOptIn: true });
  const res = await api('POST', '/auth/signup', { body: details });
  assert.equal(res.status, 201);
  assert.deepEqual(res.body.user, { id: res.body.user.id, name: 'Ada Lovelace', email, initials: 'AL', avatarUrl: null, canTeach: false, canReview: false, canManageUsers: false, canViewAudit: false, canVerifyInstructors: false, timeZone: 'Asia/Kolkata', courseLanguages: [], currency: null, homeCurrency: 'GBP', priceCountry: 'GB', twoStep: false, mustTurnOnTwoStep: false });

  const cookie = res.session;
  assert.ok(cookie, 'a qademy_session cookie is set');
  assert.equal(cookie.attributes.httponly, true, 'HttpOnly');
  assert.equal(String(cookie.attributes.samesite).toLowerCase(), 'lax', 'SameSite=Lax');
  assert.equal(cookie.attributes.path, '/');
  assert.equal(Number(cookie.attributes['max-age']), 30 * 24 * 60 * 60, '30 days');

  const me = await api('GET', '/auth/me', { session: cookie.value });
  assert.equal(me.body.user?.email, email);

  const user = await prisma.user.findUnique({ where: { email }, include: { passwordHistory: true } });
  assert.ok(user.emailVerifiedAt, 'email verified date stored');
  assert.ok(user.termsAcceptedAt, 'Terms acceptance stored');
  assert.equal(user.country, 'GB');
  assert.equal(user.marketingOptIn, true);
  assert.match(user.passwordHash, /^scrypt\$/);
  assert.ok(!user.passwordHash.includes(details.password));
  assert.equal(user.passwordHistory.length, 1);
  created = { email, proof: details.proof };
});

tc('API-SUP-17', async () => {
  // API-SUP-15 created an account: its owner gets one welcome email, with their first name and the ways in.
  assert.ok(created, 'needs API-SUP-15');
  const [mail] = await waitForMail(created.email, { subject: 'Welcome to Qademy' });
  assert.equal(mail.subject, 'Welcome to Qademy');
  assert.match(mail.text, /^Hi Ada,/);
  assert.match(mail.text, /\/courses\b/, 'a link to the courses');
  assert.match(mail.text, /\/my-learning\b/, 'a link to My learning');
  assert.match(mail.html, /Explore courses/);
  assert.equal((await inbox(created.email, 'Welcome to Qademy')).length, 1, 'only one');
  // Asking for a code for an address that already has an account sends no welcome email.
  await clearSignupCodes(created.email);
  assert.equal((await api('POST', '/auth/signup/code', { body: { email: created.email } })).status, 202);
  await waitForMail(created.email, { subject: 'already have' });
  assert.equal((await inbox(created.email, 'Welcome to Qademy')).length, 1, 'still only one');
});

tc('API-SUP-16', async () => {
  assert.ok(created, 'needs API-SUP-15');
  const res = await api('POST', '/auth/signup', { body: signupDetails(created.proof) });
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'EMAIL_VERIFICATION_REQUIRED');
  assert.equal(await prisma.user.count({ where: { email: created.email } }), 1);
});
