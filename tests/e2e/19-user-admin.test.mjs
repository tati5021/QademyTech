/**
 * User management in the admin console (FR-ADM-001): suite API-USR, and UI-30 and UI-31.
 *
 * Throwaway accounts are named tb-…. An account deleted here is renamed (deleted-<id>@deleted.qademy.invalid), so
 * this file remembers every id it made and removes them, their audit entries and what was kept, at the end.
 */
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before } from 'node:test';
import { TEST_MODERATOR, TEST_SUPER_ADMIN, TEST_SUPPORT } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, inbox, login, prisma, removeLearning, sleep, uniqueEmail, waitForMail } from './helpers.mjs';

const made = new Set();
const courseSlugs = new Set();
const s = {};

before(async () => {
  await assertStackUp();
  for (const [who, acct] of [
    ['support', TEST_SUPPORT],
    ['super', TEST_SUPER_ADMIN],
    ['moderator', TEST_MODERATOR],
  ]) {
    const res = await login(acct.email, acct.password);
    assert.equal(res.status, 200, `${who} logs in (run npm run seed -w @qademy/db if the account is missing)`);
    s[who] = res.session.value;
  }
});

after(async () => {
  saveEvidence();
  await closeBrowser();
  const ids = [...made];
  if (courseSlugs.size) await prisma.course.deleteMany({ where: { slug: { in: [...courseSlugs] } } });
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

const call = (who, method, path, body) => api(method, path, { session: s[who], body });
const REASON = 'Posted spam links in the course Q&A.';

/** A throwaway account that can log in (made through sign-up), remembered for the clean-up. */
async function account(tag) {
  const a = await createAccount(tag);
  made.add(a.user.id);
  return a;
}

/** A throwaway account written straight to the database (no password), for searches. */
async function quickUser(data) {
  const u = await prisma.user.create({ data: { email: uniqueEmail('usr-q'), name: 'TB Someone', emailVerifiedAt: new Date(), ...data } });
  made.add(u.id);
  return u;
}

tc('API-USR-01', async () => {
  const learner = await account('usr-learner');
  assert.equal((await api('GET', '/admin/users')).status, 401, 'signed out');
  assert.equal((await api('GET', '/admin/users', { session: learner.session })).status, 403, 'a learner');
  assert.equal((await call('moderator', 'GET', '/admin/users')).status, 403, 'a content moderator');
  assert.equal((await call('moderator', 'GET', `/admin/users/${learner.user.id}`)).status, 403);
  assert.equal((await call('super', 'GET', '/admin/users')).status, 200, 'a super admin');

  // 30 accounts sharing a name, to page through.
  const tag = `Pager${randomBytes(3).toString('hex')}`;
  const pagers = [];
  for (let i = 0; i < 30; i++) pagers.push(await quickUser({ name: `TB ${tag} ${String(i).padStart(2, '0')}`, createdAt: new Date(Date.now() - i * 60_000) }));
  const first = await call('support', 'GET', `/admin/users?q=${tag.toLowerCase()}`);
  assert.equal(first.status, 200);
  assert.equal(first.body.total, 30);
  assert.equal(first.body.pageSize, 25);
  assert.equal(first.body.users.length, 25);
  assert.equal(first.body.users[0].name, `TB ${tag} 00`, 'newest first');
  const second = await call('support', 'GET', `/admin/users?q=${tag}&page=2`);
  assert.equal(second.body.users.length, 5);
  assert.equal(second.body.users.at(-1).name, `TB ${tag} 29`);
  assert.equal((await call('support', 'GET', `/admin/users?q=${tag}&page=99`)).body.page, 2, 'past the end shows the last page');

  // By email in capitals, and by exact id.
  const byEmail = await call('support', 'GET', `/admin/users?q=${encodeURIComponent(learner.email.toUpperCase())}`);
  assert.deepEqual(byEmail.body.users.map((u) => u.id), [learner.user.id]);
  const row = byEmail.body.users[0];
  assert.deepEqual(row.roles, ['Learner']);
  assert.equal(row.status, 'active');
  const byId = await call('support', 'GET', `/admin/users?q=${pagers[3].id}`);
  assert.deepEqual(byId.body.users.map((u) => u.id), [pagers[3].id]);

  // Status and role filters.
  const suspended = await quickUser({ name: `TB ${tag} Suspended`, suspendedAt: new Date() });
  const teacher = await quickUser({ name: `TB ${tag} Teacher`, roles: ['LEARNER', 'INSTRUCTOR'] });
  const names = async (q) => (await call('support', 'GET', `/admin/users?q=${tag}&${q}`)).body.users.map((u) => u.name);
  assert.deepEqual(await names('status=suspended'), [suspended.name]);
  assert.ok(!(await names('status=active')).includes(suspended.name));
  assert.equal((await names('status=current')).length, 25, 'the default lists active and suspended accounts');
  assert.deepEqual(await names('role=instructor'), [teacher.name]);
  assert.ok(!(await names('role=learner')).includes(teacher.name));
  assert.deepEqual(await names('role=staff'), []);
  assert.deepEqual(await names('status=deleted'), []);
  const staff = (await call('support', 'GET', '/admin/users?q=qademy.test&role=staff')).body.users.map((u) => u.email);
  for (const email of [TEST_MODERATOR.email, TEST_SUPPORT.email, TEST_SUPER_ADMIN.email]) assert.ok(staff.includes(email), email);
  // Junk filters are ignored, and a very long search is cut to 100 characters rather than refused.
  assert.equal((await call('support', 'GET', `/admin/users?q=${tag}&status=everything&role=king&page=abc`)).body.total, 32);
  assert.equal((await call('support', 'GET', `/admin/users?q=${'x'.repeat(500)}`)).status, 200);
});

tc('API-USR-02', async () => {
  const a = await account('usr-suspend');
  const id = a.user.id;
  assert.equal((await api('GET', '/auth/me', { session: a.session })).body.user?.id, id, 'signed in before');

  const short = await call('support', 'POST', `/admin/users/${id}/suspend`, { reason: 'Too short' });
  assert.equal(short.status, 400);
  assert.match(JSON.stringify(short.body.message), /at least 10 characters/);
  assert.equal((await call('support', 'POST', `/admin/users/${id}/suspend`, {})).status, 400, 'no reason');

  const done = await call('support', 'POST', `/admin/users/${id}/suspend`, { reason: `  ${REASON}  ` });
  assert.equal(done.status, 200);
  assert.equal(done.body.status, 'suspended');
  assert.equal(done.body.suspendReason, REASON, 'kept without the spaces around it');
  assert.equal(done.body.activeSessions, 0);
  assert.deepEqual(done.body.can, { suspend: false, reactivate: true, delete: true, edit: true, editRoles: false, turnOffTwoStep: false, why: null, deleteBlocked: null });
  assert.equal(done.body.history[0].label, 'Suspended');
  assert.equal(done.body.history[0].by, TEST_SUPPORT.name);
  assert.equal(done.body.history[0].reason, REASON);

  assert.equal((await api('GET', '/auth/me', { session: a.session })).body.user, null, 'the old session is gone');
  const right = await login(a.email, a.password);
  assert.equal(right.status, 403);
  assert.equal(right.body.code, 'ACCOUNT_SUSPENDED');
  assert.match(right.body.message, /This account is suspended/);
  assert.ok(!right.session, 'no session is given');
  const wrong = await login(a.email, 'Wrong#Password1');
  assert.equal(wrong.status, 401);
  assert.equal(wrong.body.code, 'INVALID_CREDENTIALS', 'a wrong password does not reveal the suspension');
  await api('POST', '/auth/password/forgot', { body: { email: a.email } });

  const [mail] = await waitForMail(a.email, { subject: 'suspended' });
  assert.equal(mail.subject, 'Your Qademy account has been suspended');
  assert.ok(mail.text.includes(REASON), 'the email gives the reason');
  assert.match(mail.text, /courses, progress and purchases are kept/);
  await sleep(1500);
  assert.equal((await inbox(a.email, 'Reset')).length, 0, 'no password reset email for a suspended account');

  const audit = await prisma.auditLog.findFirst({ where: { targetId: id, action: 'user.suspend' } });
  assert.ok(audit);
  assert.equal(audit.after.reason, REASON);
  assert.equal(audit.actorId, (await prisma.user.findUnique({ where: { email: TEST_SUPPORT.email } })).id);

  const again = await call('support', 'POST', `/admin/users/${id}/suspend`, { reason: REASON });
  assert.equal(again.status, 409);
  assert.equal(again.body.code, 'USER_STATE');

  const back = await call('support', 'POST', `/admin/users/${id}/reactivate`);
  assert.equal(back.status, 200);
  assert.equal(back.body.status, 'active');
  assert.equal(back.body.suspendReason, null);
  assert.deepEqual(back.body.history.map((h) => h.label), ['Reactivated', 'Suspended']);
  const [welcome] = await waitForMail(a.email, { subject: 'active again' });
  assert.match(welcome.text, /You can log in again/);
  assert.equal((await login(a.email, a.password)).status, 200, 'logs in again');
  assert.equal((await call('support', 'POST', `/admin/users/${id}/reactivate`)).status, 409, 'not suspended any more');
});

tc('API-USR-03', async () => {
  const me = (await prisma.user.findUnique({ where: { email: TEST_SUPPORT.email } })).id;
  const own = await call('support', 'GET', `/admin/users/${me}`);
  assert.equal(own.status, 200);
  assert.match(own.body.can.why, /your own account/);
  assert.equal(own.body.can.suspend, false);
  const self = await call('support', 'POST', `/admin/users/${me}/suspend`, { reason: REASON });
  assert.equal(self.status, 403);
  assert.equal(self.body.code, 'USER_SELF');
  assert.equal((await call('support', 'DELETE', `/admin/users/${me}`, { reason: REASON })).body.code, 'USER_SELF');

  // A throwaway content moderator: staff.
  const mod = await account('usr-staff');
  await prisma.user.update({ where: { id: mod.user.id }, data: { roles: ['LEARNER', 'ADMIN'], adminRole: 'CONTENT_MODERATOR' } });
  const seen = await call('support', 'GET', `/admin/users/${mod.user.id}`);
  assert.deepEqual(seen.body.roles, ['Learner', 'Content moderator']);
  assert.equal(seen.body.can.why, 'Only a super admin can change, suspend or delete a staff account.');
  for (const [method, path, body] of [
    ['POST', '/suspend', { reason: REASON }],
    ['DELETE', '', { reason: REASON }],
  ]) {
    const res = await call('support', method, `/admin/users/${mod.user.id}${path}`, body);
    assert.equal(res.status, 403, `${method} ${path}`);
    assert.equal(res.body.code, 'USER_STAFF');
  }
  assert.equal((await call('super', 'GET', `/admin/users/${mod.user.id}`)).body.can.suspend, true, 'a super admin may');
  assert.equal((await call('super', 'POST', `/admin/users/${mod.user.id}/suspend`, { reason: REASON })).body.status, 'suspended');
  assert.equal((await call('super', 'POST', `/admin/users/${mod.user.id}/reactivate`)).body.status, 'active');

  for (const [method, path, body] of [
    ['GET', '', undefined],
    ['POST', '/suspend', { reason: REASON }],
    ['POST', '/reactivate', undefined],
    ['DELETE', '', { reason: REASON }],
  ]) {
    const res = await call('support', method, `/admin/users/tb-no-such-account${path}`, body);
    assert.equal(res.status, 404, `${method} ${path}`);
    assert.equal(res.body.code, 'USER_NOT_FOUND');
  }

  // A suspended instructor is not offered when giving a course to someone.
  const teacher = await account('usr-teacher');
  await prisma.user.update({ where: { id: teacher.user.id }, data: { roles: ['LEARNER', 'INSTRUCTOR'] } });
  const offered = async () => (await call('super', 'GET', '/admin/instructors')).body.map((i) => i.id);
  assert.ok((await offered()).includes(teacher.user.id));
  await call('support', 'POST', `/admin/users/${teacher.user.id}/suspend`, { reason: REASON });
  assert.ok(!(await offered()).includes(teacher.user.id), 'hidden while suspended');
  await call('support', 'POST', `/admin/users/${teacher.user.id}/reactivate`);
  assert.ok((await offered()).includes(teacher.user.id));
});

tc('API-USR-04', async () => {
  // An instructor who still teaches a course can't be deleted until it has another instructor.
  const teacher = await account('usr-teaches');
  await prisma.user.update({ where: { id: teacher.user.id }, data: { roles: ['LEARNER', 'INSTRUCTOR'] } });
  const slug = `tb-usr-${randomBytes(3).toString('hex')}`;
  courseSlugs.add(slug);
  await prisma.course.create({ data: { slug, title: 'TB Taught Course', status: 'UNPUBLISHED', instructorId: teacher.user.id } });
  const blocked = await call('support', 'DELETE', `/admin/users/${teacher.user.id}`, { reason: REASON });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.code, 'USER_DELETE_BLOCKED');
  assert.match(blocked.body.message, /teaches a course\. Hand it to another instructor/);
  const detail = await call('support', 'GET', `/admin/users/${teacher.user.id}`);
  assert.equal(detail.body.can.delete, false);
  assert.match(detail.body.can.deleteBlocked, /teaches a course/);
  assert.deepEqual(detail.body.coursesTaught, [{ slug, title: 'TB Taught Course', status: 'UNPUBLISHED' }]);
  const other = (await prisma.user.findUnique({ where: { email: TEST_SUPER_ADMIN.email } })).id;
  await prisma.course.update({ where: { slug }, data: { instructorId: other } });
  assert.equal((await call('support', 'DELETE', `/admin/users/${teacher.user.id}`, { reason: REASON })).body.status, 'deleted');

  // A learner with a history.
  const a = await account('usr-delete');
  const id = a.user.id;
  const quiz = await prisma.quiz.findFirst({ where: { lecture: { section: { course: { status: 'PUBLISHED' } } } }, select: { lecture: { select: { id: true, section: { select: { courseId: true } } } } } });
  const courseId = quiz.lecture.section.courseId;
  const lectureId = quiz.lecture.id;
  const enrollment = await prisma.enrollment.create({ data: { userId: id, courseId, progressPct: 100, completedAt: new Date() } });
  await prisma.course.update({ where: { id: courseId }, data: { enrollmentCount: { increment: 1 } } });
  await prisma.certificate.create({ data: { enrollmentId: enrollment.id, verifyCode: `TBU${Date.now().toString(36).toUpperCase()}` } });
  await prisma.lectureProgress.create({ data: { userId: id, lectureId, completedAt: new Date() } });
  await prisma.note.create({ data: { userId: id, lectureId, timestampSeconds: 3, body: 'tb note' } });
  await prisma.courseDraft.create({ data: { authorId: id, title: 'TB Unpublished Draft', slug: `tb-usr-draft-${randomBytes(3).toString('hex')}`, content: { modules: [] } } });
  const order = await prisma.order.create({
    data: {
      userId: id,
      status: 'PAID',
      gateway: 'SANDBOX',
      subtotalMinor: 49900,
      totalMinor: 49900,
      currency: 'INR',
      paidAt: new Date(),
      invoice: { kind: 'TAX_INVOICE', number: 'TB/USR/1', buyer: { name: a.user.name, email: a.email } },
      items: { create: [{ courseId, priceMinor: 49900, instructorShareMinor: 24950, platformShareMinor: 24950 }] },
    },
  });
  const before = (await call('support', 'GET', `/admin/users/${id}`)).body;
  assert.equal(before.enrollments, 1);
  assert.equal(before.certificates, 1);
  assert.equal(before.paidOrders, 1);
  assert.deepEqual(before.paid, [{ currency: 'INR', totalMinor: 49900 }]);
  assert.equal(before.drafts, 1);
  assert.deepEqual(before.signIns, ['Password']);
  assert.ok(before.lastSignInAt);

  assert.equal((await call('support', 'DELETE', `/admin/users/${id}`, { reason: 'short' })).status, 400, 'a reason is needed');
  const gone = await call('support', 'DELETE', `/admin/users/${id}`, { reason: REASON });
  assert.equal(gone.status, 200);
  assert.equal(gone.body.status, 'deleted');
  assert.equal(gone.body.name, 'Deleted user');
  assert.equal(gone.body.email, `deleted-${id}@deleted.qademy.invalid`);
  assert.deepEqual(gone.body.signIns, []);
  assert.equal(gone.body.enrollments, 0);
  assert.equal(gone.body.certificates, 0);
  assert.equal(gone.body.drafts, 0);
  assert.deepEqual(gone.body.can, { suspend: false, reactivate: false, delete: false, edit: false, editRoles: false, turnOffTwoStep: false, why: null, deleteBlocked: null });
  assert.equal(gone.body.history[0].label, 'Deleted by an admin');
  assert.equal(gone.body.history[0].reason, REASON);
  assert.equal(await prisma.lectureProgress.count({ where: { userId: id } }), 0);
  assert.equal(await prisma.note.count({ where: { userId: id } }), 0);
  assert.equal(await prisma.session.count({ where: { userId: id } }), 0);
  const kept = await prisma.order.findUnique({ where: { id: order.id } });
  assert.equal(kept.totalMinor, 49900, 'the order is kept for tax');
  assert.deepEqual(kept.invoice.buyer, { name: 'Deleted user', email: null });

  const [mail] = await waitForMail(a.email, { subject: 'deleted' });
  assert.match(mail.text, /A Qademy administrator has deleted your account/);
  assert.ok(mail.text.includes(REASON));

  assert.equal((await call('support', 'DELETE', `/admin/users/${id}`, { reason: REASON })).status, 404, 'already deleted');
  assert.equal((await login(a.email, a.password)).status, 401, 'no log-in');
  const listed = (await call('support', 'GET', `/admin/users?q=${id}&status=deleted`)).body.users;
  assert.deepEqual(listed.map((u) => [u.id, u.status]), [[id, 'deleted']]);
  assert.equal((await call('support', 'GET', `/admin/users?q=${id}`)).body.total, 0, 'not in the default list');
});

tc('UI-30', async () => {
  const a = await account('usr-ui');
  const j = await journey('UI-30', { session: s.support });
  try {
    const { page } = j;
    await j.go('/admin');
    await page.getByRole('link', { name: /Users/ }).first().waitFor();
    await j.step('Admin home: support sees the Users card');
    await page.getByRole('link', { name: /^Users/ }).first().click();
    await page.waitForURL('**/admin/users');
    await page.getByRole('searchbox', { name: 'Search', exact: true }).fill(a.email);
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page.waitForURL(/q=/);
    await page.getByText('1 account.').waitFor();
    await j.step('Search by email: one account found');

    await page.getByRole('link', { name: a.user.name }).click();
    await page.waitForURL(`**/admin/users/${a.user.id}`);
    await page.getByRole('heading', { name: 'Account actions' }).waitFor();
    await j.step('The account: its details, sign-ins and actions');

    await page.getByRole('button', { name: 'Suspend account' }).click();
    await page.getByLabel(/Reason/).fill('Too short');
    await page.getByRole('button', { name: 'Suspend account' }).last().click();
    await page.getByText(/Give a reason of at least 10 characters/).waitFor();
    await j.step('A reason under 10 characters is flagged');
    await page.getByLabel(/Reason/).fill(REASON);
    await page.getByRole('button', { name: 'Suspend account' }).last().click();
    await page.getByText(/account is suspended, and they have been emailed/).waitFor();
    assert.ok(await page.getByText(`: ${REASON}`).isVisible(), 'the reason is shown');
    assert.ok(await page.locator('li', { hasText: 'Suspended by Test Support' }).isVisible(), 'the history names the admin');
    await j.step('Suspended: the banner gives the reason, and the history the admin');

    await page.getByRole('button', { name: 'Reactivate account' }).click();
    await page.getByText(/can log in again, and has been emailed/).waitFor();
    await j.step('Reactivate: the account is Active again');

    await page.getByRole('button', { name: 'Delete account' }).click();
    await page.getByLabel(/Reason/).fill(REASON);
    await page.getByRole('button', { name: 'Delete account for good' }).click();
    await page.getByText('Type DELETE in capitals to confirm.').waitFor();
    await j.step('Delete: it asks for DELETE first');
    await page.getByLabel('Type DELETE to confirm').fill('DELETE');
    await page.getByRole('button', { name: 'Delete account for good' }).click();
    await page.getByRole('heading', { name: 'Deleted user' }).waitFor();
    assert.equal(await page.getByRole('heading', { name: 'Account actions' }).count(), 0, 'no actions on a deleted account');
    await j.step('Deleted: an anonymous "Deleted user" with its history');

    await j.go(`/admin/users?status=deleted&q=${a.user.id}`);
    await page.getByText('1 account.').waitFor();
    await j.step('The Deleted filter lists it');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});

tc('UI-31', async () => {
  const a = await account('usr-login');
  assert.equal((await call('support', 'POST', `/admin/users/${a.user.id}/suspend`, { reason: REASON })).status, 200);
  const j = await journey('UI-31');
  try {
    const { page } = j;
    await j.go('/login');
    await page.getByLabel('Email', { exact: true }).fill(a.email);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByLabel('Password', { exact: true }).fill(a.password);
    await page.getByRole('button', { name: /^Log in/ }).click();
    await page.getByText(/This account is suspended/).waitFor();
    assert.ok(page.url().includes('/login'), 'stays on the log-in page');
    await j.step('A suspended learner logs in: told the account is suspended');

    const mod = (await prisma.user.findUnique({ where: { email: TEST_MODERATOR.email } })).id;
    await j.context.addCookies([{ name: 'qademy_session', value: s.support, url: process.env.TEST_WEB_URL ?? 'http://localhost:3000' }]);
    await j.go(`/admin/users/${mod}`);
    await page.getByText('Only a super admin can change, suspend or delete a staff account.').waitFor();
    assert.equal(await page.getByRole('button', { name: 'Suspend account' }).count(), 0);
    await j.step('Support opens a staff account: no actions, only why');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});

// ------------------------------------------------------------------ editing, bulk actions and the audit log

tc('API-USR-05', async () => {
  const a = await account('usr-edit');
  const id = a.user.id;
  const other = await account('usr-edit-other');
  const edit = (who, body) => call(who, 'PATCH', `/admin/users/${id}`, body);

  // Refused edits.
  for (const [body, pattern] of [
    [{ name: '   ' }, /Give a name/],
    [{ email: 'not-an-email' }, /valid email/],
    [{ email: `deleted-x@deleted.qademy.invalid` }, /reserved/],
    [{ adminRole: 'KING' }, /./],
  ]) {
    const res = await edit('support', body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.match(JSON.stringify(res.body.message), pattern);
  }
  const taken = await edit('support', { email: other.email.toUpperCase() });
  assert.equal(taken.status, 409);
  assert.equal(taken.body.code, 'USER_EMAIL_TAKEN');
  const same = await edit('support', { name: a.user.name, email: a.email });
  assert.equal(same.status, 400);
  assert.equal(same.body.code, 'USER_NO_CHANGE');

  // Name and email: the new address starts unverified, both addresses are told, and it logs in with the new one.
  const newEmail = uniqueEmail('usr-edited');
  const done = await edit('support', { name: '  Ada   Edited ', email: newEmail.toUpperCase(), note: 'Asked by email on 12 Dec.' });
  assert.equal(done.status, 200);
  assert.equal(done.body.name, 'Ada Edited', 'spaces tidied');
  assert.equal(done.body.email, newEmail, 'kept in lower case');
  assert.equal(done.body.emailVerified, false);
  assert.equal(done.body.history[0].label, 'Edited');
  assert.equal(done.body.history[0].reason, 'Asked by email on 12 Dec.');
  const audit = await prisma.auditLog.findFirst({ where: { targetId: id, action: 'user.update' } });
  assert.deepEqual(audit.before, { name: a.user.name, email: a.email, emailVerified: true });
  assert.deepEqual(audit.after, { name: 'Ada Edited', email: newEmail, emailVerified: false, reason: 'Asked by email on 12 Dec.' });
  for (const to of [newEmail, a.email]) {
    const [mail] = await waitForMail(to, { subject: 'was changed' });
    assert.match(mail.text, new RegExp(`Email: ${a.email.replace(/[.]/g, '\\.')} → ${newEmail.replace(/[.]/g, '\\.')}`));
    assert.match(mail.text, /Name: .* → Ada Edited/);
    assert.match(mail.text, /Asked by email on 12 Dec\./);
  }
  assert.equal((await login(newEmail, a.password)).status, 200, 'logs in with the new address');
  assert.equal((await edit('support', { emailVerified: true })).body.emailVerified, true, 'marked verified');

  // Roles: support gives and takes the instructor role, but not admin roles.
  const teacher = await edit('support', { instructor: true });
  assert.deepEqual(teacher.body.roles, ['Learner', 'Instructor']);
  const supportGives = await edit('support', { adminRole: 'SUPPORT' });
  assert.equal(supportGives.status, 403);
  assert.match(supportGives.body.message, /Only a super admin can give or take away admin roles/);
  assert.equal((await call('support', 'GET', `/admin/users/${id}`)).body.can.editRoles, false);
  assert.equal((await call('super', 'GET', `/admin/users/${id}`)).body.can.editRoles, true);

  // A course they teach blocks taking the instructor role away.
  const slug = `tb-usr-${randomBytes(3).toString('hex')}`;
  courseSlugs.add(slug);
  await prisma.course.create({ data: { slug, title: 'TB Edit Course', status: 'UNPUBLISHED', instructorId: id } });
  const blocked = await edit('support', { instructor: false });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.code, 'USER_ROLE_BLOCKED');
  await prisma.course.delete({ where: { slug } });
  assert.deepEqual((await edit('support', { instructor: false })).body.roles, ['Learner']);

  // A super admin makes them a support admin: it works at once, and support can no longer change the account.
  const session = (await login(newEmail, a.password)).session.value;
  const made = await edit('super', { adminRole: 'SUPPORT', note: 'Joining the support team.' });
  assert.equal(made.status, 200);
  assert.deepEqual(made.body.roles, ['Learner', 'Support admin']);
  assert.equal((await prisma.user.findUnique({ where: { id } })).roles.includes('ADMIN'), true);
  const me = (await api('GET', '/auth/me', { session })).body.user;
  assert.equal(me.canManageUsers, true, 'their open session gets the new role');
  assert.equal(me.canViewAudit, false);
  // FR-ACC-006: new staff must turn on two-step sign-in before the admin screens open to them.
  assert.equal(me.mustTurnOnTwoStep, true);
  const refused = await api('GET', '/admin/users', { session });
  assert.equal(refused.status, 403);
  assert.equal(refused.body.code, 'TWO_STEP_REQUIRED');
  await prisma.user.update({ where: { id }, data: { twoStepEnabledAt: new Date() } });
  assert.equal((await api('GET', '/admin/users', { session })).status, 200);
  assert.equal((await edit('support', { name: 'Not Allowed' })).body.code, 'USER_STAFF', 'support cannot change a staff account');
  const selfEdit = await api('PATCH', `/admin/users/${id}`, { session, body: { name: 'Myself' } });
  assert.equal(selfEdit.body.code, 'USER_SELF', 'nor their own');
  const removed = await edit('super', { adminRole: null });
  assert.deepEqual(removed.body.roles, ['Learner']);
  assert.equal((await api('GET', '/auth/me', { session })).body.user.canManageUsers, false, 'taken away at once');
  assert.equal((await api('GET', '/admin/users', { session })).status, 403);
  assert.equal((await call('moderator', 'PATCH', `/admin/users/${id}`, { name: 'X' })).status, 403, 'moderators cannot edit');
});

tc('API-USR-06', async () => {
  const a = await account('usr-bulk-a');
  const b = await account('usr-bulk-b');
  const c = await account('usr-bulk-c');
  const staff = await account('usr-bulk-staff');
  await prisma.user.update({ where: { id: staff.user.id }, data: { roles: ['LEARNER', 'ADMIN'], adminRole: 'FINANCE' } });
  const bulk = (who, body) => call(who, 'POST', '/admin/users/bulk', body);

  assert.equal((await bulk('moderator', { ids: [a.user.id], action: 'suspend', reason: REASON })).status, 403);
  assert.equal((await bulk('support', { ids: [], action: 'suspend', reason: REASON })).status, 400, 'none chosen');
  assert.equal((await bulk('support', { ids: Array.from({ length: 101 }, (_, i) => `x${i}`), action: 'suspend', reason: REASON })).status, 400, 'over 100');
  assert.equal((await bulk('support', { ids: [a.user.id], action: 'ban', reason: REASON })).status, 400, 'unknown action');
  const noReason = await bulk('support', { ids: [a.user.id], action: 'suspend' });
  assert.equal(noReason.status, 400);
  assert.match(noReason.body.message, /at least 10 characters/);

  await call('support', 'POST', `/admin/users/${c.user.id}/suspend`, { reason: REASON });
  const res = await bulk('support', { ids: [a.user.id, b.user.id, b.user.id, c.user.id, staff.user.id, 'tb-no-such-account'], action: 'suspend', reason: REASON });
  assert.equal(res.status, 200);
  const by = Object.fromEntries(res.body.map((r) => [r.id, r]));
  assert.equal(res.body.length, 5, 'a repeated id counts once');
  assert.deepEqual([by[a.user.id].ok, by[b.user.id].ok], [true, true]);
  assert.equal(by[a.user.id].name, a.user.name);
  assert.match(by[c.user.id].message, /already suspended/);
  assert.equal(by[staff.user.id].name, staff.user.name, 'skipped accounts are named too');
  assert.match(by[staff.user.id].message, /Only a super admin/);
  assert.match(by['tb-no-such-account'].message, /no account with that id/);
  for (const x of [a, b]) {
    assert.ok((await prisma.user.findUnique({ where: { id: x.user.id } })).suspendedAt);
    assert.equal((await waitForMail(x.email, { subject: 'suspended' })).length, 1, 'each is emailed');
  }

  // Reactivate needs no reason.
  const back = await bulk('support', { ids: [a.user.id, b.user.id, c.user.id], action: 'reactivate' });
  assert.deepEqual(back.body.map((r) => r.ok), [true, true, true]);

  // Delete skips someone who teaches a course.
  const slug = `tb-usr-${randomBytes(3).toString('hex')}`;
  courseSlugs.add(slug);
  await prisma.user.update({ where: { id: b.user.id }, data: { roles: ['LEARNER', 'INSTRUCTOR'] } });
  await prisma.course.create({ data: { slug, title: 'TB Bulk Course', status: 'UNPUBLISHED', instructorId: b.user.id } });
  const del = await bulk('support', { ids: [a.user.id, b.user.id], action: 'delete', reason: REASON });
  assert.deepEqual(del.body.map((r) => [r.ok, r.message.slice(0, 30)]), [
    [true, 'Deleted'],
    [false, `${b.user.name} teaches a course. Ha`.slice(0, 30)],
  ]);
  assert.ok((await prisma.user.findUnique({ where: { id: a.user.id } })).deletedAt);
  assert.equal((await prisma.user.findUnique({ where: { id: b.user.id } })).deletedAt, null);
  // A super admin's bulk action reaches staff accounts.
  assert.equal((await bulk('super', { ids: [staff.user.id], action: 'suspend', reason: REASON })).body[0].ok, true);
});

tc('API-AUD-01', async () => {
  const a = await account('usr-audit');
  const id = a.user.id;
  const learner = await account('usr-audit-learner');
  assert.equal((await api('GET', '/admin/audit')).status, 401);
  assert.equal((await api('GET', '/admin/audit', { session: learner.session })).status, 403);
  for (const who of ['support', 'moderator']) {
    assert.equal((await call(who, 'GET', '/admin/audit')).status, 403, who);
    assert.equal((await call(who, 'GET', '/admin/audit/export')).status, 403, who);
  }

  // Three actions on one account, one of them with a reason that looks like a spreadsheet formula.
  const formula = '=HYPERLINK("http://example.com","click me")';
  await call('support', 'PATCH', `/admin/users/${id}`, { name: 'Audit Subject', note: 'Renamed at their request.' });
  await call('support', 'POST', `/admin/users/${id}/suspend`, { reason: formula });
  await call('super', 'POST', `/admin/users/${id}/reactivate`);

  const log = await call('super', 'GET', `/admin/audit?target=${id}`);
  assert.equal(log.status, 200);
  assert.equal(log.body.total, 3);
  assert.equal(log.body.pageSize, 50);
  assert.deepEqual(log.body.entries.map((e) => e.label), ['Account reactivated', 'Account suspended', 'Account edited'], 'newest first');
  const [react, susp, edit] = log.body.entries;
  assert.equal(react.actor.name, TEST_SUPER_ADMIN.name);
  assert.equal(susp.actor.email, TEST_SUPPORT.email);
  assert.deepEqual(susp.target, { type: 'Account', id, label: `Audit Subject (${a.email})`, href: `/admin/users/${id}` });
  assert.equal(susp.reason, formula);
  assert.equal(edit.reason, 'Renamed at their request.');
  assert.deepEqual(edit.before, { name: a.user.name });
  assert.ok(log.body.actions.some((x) => x.action === 'user.suspend' && x.label === 'Account suspended' && x.count >= 1));

  // Filters: action, group, who did it, and dates (India time).
  const count = async (q) => (await call('super', 'GET', `/admin/audit?target=${id}&${q}`)).body.total;
  assert.equal(await count('action=user.suspend'), 1);
  assert.equal(await count('action=user'), 3);
  assert.equal(await count('action=course'), 0);
  assert.equal(await count(`actor=${encodeURIComponent('Test Support')}`), 2);
  assert.equal(await count(`actor=${TEST_SUPER_ADMIN.email.toUpperCase()}`), 1);
  const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
  assert.equal(await count(`from=${today}&to=${today}`), 3);
  assert.equal(await count('from=2020-01-01&to=2020-12-31'), 0);
  assert.equal(await count('from=not-a-date'), 3, 'a bad date is ignored');
  // Course actions are in the log too, with their own labels.
  const all = await call('super', 'GET', '/admin/audit?action=course');
  assert.ok(all.body.entries.every((e) => e.action.startsWith('course.') && e.label !== e.action));

  // CSV: the same filtered entries, with formulas defused.
  const res = await fetch(`${process.env.TEST_WEB_URL ?? 'http://localhost:3000'}/admin/audit/export?target=${id}`, { headers: { cookie: `qademy_session=${s.super}` } });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^text\/csv/);
  assert.match(res.headers.get('content-disposition'), /attachment; filename="qademy-audit-log-\d{4}-\d{2}-\d{2}\.csv"/);
  const bytes = Buffer.from(await res.arrayBuffer());
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'a byte-order mark, so spreadsheets read it as UTF-8');
  const csv = '\uFEFF' + bytes.subarray(3).toString('utf8');
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 4, 'a header and three rows');
  assert.equal(lines[0], '"Time (UTC)","Action","Action code","By","By email","Target type","Target id","Target","Reason","Before","After"');
  assert.ok(lines[2].includes(`"'=HYPERLINK(""http://example.com"",""click me"")"`), 'the formula starts with an apostrophe');
});

tc('UI-32', async () => {
  const a = await account('usr-ui-edit');
  const j = await journey('UI-32', { session: s.support });
  try {
    const { page } = j;
    await j.go(`/admin/users/${a.user.id}`);
    await page.getByRole('button', { name: 'Edit details and roles' }).click();
    await page.getByText('Only a super admin can give or take away admin roles.').waitFor();
    await j.step('Support opens the edit form: name, email, verified and instructor, but no admin role');
    await page.getByLabel('Name', { exact: true }).fill('');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.getByText('Give a name.').waitFor();
    await page.getByLabel('Name', { exact: true }).fill('Grace Edited');
    await page.getByLabel(/Instructor: can build courses/).check();
    await page.getByLabel(/^Note/).fill('Asked to teach a course.');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.getByText('Saved. They have been emailed about the change.').waitFor();
    await page.getByRole('heading', { name: 'Grace Edited' }).waitFor();
    assert.ok(await page.getByText('Learner, Instructor').isVisible());
    assert.ok(await page.locator('li', { hasText: 'Edited by Test Support' }).isVisible());
    await j.step('Rename and make an instructor: saved, with the note in the history');

    await j.context.clearCookies();
    await j.context.addCookies([{ name: 'qademy_session', value: s.super, url: process.env.TEST_WEB_URL ?? 'http://localhost:3000' }]);
    const k = j;
    await k.go(`/admin/users/${a.user.id}`);
    await page.getByRole('button', { name: 'Edit details and roles' }).click();
    await page.getByLabel('Admin role').selectOption('CONTENT_MODERATOR');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.getByText('Learner, Instructor, Content moderator').waitFor();
    await k.step('A super admin makes them a content moderator (after confirming)');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});

tc('UI-33', async () => {
  const tag = `Bulk${randomBytes(3).toString('hex')}`;
  const people = [];
  for (const n of ['One', 'Two', 'Three']) {
    const x = await account('usr-ui-bulk');
    await prisma.user.update({ where: { id: x.user.id }, data: { name: `TB ${tag} ${n}` } });
    people.push(x);
  }
  await prisma.user.update({ where: { id: people[2].user.id }, data: { roles: ['LEARNER', 'ADMIN'], adminRole: 'FINANCE' } });
  const j = await journey('UI-33', { session: s.support });
  try {
    const { page } = j;
    await j.go(`/admin/users?q=${tag}`);
    await page.getByText('3 accounts.').waitFor();
    await page.getByLabel('Choose every account on this page').check();
    const bar = page.getByRole('form', { name: 'Bulk action' });
    await bar.getByText('3 chosen').waitFor();
    await j.step('Tick every account on the page: the bulk action bar appears');
    await bar.getByRole('button', { name: 'Suspend 3 accounts' }).click();
    await bar.getByText(/at least 10 characters/).waitFor();
    await bar.getByLabel(/^Reason/).fill(REASON);
    await bar.getByRole('button', { name: 'Suspend 3 accounts' }).click();
    await page.getByText('2 of 3 accounts changed, and emailed.').waitFor();
    await page.getByText(`Skipped TB ${tag} Three: Only a super admin can change, suspend or delete a staff account.`).waitFor();
    await page.getByRole('row', { name: new RegExp(`TB ${tag} One`) }).getByText('Suspended').waitFor();
    await j.step('Suspend them with a reason: two are suspended, the staff account is skipped and says why');

    await page.getByLabel(`Choose TB ${tag} One`).check();
    await page.getByLabel(`Choose TB ${tag} Two`).check();
    await bar.getByLabel('Action').selectOption('delete');
    await bar.getByLabel(/^Reason/).fill(REASON);
    await bar.getByRole('button', { name: 'Delete 2 accounts' }).click();
    await bar.getByText('Type DELETE in capitals to confirm.').waitFor();
    await bar.getByLabel('Type DELETE to confirm').fill('DELETE');
    await bar.getByRole('button', { name: 'Delete 2 accounts' }).click();
    await page.getByText('2 of 2 accounts changed, and emailed.').waitFor();
    await page.getByText('1 account.').waitFor();
    await j.step('Delete two after typing DELETE: they leave the list');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});

tc('UI-34', async () => {
  const a = await account('usr-ui-audit');
  await call('support', 'POST', `/admin/users/${a.user.id}/suspend`, { reason: REASON });
  const j = await journey('UI-34', { session: s.super });
  try {
    const { page } = j;
    await j.go('/admin');
    await page.getByRole('link', { name: /Audit log/ }).first().click();
    await page.waitForURL('**/admin/audit');
    await page.getByRole('heading', { name: 'Audit log' }).waitFor();
    await j.step('A super admin opens the audit log from Admin');
    await page.getByLabel('Action').selectOption('user.suspend');
    await page.getByLabel('Done to (id)').fill(a.user.id);
    await page.getByRole('button', { name: 'Filter' }).click();
    await page.getByText('1 entry.').waitFor();
    await j.step('Filter by action and account: one entry');
    await page.locator('summary', { hasText: 'Account suspended' }).click();
    await page.getByText('"suspendedAt": null').waitFor();
    assert.ok(await page.getByText(REASON).first().isVisible());
    await j.step('Open it: who, the reason, and the values before and after');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /Download CSV/ }).click()]);
    assert.match(download.suggestedFilename(), /^qademy-audit-log-\d{4}-\d{2}-\d{2}\.csv$/);
    await j.step(`Download CSV: ${download.suggestedFilename()}`);

    await j.context.clearCookies();
    await j.context.addCookies([{ name: 'qademy_session', value: s.support, url: process.env.TEST_WEB_URL ?? 'http://localhost:3000' }]);
    await j.go('/admin/audit');
    await page.waitForURL((u) => u.pathname === '/admin');
    await page.getByRole('heading', { name: 'Admin' }).waitFor();
    assert.equal(await page.getByRole('link', { name: /Audit log/ }).count(), 0);
    await j.step('Support is sent back to Admin, which has no audit log card');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});
