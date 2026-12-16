/**
 * Download your data and delete your account (FR-ACC-008): suite API-ACC, and UI-24.
 *
 * Throwaway accounts are named tb-…. A deleted account is renamed (deleted-<id>@deleted.qademy.invalid), so the
 * usual tb- clean-up cannot find it: this file remembers their ids and removes them, with what was kept, at the end.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before } from 'node:test';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { API, api, assertStackUp, cleanUp, createAccount, login, prisma, removeLearning, uniqueEmail, waitForMail, WEB } from './helpers.mjs';

const deletedIds = new Set();

before(assertStackUp);
after(async () => {
  saveEvidence();
  await closeBrowser();
  const ids = [...deletedIds];
  if (ids.length) {
    await prisma.auditLog.deleteMany({ where: { actorId: { in: ids } } });
    await removeLearning({ id: { in: ids } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
  await cleanUp();
  await prisma.$disconnect();
});

/** A published course, with a page and a quiz, to give a throwaway account some learning and a purchase. */
async function someCourse() {
  const quiz = await prisma.quiz.findFirst({ where: { lecture: { section: { course: { status: 'PUBLISHED' } } } }, select: { id: true, lecture: { select: { id: true, section: { select: { courseId: true } } } } } });
  assert.ok(quiz, 'a published course with a quiz');
  return { courseId: quiz.lecture.section.courseId, lectureId: quiz.lecture.id, quizId: quiz.id };
}

/** Give the account an enrolment with a certificate, page progress, a quiz score, a note, a wishlist item and a paid order. */
async function giveHistory(userId) {
  const { courseId, lectureId, quizId } = await someCourse();
  const enrollment = await prisma.enrollment.create({ data: { userId, courseId, progressPct: 100, completedAt: new Date() } });
  await prisma.course.update({ where: { id: courseId }, data: { enrollmentCount: { increment: 1 } } });
  await prisma.certificate.create({ data: { enrollmentId: enrollment.id, verifyCode: `TB${Date.now().toString(36).toUpperCase()}` } });
  await prisma.lectureProgress.create({ data: { userId, lectureId, completedAt: new Date() } });
  await prisma.quizAttempt.create({ data: { userId, quizId, scorePct: 90, answers: {} } });
  await prisma.note.create({ data: { userId, lectureId, timestampSeconds: 12, body: 'tb note: remember this' } });
  await prisma.wishlistItem.create({ data: { userId, courseId } });
  await prisma.cartItem.create({ data: { userId, courseId, priceMinor: 100 } });
  await prisma.order.create({
    data: {
      userId,
      status: 'PAID',
      gateway: 'SANDBOX',
      subtotalMinor: 49900,
      totalMinor: 49900,
      currency: 'INR',
      invoiceNumber: `TB-${Date.now()}`,
      paidAt: new Date(),
      items: { create: [{ courseId, priceMinor: 49900, instructorShareMinor: 24950, platformShareMinor: 24950 }] },
    },
  });
  return { courseId };
}

tc('API-ACC-01', async () => {
  assert.equal((await api('GET', '/account')).status, 401, 'signed out');
  assert.equal((await api('GET', '/account/export')).status, 401);

  const acct = await createAccount('acc-export');
  await giveHistory(acct.user.id);
  const summary = await api('GET', '/account', { session: acct.session });
  assert.equal(summary.status, 200);
  assert.equal(summary.body.email, acct.email);
  assert.equal(summary.body.hasPassword, true);
  assert.deepEqual(summary.body.providers, []);
  assert.equal(summary.body.deleteBlockedReason, null);

  // Downloaded through the site's own address, as the button does.
  const res = await fetch(`${WEB}/account/download-data`, { headers: { cookie: `qademy_session=${encodeURIComponent(acct.session)}` } });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-disposition') ?? '', /attachment; filename="qademy-data-\d{4}-\d{2}-\d{2}\.json"/);
  assert.match(res.headers.get('cache-control') ?? '', /no-store/);
  const text = await res.text();
  const data = JSON.parse(text);
  assert.equal(data.account.email, acct.email);
  assert.equal(data.account.signIn.password, true);
  assert.ok(data.sessions.length >= 1, 'the devices signed in');
  assert.equal(data.learning.courses.length, 1);
  assert.ok(data.learning.courses[0].certificate?.url.includes('/certificates/'), 'the certificate and its link');
  assert.equal(data.learning.pages.length, 1);
  assert.equal(data.learning.quizAttempts[0].scorePct, 90);
  assert.equal(data.learning.notes[0].note, 'tb note: remember this');
  assert.equal(data.wishlist.length, 1);
  assert.equal(data.cart.length, 1);
  assert.equal(data.purchases[0].total, 499);
  assert.equal(data.purchases[0].courses.length, 1);
  assert.ok(data.notifications && data.community && data.teaching, 'every section is present');
  // Never secrets.
  for (const secret of ['passwordHash', 'tokenHash', 'twoFactorSecret', acct.session]) assert.ok(!text.includes(secret), `export leaks ${secret.slice(0, 12)}`);
});

tc('API-ACC-02', async () => {
  const acct = await createAccount('acc-delete');
  const { courseId } = await giveHistory(acct.user.id);
  const learnersBefore = (await prisma.course.findUnique({ where: { id: courseId } })).enrollmentCount;
  const second = await login(acct.email, acct.password); // signed in on a second device too
  assert.equal(second.status, 200);

  assert.equal((await api('POST', '/account/delete', { body: { password: acct.password } })).status, 401, 'signed out');
  const noPw = await api('POST', '/account/delete', { session: acct.session, body: {} });
  assert.equal(noPw.status, 400);
  assert.equal(noPw.body.code, 'PASSWORD_INCORRECT');
  const wrong = await api('POST', '/account/delete', { session: acct.session, body: { password: 'Not-the-password1!' } });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.body.code, 'PASSWORD_INCORRECT');
  assert.equal((await api('GET', '/account', { session: acct.session })).status, 200, 'a refused delete changes nothing');

  const ok = await api('POST', '/account/delete', { session: acct.session, body: { password: acct.password } });
  assert.equal(ok.status, 200);
  deletedIds.add(acct.user.id);
  assert.ok(ok.setCookies.some((c) => /^qademy_session=;/.test(c)), 'the session cookie is cleared');

  // Signed out everywhere, and the old password no longer works.
  assert.equal((await api('GET', '/auth/me', { session: acct.session })).body.user, null);
  assert.equal((await api('GET', '/auth/me', { session: second.session.value })).body.user, null, 'the other device too');
  assert.equal((await login(acct.email, acct.password)).status, 401);

  // Personal data gone; the order kept, without name or email; the audit log says who deleted it.
  const id = acct.user.id;
  const user = await prisma.user.findUnique({ where: { id } });
  assert.ok(user.deletedAt);
  assert.equal(user.name, 'Deleted user');
  assert.ok(!user.email.includes(acct.email.split('@')[0]), 'email replaced');
  assert.equal(user.passwordHash, null);
  for (const [name, count] of Object.entries({
    sessions: await prisma.session.count({ where: { userId: id } }),
    enrolments: await prisma.enrollment.count({ where: { userId: id } }),
    certificates: await prisma.certificate.count({ where: { enrollment: { userId: id } } }),
    progress: await prisma.lectureProgress.count({ where: { userId: id } }),
    quizAttempts: await prisma.quizAttempt.count({ where: { userId: id } }),
    notes: await prisma.note.count({ where: { userId: id } }),
    wishlist: await prisma.wishlistItem.count({ where: { userId: id } }),
    cart: await prisma.cartItem.count({ where: { userId: id } }),
    passwordHistory: await prisma.passwordHistory.count({ where: { userId: id } }),
  })) {
    assert.equal(count, 0, name);
  }
  assert.equal(await prisma.order.count({ where: { userId: id } }), 1, 'the order is kept for tax');
  assert.equal((await prisma.course.findUnique({ where: { id: courseId } })).enrollmentCount, learnersBefore - 1, 'the learner count drops');
  assert.equal(await prisma.auditLog.count({ where: { actorId: id, action: 'account.delete' } }), 1);

  // A confirmation email, and the address is free to sign up again.
  const [mail] = await waitForMail(acct.email, { subject: 'Your Qademy account has been deleted' });
  assert.ok(mail);
  const again = await api('POST', '/auth/signup/code', { body: { email: acct.email } });
  assert.equal(again.status, 202, `sign-up with the same email: ${again.status} ${JSON.stringify(again.body)}`);
});

tc('API-ACC-03', async () => {
  // Without a password (Google, LinkedIn or GitHub), the person confirms by typing their email.
  const acct = await createAccount('acc-social');
  await prisma.user.update({ where: { id: acct.user.id }, data: { passwordHash: null } });
  await prisma.oAuthAccount.create({ data: { userId: acct.user.id, provider: 'GITHUB', providerAccountId: `tb-${acct.user.id}` } });
  const summary = await api('GET', '/account', { session: acct.session });
  assert.equal(summary.body.hasPassword, false);
  assert.deepEqual(summary.body.providers, ['github']);
  const mismatch = await api('POST', '/account/delete', { session: acct.session, body: { confirmEmail: 'someone-else@qademy.test' } });
  assert.equal(mismatch.status, 400);
  assert.equal(mismatch.body.code, 'EMAIL_MISMATCH');
  const ok = await api('POST', '/account/delete', { session: acct.session, body: { confirmEmail: `  ${acct.email.toUpperCase()} ` } });
  assert.equal(ok.status, 200);
  deletedIds.add(acct.user.id);
  assert.equal(await prisma.oAuthAccount.count({ where: { userId: acct.user.id } }), 0, 'GitHub no longer signs in to it');

  // Instructors with courses or drafts, and staff, cannot delete their account here.
  for (const [who, email, password] of [
    ['instructor', 'instructor@qademy.test', 'Teach@2026'],
    ['moderator', 'moderator@qademy.test', 'Review@2026'],
  ]) {
    const s = await login(email, password);
    assert.equal(s.status, 200, `${who} logs in`);
    const sum = await api('GET', '/account', { session: s.session.value });
    assert.ok(sum.body.deleteBlockedReason, `${who}: a reason is shown`);
    const res = await api('POST', '/account/delete', { session: s.session.value, body: { password } });
    assert.equal(res.status, 409, who);
    assert.equal(res.body.code, 'ACCOUNT_DELETE_BLOCKED');
    assert.equal((await prisma.user.findFirst({ where: { email } })).deletedAt, null, `${who} still exists`);
    await api('POST', '/auth/logout', { session: s.session.value });
  }
});

tc('UI-24', async () => {
  const acct = await createAccount('acc-ui');
  await giveHistory(acct.user.id);
  const j = await journey('UI-24');
  const { page } = j;
  try {
    await page.context().addCookies([{ name: 'qademy_session', value: encodeURIComponent(acct.session), url: WEB }]);
    await j.go('/my-learning');
    await page.getByRole('link', { name: /^Account:|^[A-Z]{1,2}: account, / }).click();
    await page.getByRole('link', { name: 'Account', exact: true }).click();
    await page.waitForURL('**/account');
    await settle(page);
    assert.ok(await page.locator("main").getByText(acct.email).isVisible());
    await j.step('Open Account from the account menu: details, Download your data, Delete your account');

    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download my data' }).click()]);
    assert.match(download.suggestedFilename(), /^qademy-data-.*\.json$/);
    const data = JSON.parse(await readFile(await download.path(), 'utf8'));
    assert.equal(data.account.email, acct.email);
    assert.equal(data.learning.courses.length, 1);
    await j.step(`Download my data: ${download.suggestedFilename()} with the account, 1 course, its certificate and the purchase`);

    await page.getByRole('button', { name: 'Delete my account…' }).click();
    await page.getByLabel('Your password').fill(acct.password);
    await page.getByRole('button', { name: 'Delete my account', exact: true }).click();
    assert.ok(await page.getByText('Tick the box to confirm').isVisible(), 'the box must be ticked');
    await j.step('Delete without ticking the box: refused');
    await page.getByLabel('Your password').fill('Wrong-password1!');
    await page.getByRole('checkbox', { name: /I understand/ }).check();
    await page.getByRole('button', { name: 'Delete my account', exact: true }).click();
    await page.getByText('That password is not right.').waitFor();
    await j.step('Delete with a wrong password: refused, nothing deleted');
    await page.getByLabel('Your password').fill(acct.password);
    await page.getByRole('button', { name: 'Delete my account', exact: true }).click();
    await page.waitForURL('**/account/deleted');
    await settle(page);
    deletedIds.add(acct.user.id);
    assert.ok(await page.getByRole('heading', { name: 'Your account has been deleted' }).isVisible());
    assert.ok(await page.getByRole('link', { name: 'Log in' }).first().isVisible(), 'signed out');
    await j.step('Delete with the password: the account is deleted and the browser is signed out');

    await j.go('/account');
    await page.waitForURL('**/login?next=/account');
    await j.step('Account now asks to log in');
  } finally {
    await j.close();
  }
});
