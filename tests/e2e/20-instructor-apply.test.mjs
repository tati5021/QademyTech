/**
 * Applying to teach (FR-INS-001): suite API-TCH, and UI-35 and UI-36.
 *
 * Throwaway learners (tb-…) apply with made-up bank details; payouts use the local sandbox provider, so nothing leaves
 * the machine. Every account made here is removed at the end, with its audit entries.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { TEST_SUPPORT } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, saveEvidence } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, login, prisma, removeLearning, waitForMail, WEB } from './helpers.mjs';

const made = new Set();
const s = {};

before(async () => {
  await assertStackUp();
  const res = await login(TEST_SUPPORT.email, TEST_SUPPORT.password);
  assert.equal(res.status, 200, 'support logs in (run npm run seed -w @qademy/db if the account is missing)');
  s.support = res.session.value;
});

after(async () => {
  saveEvidence();
  await closeBrowser();
  const ids = [...made];
  if (ids.length) {
    await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { targetId: { in: ids } }] } });
    await prisma.courseDraft.deleteMany({ where: { authorId: { in: ids } } });
    await removeLearning({ id: { in: ids } });
    await prisma.session.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
  await cleanUp();
  await prisma.$disconnect();
});

async function account(tag) {
  const a = await createAccount(tag);
  made.add(a.user.id);
  return a;
}

// Made-up details in the right shape (a real bank's IFSC format, an account number nobody has).
const ACCOUNT = '501009876543';
const bankBody = (version, extra = {}) => ({
  acceptTerms: true,
  termsVersion: version,
  method: 'BANK',
  holderName: 'TB Asha Rao',
  accountNumber: ACCOUNT,
  confirmAccountNumber: ACCOUNT,
  ifsc: 'HDFC0001234',
  ...extra,
});
const MASKED = 'Bank account ••••6543 (HDFC0001234)';

tc('API-TCH-01', async () => {
  const { INSTRUCTOR_TERMS_VERSION } = await import('@qademy/shared');
  const a = await account('tch-bank');
  const before = await api('GET', '/instructor/status', { session: a.session });
  assert.equal(before.status, 200);
  assert.deepEqual({ ...before.body }, { instructor: false, affiliate: false, canApply: true, why: null, emailVerified: true, revenueShare: null, profile: null });
  assert.equal((await api('GET', '/studio/drafts', { session: a.session })).status, 403, 'a learner cannot use the course builder');

  const res = await api('POST', '/instructor/apply', { session: a.session, body: bankBody(INSTRUCTOR_TERMS_VERSION) });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.instructor, true);
  assert.equal(res.body.canApply, false);
  assert.equal(res.body.profile.termsVersion, INSTRUCTOR_TERMS_VERSION);
  assert.equal(res.body.profile.termsCurrent, true);
  assert.equal(res.body.profile.payoutMethod, 'BANK');
  assert.equal(res.body.profile.payoutLabel, MASKED);
  assert.equal(res.body.profile.payoutHolder, 'TB Asha Rao');
  assert.equal(res.body.profile.verifiedAt, null, 'identity and tax are checked later (FR-ADM-009)');

  const me = await api('GET', '/auth/me', { session: a.session });
  assert.equal(me.body.user.canTeach, true, 'the open session can teach at once');
  assert.equal((await api('GET', '/studio/drafts', { session: a.session })).status, 200, 'the course builder answers');

  // Only the provider's token and the masked label are kept.
  const row = await prisma.instructorProfile.findUnique({ where: { userId: a.user.id } });
  assert.match(row.payoutAccountRef, /^sandbox:fa_[0-9a-f]{14}$/);
  assert.ok(!JSON.stringify(row).includes(ACCOUNT), 'the account number is not stored');
  const user = await prisma.user.findUnique({ where: { id: a.user.id }, select: { roles: true } });
  assert.deepEqual(user.roles, ['LEARNER', 'INSTRUCTOR']);

  const audit = await prisma.auditLog.findMany({ where: { targetId: a.user.id, action: 'instructor.apply' } });
  assert.equal(audit.length, 1);
  assert.equal(audit[0].actorId, a.user.id);
  assert.equal(audit[0].after.payout, MASKED);
  assert.ok(!JSON.stringify(audit[0]).includes(ACCOUNT), 'nor in the audit log');

  const [mail] = await waitForMail(a.email, { subject: 'You can now teach on Qademy' });
  assert.ok(mail.text.includes(MASKED), 'the welcome email says where payouts go');
  assert.ok(!mail.text.includes(ACCOUNT));
  s.bank = a;
});

tc('API-TCH-02', async () => {
  const { INSTRUCTOR_TERMS_VERSION } = await import('@qademy/shared');
  const a = await account('tch-no');
  const apply = (body, session = a.session) => api('POST', '/instructor/apply', { session, body });
  assert.equal((await api('POST', '/instructor/apply', { body: bankBody(INSTRUCTOR_TERMS_VERSION) })).status, 401, 'signed out');

  const noTerms = await apply(bankBody(INSTRUCTOR_TERMS_VERSION, { acceptTerms: false }));
  assert.equal(noTerms.status, 400);
  assert.equal(noTerms.body.code, 'INSTRUCTOR_INVALID');
  assert.deepEqual(noTerms.body.problems, ['Accept the Instructor Terms to continue.']);
  assert.match((await apply(bankBody('2020-01-01'))).body.problems[0], /have changed/);

  const bad = await apply(bankBody(INSTRUCTOR_TERMS_VERSION, { ifsc: 'HDFC1234', confirmAccountNumber: '501009876544' }));
  assert.equal(bad.status, 400);
  assert.equal(bad.body.problems.length, 2, 'every problem at once');
  assert.match(bad.body.problems.join(' '), /don’t match.*IFSC/);
  assert.match((await apply({ acceptTerms: true, termsVersion: INSTRUCTOR_TERMS_VERSION, method: 'UPI', upiId: 'not-a-upi' })).body.problems[0], /UPI ID such as/);
  assert.equal((await apply({ ...bankBody(INSTRUCTOR_TERMS_VERSION), method: 'CHEQUE' })).status, 400, 'an unknown method');

  // A learner can't give payout details; nothing was saved.
  assert.equal((await api('PUT', '/instructor/payout', { session: a.session, body: bankBody(INSTRUCTOR_TERMS_VERSION) })).status, 403);
  assert.equal(await prisma.instructorProfile.count({ where: { userId: a.user.id } }), 0);
  assert.deepEqual((await prisma.user.findUnique({ where: { id: a.user.id } })).roles, ['LEARNER']);

  // An email address that is not verified (an admin changed it) can't apply.
  await prisma.user.update({ where: { id: a.user.id }, data: { emailVerifiedAt: null } });
  const status = await api('GET', '/instructor/status', { session: a.session });
  assert.equal(status.body.canApply, false);
  assert.match(status.body.why, /Confirm your email address/);
  const unverified = await apply(bankBody(INSTRUCTOR_TERMS_VERSION));
  assert.equal(unverified.status, 403);
  assert.equal(unverified.body.code, 'INSTRUCTOR_EMAIL_UNVERIFIED');

  // Someone who already teaches can't apply again.
  const again = await apply(bankBody(INSTRUCTOR_TERMS_VERSION), s.bank.session);
  assert.equal(again.status, 409);
  assert.equal(again.body.code, 'INSTRUCTOR_ALREADY');
});

tc('API-TCH-03', async () => {
  const { INSTRUCTOR_TERMS_VERSION } = await import('@qademy/shared');
  const a = s.bank;
  const upi = await api('PUT', '/instructor/payout', { session: a.session, body: { method: 'UPI', upiId: 'TB.Asha@okhdfcbank' } });
  assert.equal(upi.status, 200, JSON.stringify(upi.body));
  assert.equal(upi.body.profile.payoutLabel, 'UPI ID tb•••@okhdfcbank');
  assert.equal(upi.body.profile.payoutHolder, null);
  const [mail] = await waitForMail(a.email, { subject: 'payout details were changed' });
  assert.ok(mail.text.includes(`Before: ${MASKED}`) && mail.text.includes('Now: UPI ID tb•••@okhdfcbank'));
  const changed = await prisma.auditLog.findFirst({ where: { targetId: a.user.id, action: 'instructor.payout' } });
  assert.equal(changed.before.payout, MASKED);
  assert.equal(changed.after.payout, 'UPI ID tb•••@okhdfcbank');
  assert.ok(!JSON.stringify(changed).includes('tb.asha@'), 'the full UPI ID is not logged');

  // Made an instructor by support: no terms, no payout details yet.
  const b = await account('tch-admin');
  const promoted = await api('PATCH', `/admin/users/${b.user.id}`, { session: s.support, body: { instructor: true } });
  assert.equal(promoted.status, 200, JSON.stringify(promoted.body));
  const status = await api('GET', '/instructor/status', { session: b.session });
  assert.equal(status.body.instructor, true);
  assert.equal(status.body.profile, null);
  const noTerms = await api('PUT', '/instructor/payout', { session: b.session, body: { method: 'UPI', upiId: 'tb.bala@ybl' } });
  assert.equal(noTerms.status, 400, 'the terms are needed first');
  assert.deepEqual(noTerms.body.problems, ['Accept the Instructor Terms to continue.']);
  const withTerms = await api('PUT', '/instructor/payout', { session: b.session, body: { acceptTerms: true, termsVersion: INSTRUCTOR_TERMS_VERSION, method: 'UPI', upiId: 'tb.bala@ybl' } });
  assert.equal(withTerms.status, 200);
  assert.equal(withTerms.body.profile.termsCurrent, true);
  s.adminMade = b;
  // ...but the UI-36 journey wants one without details: make another.
  const c = await account('tch-admin2');
  assert.equal((await api('PATCH', `/admin/users/${c.user.id}`, { session: s.support, body: { instructor: true } })).status, 200);
  s.adminMadeEmpty = c;

  // Support sees the terms and the masked details, and the history.
  const seen = await api('GET', `/admin/users/${a.user.id}`, { session: s.support });
  assert.equal(seen.body.teaching.termsVersion, INSTRUCTOR_TERMS_VERSION);
  assert.equal(seen.body.teaching.payoutLabel, 'UPI ID tb•••@okhdfcbank');
  assert.deepEqual(
    seen.body.history.map((h) => [h.label, h.by]),
    [
      ['Changed payout details', 'Themselves'],
      ['Became an instructor', 'Themselves'],
    ],
  );
  assert.equal((await api('GET', `/admin/users/${c.user.id}`, { session: s.support })).body.teaching, null);

  // Their data download has the masked details only.
  const data = await api('GET', '/account/export', { session: a.session });
  assert.equal(data.status, 200);
  const dump = typeof data.body === 'string' ? JSON.parse(data.body) : data.body;
  assert.equal(dump.teaching.payoutDetails.shownAs, 'UPI ID tb•••@okhdfcbank');
  assert.equal(dump.teaching.instructorTerms.version, INSTRUCTOR_TERMS_VERSION);
  assert.ok(!JSON.stringify(dump).includes(ACCOUNT) && !JSON.stringify(dump).includes('tb.asha@'));
});

tc('UI-35', async () => {
  const a = await account('tch-ui');
  const j = await journey('UI-35', { session: a.session });
  try {
    const { page } = j;
    await j.go('/instructor');
    await page.getByRole('heading', { name: 'Become an instructor' }).waitFor();
    await j.step('Teach on Qademy: a learner is offered Apply to teach and the Instructor Terms');

    await page.getByRole('link', { name: 'Apply to teach' }).click();
    await page.waitForURL('**/instructor/apply');
    await page.getByText('I have read and accept the Qademy Instructor Terms.').waitFor();
    await j.step('The application: the Instructor Terms, then how you get paid', { fullPage: true });

    await page.getByRole('button', { name: 'Become an instructor' }).click();
    const alert = page.getByRole('alert').filter({ hasText: 'Accept the Instructor Terms' });
    await alert.waitFor();
    for (const t of ['Accept the Instructor Terms', 'name on the bank account', 'account number', 'IFSC']) assert.ok((await alert.textContent()).includes(t), t);
    await j.step('Submitted empty: every missing item is listed', { fullPage: true });

    await page.getByLabel('I have read and accept the Qademy Instructor Terms.').check();
    await page.getByLabel('Name on the bank account').fill('TB Asha Rao');
    await page.getByLabel('Account number', { exact: true }).fill(ACCOUNT);
    await page.getByLabel('Account number again').fill('501009876540');
    await page.getByLabel('IFSC').fill('hdfc0001234');
    await page.getByRole('button', { name: 'Become an instructor' }).click();
    await page.getByText('The two account numbers don’t match').waitFor();
    await j.step('The second account number is mistyped: flagged', { fullPage: true });

    await page.getByLabel('Account number again').fill(ACCOUNT);
    await page.getByRole('button', { name: 'Become an instructor' }).click();
    await page.waitForURL('**/instructor?welcome=1');
    await page.getByText('Welcome to teaching on Qademy').waitFor();
    assert.ok(await page.getByRole('link', { name: 'Payout details' }).isVisible());
    await j.step('An instructor now: My courses opens with a welcome and a Payout details link');
  } finally {
    await j.close();
  }
  s.ui = a;
});

tc('UI-36', async () => {
  const a = s.ui;
  assert.ok(a, 'UI-35 ran first');
  const j = await journey('UI-36', { session: a.session });
  try {
    const { page } = j;
    await j.go('/instructor/payout');
    await page.getByText(MASKED).waitFor();
    assert.ok(await page.getByText('Not done yet').isVisible(), 'the identity and tax check is pending');
    await j.step('Payout details: the bank account, masked, and the check still to come');

    await page.getByRole('button', { name: 'Change payout details' }).click();
    await page.getByRole('radio', { name: /UPI ID/ }).check();
    await page.getByLabel('UPI ID', { exact: true }).fill('tb.asha@okaxis');
    await j.step('Change to a UPI ID');
    await page.getByRole('button', { name: 'Save payout details' }).click();
    await page.waitForURL('**/instructor/payout?saved=1');
    await page.getByText('UPI ID tb•••@okaxis').waitFor();
    await j.step('Saved: the UPI ID, masked, and an email about the change');

    // An instructor made by support is asked for the terms and payout details.
    await j.context.clearCookies();
    await j.context.addCookies([{ name: 'qademy_session', value: s.adminMadeEmpty.session, url: WEB }]);
    await j.go('/instructor');
    await page.getByRole('link', { name: 'Add payout details' }).waitFor();
    await j.step('Made an instructor by support: asked to add payout details');
    await page.getByRole('link', { name: 'Add payout details' }).click();
    await page.waitForURL('**/instructor/payout');
    await page.getByText('I have read and accept the Qademy Instructor Terms.').waitFor();
    await j.step('The payout form starts with the Instructor Terms', { fullPage: true });
  } finally {
    await j.close();
  }
});
