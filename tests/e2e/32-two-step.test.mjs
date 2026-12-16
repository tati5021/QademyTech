/**
 * Two-step sign-in (FR-ACC-006): suite API-TWO, and UI-58 and UI-59. A 6-digit code emailed after the password (or
 * Google, LinkedIn or GitHub), one-time backup codes, staff who must use it, and support turning it off for someone
 * locked out. Every account is a throwaway (tb-…), apart from the seeded staff, whose settings are not changed.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import {
  API,
  api,
  assertStackUp,
  cleanUp,
  codeFrom,
  createAccount,
  forgetSignInCodes,
  login,
  loginStep,
  prisma,
  TWO_STEP_COOKIE,
  twoStepCookieOf,
  waitForMail,
  WEB,
} from './helpers.mjs';

/** Ask for a code for an account change and return it from the email. */
async function securityCode(acct, purpose) {
  await forgetSignInCodes(acct.email);
  const res = await api('POST', '/account/two-step/code', { session: acct.session, body: { purpose } });
  assert.equal(res.status, 200, `${purpose}: ${JSON.stringify(res.body)}`);
  const [mail] = await waitForMail(acct.email, { subject: 'security code' });
  return codeFrom(mail);
}

/** Turn two-step sign-in on for a throwaway account; returns the backup codes. */
async function turnOn(acct) {
  const code = await securityCode(acct, 'TURN_ON');
  const res = await api('POST', '/account/two-step/on', { session: acct.session, body: { code } });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.backupCodes;
}

/** The password step, then the newest sign-in code from the email: { step, cookie, code }. */
async function passwordStep(acct) {
  await forgetSignInCodes(acct.email);
  const step = await loginStep(acct.email, acct.password);
  assert.equal(step.status, 200);
  const [mail] = await waitForMail(acct.email, { subject: 'sign-in code' });
  return { step, cookie: { [TWO_STEP_COOKIE]: twoStepCookieOf(step) }, code: codeFrom(mail) };
}
const finish = (cookies, body) => api('POST', '/auth/two-step', { body, cookies });
const wrongCode = (code) => String((Number(code) + 1) % 1_000_000).padStart(6, '0');

/** The person's audit entries, newest first. */
const auditOf = (id) => prisma.auditLog.findMany({ where: { targetType: 'user', targetId: id }, orderBy: { createdAt: 'desc' } });

/** Console errors, leaving out React's development warning about the dark-mode script in the root layout (see 31-preferences). */
const realErrors = (j) => j.evidence.consoleErrors.filter((m) => !m.startsWith('Encountered a script tag while rendering React component'));

before(assertStackUp);
after(async () => {
  saveEvidence();
  await closeBrowser();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-TWO-01', async () => {
  const acct = await createAccount('2fa-on');
  const other = (await login(acct.email, acct.password)).session.value; // a second device

  const off = await api('GET', '/account/two-step', { session: acct.session });
  assert.equal(off.status, 200);
  assert.deepEqual({ ...off.body, email: undefined }, { enabled: false, enabledAt: null, required: false, backupCodesLeft: 0, email: undefined });
  assert.match(off.body.email, /^t•••@qademy\.test$/, 'the address, masked');
  assert.equal((await api('GET', '/auth/me', { session: acct.session })).body.user.twoStep, false);

  // Turning it on: a wrong code changes nothing; the right one turns it on and gives 10 backup codes, shown once.
  const code = await securityCode(acct, 'TURN_ON');
  const [mail] = await waitForMail(acct.email, { subject: 'security code' });
  assert.match(mail.text, /turn on two-step sign-in/);
  assert.match(mail.text, /Never give this code to anyone/);
  const wrong = await api('POST', '/account/two-step/on', { session: acct.session, body: { code: wrongCode(code) } });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.body.code, 'TWO_STEP_WRONG_CODE');
  assert.equal(wrong.body.attemptsLeft, 4);
  const on = await api('POST', '/account/two-step/on', { session: acct.session, body: { code } });
  assert.equal(on.status, 200);
  assert.equal(on.body.backupCodes.length, 10);
  for (const c of on.body.backupCodes) assert.match(c, /^[a-hj-km-np-z2-9]{5}-[a-hj-km-np-z2-9]{5}$/);
  assert.equal(new Set(on.body.backupCodes).size, 10);
  assert.equal((await api('POST', '/account/two-step/on', { session: acct.session, body: { code } })).body.code, 'TWO_STEP_ALREADY_ON', 'the code is used up');

  // Stored only as hashes; this device stays signed in, the other is signed out; an email says so.
  const rows = await prisma.twoStepBackupCode.findMany({ where: { userId: acct.user.id } });
  assert.equal(rows.length, 10);
  for (const r of rows) assert.ok(!on.body.backupCodes.some((c) => r.codeHash.includes(c.replace('-', ''))));
  assert.equal((await api('GET', '/auth/me', { session: acct.session })).body.user.twoStep, true);
  assert.equal((await api('GET', '/auth/me', { session: other })).body.user, null, 'other devices are signed out');
  await waitForMail(acct.email, { subject: 'Two-step sign-in is on' });
  const status = (await api('GET', '/account/two-step', { session: acct.session })).body;
  assert.equal(status.enabled, true);
  assert.equal(status.backupCodesLeft, 10);

  // Logging in: the password alone gives no session; the emailed code does.
  const { step, cookie, code: signIn } = await passwordStep(acct);
  assert.deepEqual(step.body, { twoStep: true, email: status.email, expiresInMinutes: 10 });
  assert.equal(step.session, undefined, 'no session yet');
  const cookieLine = step.setCookies.find((c) => c.startsWith(`${TWO_STEP_COOKIE}=`));
  assert.match(cookieLine, /HttpOnly/i);
  assert.match(cookieLine, /SameSite=Lax/i);
  const pending = await api('GET', '/auth/two-step', { cookies: cookie });
  assert.equal(pending.status, 200);
  assert.equal(pending.body.email, status.email);
  assert.ok(pending.body.resendInSeconds > 50);
  const [signInMail] = await waitForMail(acct.email, { subject: 'sign-in code' });
  assert.match(signInMail.subject, /^\d{6} is your Qademy sign-in code$/);
  assert.match(signInMail.text, /someone knows your password/);
  const done = await finish(cookie, { code: ` ${signIn.slice(0, 3)} ${signIn.slice(3)} ` });
  assert.equal(done.status, 200, JSON.stringify(done.body));
  assert.ok(done.session?.value, 'the session starts');
  assert.equal(done.body.user.email, acct.email);
  assert.equal(done.body.user.twoStep, true);
  assert.ok(done.setCookies.some((c) => c.startsWith(`${TWO_STEP_COOKIE}=;`)), 'the two-step cookie is cleared');
  assert.equal((await finish(cookie, { code: signIn })).body.code, 'TWO_STEP_EXPIRED', 'the code works once');

  // The data download says it is on and how many backup codes are left, never the codes.
  const data = await api('GET', '/account/export', { session: done.session.value });
  assert.equal(data.status, 200);
  assert.equal(data.body.account.signIn.twoStep.backupCodesLeft, 10);
  assert.ok(data.body.account.signIn.twoStep.enabledAt);
  const text = JSON.stringify(data.body);
  assert.ok(!on.body.backupCodes.some((c) => text.includes(c) || text.includes(c.replace('-', ''))));
  assert.ok(!rows.some((r) => text.includes(r.codeHash)));
});

tc('API-TWO-02', async () => {
  const acct = await createAccount('2fa-wrong');
  await turnOn(acct);

  // No sign-in, a made-up cookie, and a bad shape.
  assert.equal((await api('GET', '/auth/two-step')).body.code, 'TWO_STEP_EXPIRED');
  assert.equal((await finish({ [TWO_STEP_COOKIE]: 'eyJ0b2tlbiI6IngifQ.forged' }, { code: '123456' })).status, 401);
  const { cookie, code } = await passwordStep(acct);
  assert.equal((await finish(cookie, { code: '12345' })).status, 400);
  assert.equal((await finish(cookie, {})).status, 400);

  // Another code can't be sent within a minute.
  const soon = await api('POST', '/auth/two-step/resend', { cookies: cookie });
  assert.equal(soon.status, 429);
  assert.ok(soon.body.retryAfterSeconds > 0);

  // A minute later a new code is sent and only it works.
  await prisma.twoStepChallenge.updateMany({ where: { userId: acct.user.id, purpose: 'SIGN_IN', usedAt: null }, data: { sentAt: new Date(Date.now() - 61_000) } });
  await forgetSignInCodes(acct.email);
  const resent = await api('POST', '/auth/two-step/resend', { cookies: cookie });
  assert.equal(resent.status, 200);
  const [newer] = await waitForMail(acct.email, { subject: 'sign-in code' });
  const fresh = codeFrom(newer);
  let tries = 0;
  if (fresh !== code) {
    assert.equal((await finish(cookie, { code })).body.code, 'TWO_STEP_WRONG_CODE', 'the first code no longer works');
    tries = 1;
  }

  // Five wrong codes in all end the sign-in, even before the right one.
  let last;
  const wrong = wrongCode(fresh);
  for (; tries < 5; tries++) last = await finish(cookie, { code: wrong });
  assert.equal(last.status, 429);
  assert.match(last.body.message, /Log in again/);
  assert.equal((await finish(cookie, { code: fresh })).body.code, 'TWO_STEP_EXPIRED');

  // A new password step replaces the old sign-in; a code from one sign-in doesn't finish another.
  const a = await passwordStep(acct);
  const b = await passwordStep(acct);
  assert.equal((await finish(a.cookie, { code: a.code })).body.code, 'TWO_STEP_EXPIRED', 'the older sign-in ended');
  if (a.code !== b.code) assert.equal((await finish(b.cookie, { code: a.code })).body.code, 'TWO_STEP_WRONG_CODE');

  // An expired code is refused.
  await prisma.twoStepChallenge.updateMany({ where: { userId: acct.user.id, purpose: 'SIGN_IN', usedAt: null }, data: { expiresAt: new Date(Date.now() - 1000) } });
  const expired = await finish(b.cookie, { code: b.code });
  assert.equal(expired.status, 401);
  assert.match(expired.body.message, /expired/);

  // Codes are kept as HMACs, not as the code.
  const rows = await prisma.twoStepChallenge.findMany({ where: { userId: acct.user.id } });
  assert.ok(rows.every((r) => r.codeHash.length === 64 && !r.codeHash.includes(b.code)));

  // A suspended account's sign-in stops at the code step.
  const c = await passwordStep(acct);
  await prisma.user.update({ where: { id: acct.user.id }, data: { suspendedAt: new Date() } });
  assert.equal((await finish(c.cookie, { code: c.code })).body.code, 'TWO_STEP_EXPIRED');
});

tc('API-TWO-03', async () => {
  const acct = await createAccount('2fa-backup');
  const codes = await turnOn(acct);

  // A backup code logs in once, typed any way; the person is told how many are left.
  const first = await passwordStep(acct);
  const done = await finish(first.cookie, { backupCode: codes[0].toUpperCase().replace('-', ' ') });
  assert.equal(done.status, 200, JSON.stringify(done.body));
  acct.session = done.session.value;
  const [used] = await waitForMail(acct.email, { subject: 'A backup code was used' });
  assert.match(used.text, /You have 9 backup codes left/);
  const again = await passwordStep(acct);
  assert.equal((await finish(again.cookie, { backupCode: codes[0] })).body.code, 'TWO_STEP_WRONG_CODE', 'used once only');
  assert.equal((await finish(again.cookie, { backupCode: 'k7q2m-x9pab' })).status, 401, 'a made-up code');
  assert.equal((await api('GET', '/account/two-step', { session: acct.session })).body.backupCodesLeft, 9);

  // Another account's backup code doesn't work here.
  const other = await createAccount('2fa-backup-other');
  const otherCodes = await turnOn(other);
  assert.equal((await finish(again.cookie, { backupCode: otherCodes[0] })).status, 401);

  // New backup codes: the old ones stop working.
  const code = await securityCode(acct, 'NEW_BACKUP_CODES');
  const fresh = await api('POST', '/account/two-step/backup-codes', { session: acct.session, body: { code } });
  assert.equal(fresh.status, 200);
  assert.equal(fresh.body.backupCodes.length, 10);
  await waitForMail(acct.email, { subject: 'New backup codes' });
  const after = await passwordStep(acct);
  assert.equal((await finish(after.cookie, { backupCode: codes[1] })).status, 401, 'an old code');
  assert.equal((await finish(after.cookie, { backupCode: fresh.body.backupCodes[0] })).status, 200, 'a new code');

  // Turning it off needs a code too; then the password alone logs in, and backup codes are gone.
  assert.equal((await api('POST', '/account/two-step/off', { session: acct.session, body: { code: '123456' } })).status, 401, 'no code was sent for this');
  const offCode = await securityCode(acct, 'TURN_OFF');
  const off = await api('POST', '/account/two-step/off', { session: acct.session, body: { code: offCode } });
  assert.equal(off.status, 200);
  assert.equal(off.body.enabled, false);
  await waitForMail(acct.email, { subject: 'Two-step sign-in is off' });
  assert.equal(await prisma.twoStepBackupCode.count({ where: { userId: acct.user.id } }), 0);
  const plain = await loginStep(acct.email, acct.password);
  assert.ok(plain.session?.value, 'the password alone logs in again');

  // Bad requests: purposes and states.
  assert.equal((await api('POST', '/account/two-step/code', { session: acct.session, body: { purpose: 'SIGN_IN' } })).status, 400);
  assert.equal((await api('POST', '/account/two-step/code', { session: acct.session, body: { purpose: 'TURN_OFF' } })).body.code, 'TWO_STEP_NOT_ON');
  assert.equal((await api('GET', '/account/two-step')).status, 401, 'signed out');
});

tc('API-TWO-04', async () => {
  // The seeded moderator has it on: logging in needs the code, and staff can't turn it off.
  await forgetSignInCodes(TEST_MODERATOR.email);
  const step = await loginStep(TEST_MODERATOR.email, TEST_MODERATOR.password);
  assert.equal(step.body.twoStep, true);
  assert.equal(step.session, undefined);
  const mod = await login(TEST_MODERATOR.email, TEST_MODERATOR.password);
  assert.equal(mod.status, 200);
  const modStatus = (await api('GET', '/account/two-step', { session: mod.session.value })).body;
  assert.equal(modStatus.required, true);
  const cant = await api('POST', '/account/two-step/code', { session: mod.session.value, body: { purpose: 'TURN_OFF' } });
  assert.equal(cant.status, 403);
  assert.equal(cant.body.code, 'TWO_STEP_CANT_TURN_OFF');

  // New staff without it: every admin screen is refused until they turn it on; their account settings are open.
  const staff = await createAccount('2fa-staff');
  await prisma.user.update({ where: { id: staff.user.id }, data: { roles: ['LEARNER', 'ADMIN'], adminRole: null } });
  const me = (await api('GET', '/auth/me', { session: staff.session })).body.user;
  assert.equal(me.mustTurnOnTwoStep, true);
  for (const path of ['/admin/users', '/admin/audit', '/admin/verifications', '/admin/review/drafts']) {
    const res = await api('GET', path, { session: staff.session });
    assert.equal(res.status, 403, path);
    assert.equal(res.body.code, 'TWO_STEP_REQUIRED', path);
  }
  assert.equal((await api('GET', '/account/two-step', { session: staff.session })).body.required, true);
  await turnOn(staff);
  assert.equal((await api('GET', '/auth/me', { session: staff.session })).body.user.mustTurnOnTwoStep, false);
  assert.equal((await api('GET', '/admin/users', { session: staff.session })).status, 200);
  assert.equal((await api('GET', '/admin/audit', { session: staff.session })).status, 200);

  // Learners and instructors are not asked to.
  const learner = await createAccount('2fa-learner');
  assert.equal((await api('GET', '/auth/me', { session: learner.session })).body.user.mustTurnOnTwoStep, false);
});

tc('API-TWO-05', async () => {
  const support = (await login('support@qademy.test', 'Assist@2026')).session.value;
  const superAdmin = (await login('superadmin@qademy.test', 'Govern@2026')).session.value;
  const call = (session, id, reason) => api('POST', `/admin/users/${id}/two-step-off`, { session, body: { reason } });
  const REASON = 'Lost phone and email; identity checked by video call.';

  // Support turns it off for a learner locked out: logged, emailed, and the password alone works again.
  const acct = await createAccount('2fa-support');
  await turnOn(acct);
  const view = (await api('GET', `/admin/users/${acct.user.id}`, { session: support })).body;
  assert.equal(view.twoStepOn, true);
  assert.equal(view.can.turnOffTwoStep, true);
  assert.equal((await call(support, acct.user.id, 'too short')).status, 400, 'a reason of 10 characters or more');
  const pending = await passwordStep(acct); // a sign-in waiting for its code stops working too
  const done = await call(support, acct.user.id, REASON);
  assert.equal(done.status, 200, JSON.stringify(done.body));
  assert.equal(done.body.twoStepOn, false);
  assert.equal(done.body.can.turnOffTwoStep, false);
  assert.equal(done.body.history[0].label, 'Two-step sign-in turned off by support');
  assert.equal(done.body.history[0].reason, REASON);
  const [entry] = await auditOf(acct.user.id);
  assert.equal(entry.action, 'user.two-step-off');
  assert.equal(entry.after.reason, REASON);
  const [mail] = await waitForMail(acct.email, { subject: 'Qademy support turned off two-step sign-in' });
  assert.match(mail.text, /identity checked by video call/);
  assert.equal(await prisma.twoStepBackupCode.count({ where: { userId: acct.user.id } }), 0);
  assert.equal((await finish(pending.cookie, { code: pending.code })).body.code, 'TWO_STEP_EXPIRED');
  assert.ok((await loginStep(acct.email, acct.password)).session?.value);
  assert.equal((await call(support, acct.user.id, REASON)).status, 409, 'already off');

  // Staff: not support, only a super admin; the staff member must then turn it on again.
  const staff = await createAccount('2fa-support-staff');
  await turnOn(staff);
  await prisma.user.update({ where: { id: staff.user.id }, data: { roles: ['LEARNER', 'ADMIN'], adminRole: 'FINANCE' } });
  const refused = await call(support, staff.user.id, REASON);
  assert.equal(refused.status, 403);
  assert.equal(refused.body.code, 'USER_STAFF');
  assert.equal((await call(superAdmin, staff.user.id, REASON)).status, 200);
  const staffSession = (await loginStep(staff.email, staff.password)).session.value;
  assert.equal((await api('GET', '/auth/me', { session: staffSession })).body.user.mustTurnOnTwoStep, true);

  // Not their own, and not signed out or as a learner.
  const supportId = (await prisma.user.findUniqueOrThrow({ where: { email: 'support@qademy.test' } })).id;
  assert.equal((await call(support, supportId, REASON)).body.code, 'USER_SELF');
  assert.equal((await call(undefined, acct.user.id, REASON)).status, 401);
  const learner = await createAccount('2fa-support-learner');
  assert.equal((await call(learner.session, acct.user.id, REASON)).status, 403);
});

tc('API-TWO-06', async () => {
  // Google (the local test provider) for an account with two-step on: the code page, not a session.
  const acct = await createAccount('2fa-social');
  await turnOn(acct);
  await forgetSignInCodes(acct.email);
  const jar = new Map();
  const req = async (url, init = {}) => {
    const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(url, { ...init, redirect: 'manual', headers: { ...init.headers, ...(cookie ? { cookie } : {}) } });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      if (!pair.slice(i + 1) || /max-age=0|expires=Thu, 01 Jan 1970/i.test(c)) jar.delete(pair.slice(0, i));
      else jar.set(pair.slice(0, i), pair.slice(i + 1));
    }
    return res;
  };
  const start = await req(`${WEB}/auth/oauth/google/start?from=login&next=${encodeURIComponent('/courses')}`);
  const testPage = new URL(start.headers.get('location'));
  const form = new URLSearchParams({ provider: 'google', state: testPage.searchParams.get('state'), email: acct.email, firstName: 'Ada', lastName: 'Lovelace', action: 'allow', verified: '1' });
  const back = await req(`${WEB}/auth/oauth/test/authorize`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form });
  const done = await req(back.headers.get('location'));
  assert.equal(done.status, 302);
  const to = new URL(done.headers.get('location'));
  assert.equal(to.pathname, '/login/two-step');
  assert.equal(to.searchParams.get('next'), '/courses');
  assert.ok(!jar.get('qademy_session'), 'no session yet');
  assert.ok(jar.get(TWO_STEP_COOKIE));

  const [mail] = await waitForMail(acct.email, { subject: 'sign-in code' });
  const finished = await req(`${API}/auth/two-step`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: codeFrom(mail) }) });
  assert.equal(finished.status, 200);
  const body = await finished.json();
  assert.equal(body.next, '/courses', 'back where they were going');
  assert.ok(jar.get('qademy_session'));
});

tc('UI-58', async () => {
  const acct = await createAccount('2fa-ui');
  await journeyRun('UI-58', acct.session, async (j) => {
    const { page } = j;
    await j.go('/account');
    const box = page.getByTestId('two-step');
    await box.getByText('Off', { exact: true }).waitFor();
    await j.step('Account › Signing in: two-step sign-in is off');

    await forgetSignInCodes(acct.email);
    await box.getByRole('button', { name: 'Turn on two-step sign-in' }).click();
    const [mail] = await waitForMail(acct.email, { subject: 'security code' });
    await box.getByLabel(/Code sent to/).fill(wrongCode(codeFrom(mail)));
    await box.getByRole('button', { name: 'Turn on', exact: true }).click();
    await box.getByText('That code isn’t right').waitFor();
    await j.step('A wrong code is refused');
    await box.getByLabel(/Code sent to/).fill(codeFrom(mail));
    await box.getByRole('button', { name: 'Turn on', exact: true }).click();
    const codes = page.getByTestId('backup-codes');
    await codes.getByText('this is the only time they are shown').waitFor();
    assert.equal(await codes.locator('li').count(), 10);
    const first = (await codes.locator('li').first().textContent()).trim();
    const download = page.waitForEvent('download');
    await codes.getByRole('button', { name: 'Download' }).click();
    assert.equal((await download).suggestedFilename(), 'qademy-backup-codes.txt');
    await j.step('Turned on: 10 backup codes, shown once, to download');

    // Log out, log in: the code page, then My learning.
    await j.context.clearCookies();
    await forgetSignInCodes(acct.email);
    await j.go('/login');
    await page.getByLabel('Email', { exact: true }).fill(acct.email);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByLabel('Password', { exact: true }).fill(acct.password);
    await page.getByRole('button', { name: /^Log in/ }).click();
    await page.waitForURL((u) => u.pathname === '/login/two-step');
    await page.getByRole('heading', { name: 'Check your email' }).waitFor();
    await page.getByText(/Send a new code in \d+ s/).waitFor();
    await j.step('After the password: the code page');
    await page.getByRole('button', { name: 'Use a backup code' }).click();
    await page.getByLabel('Backup code').fill(first);
    await page.getByRole('button', { name: 'Log in', exact: true }).click();
    await page.waitForURL((u) => u.pathname === '/my-learning');
    await settle(page);
    await j.step('A backup code logs in');

    await j.go('/account');
    await page.getByTestId('two-step').getByText('Backup codes left:').waitFor();
    assert.match(await page.getByTestId('two-step').textContent(), /Backup codes left: 9/);
    await j.step('9 backup codes left');
    assert.deepEqual(realErrors(j), []);
  });
});

tc('UI-59', async () => {
  // A new staff member without two-step sign-in is sent from the admin screens to turn it on; with an emailed code
  // the code page logs them in, and an old sign-in page says to log in again.
  const staff = await createAccount('2fa-ui-staff');
  await prisma.user.update({ where: { id: staff.user.id }, data: { roles: ['LEARNER', 'ADMIN'], adminRole: 'SUPPORT' } });
  await journeyRun('UI-59', staff.session, async (j) => {
    const { page } = j;
    await j.go('/admin/users');
    await page.waitForURL((u) => u.pathname === '/account');
    await page.getByText('you must turn on two-step sign-in before using the admin screens').waitFor();
    await j.step('Staff without two-step sign-in: sent to turn it on');

    await forgetSignInCodes(staff.email);
    await page.getByRole('button', { name: 'Turn on two-step sign-in' }).click();
    const [mail] = await waitForMail(staff.email, { subject: 'security code' });
    await page.getByLabel(/Code sent to/).fill(codeFrom(mail));
    await page.getByRole('button', { name: 'Turn on', exact: true }).click();
    await page.getByTestId('backup-codes').waitFor();
    await page.getByText('Staff accounts must keep two-step sign-in on.').waitFor();
    assert.equal(await page.getByRole('button', { name: 'Turn off' }).count(), 0, 'no way to turn it off');
    await j.step('On, with no Turn off for staff');
    await j.go('/admin/users');
    await page.getByRole('heading', { name: /Users/ }).first().waitFor();
    await j.step('The admin screens open');

    // Log in with the emailed code, to the page they were going to.
    await j.context.clearCookies();
    await j.go('/login/two-step');
    await page.getByText('Your sign-in has expired. Log in again').waitFor();
    await j.step('The code page without a sign-in: log in again');
    await forgetSignInCodes(staff.email);
    await j.go('/login?next=/admin/users');
    await page.getByLabel('Email', { exact: true }).fill(staff.email);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByLabel('Password', { exact: true }).fill(staff.password);
    await page.getByRole('button', { name: /^Log in/ }).click();
    await page.waitForURL((u) => u.pathname === '/login/two-step');
    const [signIn] = await waitForMail(staff.email, { subject: 'sign-in code' });
    await page.getByLabel('Sign-in code').fill('000000' === codeFrom(signIn) ? '111111' : '000000');
    await page.getByRole('button', { name: 'Log in', exact: true }).click();
    await page.getByText('That code isn’t right').waitFor();
    await j.step('A wrong code is refused');
    await page.getByLabel('Sign-in code').fill(codeFrom(signIn));
    await page.getByRole('button', { name: 'Log in', exact: true }).click();
    await page.waitForURL((u) => u.pathname === '/admin/users');
    await settle(page);
    await j.step('Logged in, back at Users');
    assert.deepEqual(realErrors(j), []);
  });
});

/** Run a browser journey signed in with a session. */
async function journeyRun(id, session, fn) {
  const j = await journey(id, { session });
  try {
    await fn(j);
  } finally {
    await j.close();
  }
}

