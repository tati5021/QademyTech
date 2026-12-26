/**
 * Notification choices and one-click unsubscribe (FR-NOT-007, suite API-NPF): people choose which optional
 * notifications they get, by email and on Qademy; each optional email carries an unsubscribe link and the
 * List-Unsubscribe headers (RFC 8058), and the link works without logging in.
 *
 * The notifications sent are real: the test instructor submits a one-page course and the test moderator sends it back.
 * UI-44 changes a choice on the Account page and unsubscribes from an email in Chrome. Uses the seeded test instructor,
 * moderator and learner; their choices are reset before and after, and the drafts (tb-npf-…) are removed.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, saveEvidence } from './browser.mjs';
import {
  api,
  assertStackUp,
  inbox,
  login,
  MAILPIT,
  prisma,
  reseed,
  sleep,
  TEST_LEARNER,
  waitForMail,
  WEB,
} from './helpers.mjs';

const s = {};
const draftIds = [];
const call = (who, method, path, body) =>
  api(method, path, { session: who ? s[who] : undefined, body });
const EMAILS = [TEST_INSTRUCTOR.email, TEST_MODERATOR.email, TEST_LEARNER.email];

async function resetChoices() {
  await prisma.user.updateMany({
    where: { email: { in: EMAILS } },
    data: { notificationPrefs: {}, marketingOptIn: false },
  });
}

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({
    where: { slug: { startsWith: 'tb-npf' } },
    select: { id: true },
  });
  const all = [...new Set([...draftIds, ...drafts.map((d) => d.id)])];
  await prisma.auditLog.deleteMany({ where: { targetId: { in: all } } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: all } } });
  await prisma.notification.deleteMany({
    where: { user: { email: { in: EMAILS } }, title: { contains: 'TB NPF' } },
  });
  await resetChoices();
}

/** Delete the Mailpit messages about these tests' courses, so each check sees only new ones. */
async function clearMail() {
  for (const to of EMAILS) {
    const ids = (await inbox(to)).filter((m) => m.Subject.includes('TB NPF')).map((m) => m.ID);
    if (ids.length)
      await fetch(`${MAILPIT}/api/v1/messages`, {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ IDs: ids }),
      });
  }
}

/** The test instructor builds a one-page course and submits it; the moderator sends it back. Returns the draft id and title. */
async function submitAndReject(title, { reject = true } = {}) {
  const slug = `tb-npf-${Math.random().toString(36).slice(2, 8)}`;
  const draft = await call('teacher', 'POST', '/studio/drafts', { title });
  assert.equal(draft.status, 201, JSON.stringify(draft.body));
  draftIds.push(draft.body.id);
  const details = {
    slug,
    title,
    subtitle: 'A course made by the tests.',
    description: 'A course made by the notification tests, to send for review and send back.',
    level: 'BEGINNER',
    outcomes: ['Check notification choices'],
    requirements: [],
    priceMinor: 0,
    codeLanguage: 'PYTHON',
    previewPages: 0,
    categoryId: null,
  };
  const pid = `${slug.replace(/-/g, '')}p1`.slice(0, 12).padEnd(12, 'n');
  const content = {
    modules: [
      {
        id: 'tbnpfmodul01',
        title: 'Module 1',
        lessons: [
          {
            id: 'tbnpflesso01',
            title: 'Lesson 1',
            pages: [{ id: pid, title: 'Welcome', kind: 'text', markdown: 'Hello.' }],
          },
        ],
      },
    ],
  };
  assert.equal(
    (await call('teacher', 'PUT', `/studio/drafts/${draft.body.id}`, { details, content })).status,
    200,
  );
  const submitted = await call('teacher', 'POST', `/studio/drafts/${draft.body.id}/submit`);
  assert.equal(submitted.status, 200, JSON.stringify(submitted.body));
  if (reject) {
    const rejected = await call('mod', 'POST', `/admin/review/drafts/${draft.body.id}/reject`, {
      note: 'Please add an example to the first page.',
    });
    assert.equal(rejected.status, 200, JSON.stringify(rejected.body));
  }
  return { id: draft.body.id, title };
}

const inApp = (email, title) =>
  prisma.notification.findMany({ where: { user: { email }, title: { contains: title } } });

/** Wait a little for an email that should not come (the worker sends within a second or two). */
async function noMail(to, subject) {
  await sleep(3000);
  assert.equal((await inbox(to, subject)).length, 0, `no "${subject}" email to ${to}`);
}

async function headersOf(id) {
  const res = await fetch(`${MAILPIT}/api/v1/message/${id}/headers`);
  return res.json();
}

const unsubscribeLink = (mail) =>
  /(https?:\/\/[^\s]+\/unsubscribe\?token=[A-Za-z0-9_.%-]+)/.exec(mail.text)?.[1];
const tokenOf = (link) => decodeURIComponent(new URL(link).searchParams.get('token'));

before(async () => {
  await assertStackUp();
  await reseed();
  await removeTestData();
  await clearMail();
  for (const [who, email, password] of [
    ['teacher', TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password],
    ['mod', TEST_MODERATOR.email, TEST_MODERATOR.password],
    ['learner', TEST_LEARNER.email, TEST_LEARNER.passwordTimeline.at(-1)],
  ]) {
    const res = await login(email, password);
    assert.equal(res.status, 200, `log in as ${email}`);
    s[who] = res.session.value;
  }
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeTestData();
  await clearMail();
  await prisma.$disconnect();
});

// ------------------------------------------------------------------------------------------------ API

tc('API-NPF-01', async () => {
  // Each person is offered the topics that fit their roles, with the defaults, and the list of what is always sent.
  const topics = async (who) =>
    (await call(who, 'GET', '/account/notifications')).body.topics.map((t) => [t.key, t.channels]);
  assert.deepEqual(await topics('learner'), [
    ['qa-replies', { email: true, inApp: true, push: true }],
    ['assignment-results', { email: true, inApp: true, push: true }],
    ['course-announcements', { email: true, inApp: true, push: true }],
    ['live-classes', { email: true, inApp: true, push: true }],
    ['review-replies', { email: true, inApp: true, push: true }],
    ['study-groups', { email: true, inApp: true, push: true }],
    ['learning-reminders', { email: true, push: true }],
    ['learning-goals', { email: true, inApp: true, push: true }],
    ['achievements', { inApp: true }],
    ['marketing', { email: false }],
  ]);
  assert.deepEqual(await topics('teacher'), [
    ['course-updates', { email: true, inApp: true }],
    ['course-reviews', { email: true, inApp: true }],
    ['qa-replies', { email: true, inApp: true, push: true }],
    ['qa-questions', { email: true, inApp: true }],
    ['assignment-submissions', { email: true, inApp: true }],
    ['assignment-results', { email: true, inApp: true, push: true }],
    ['course-announcements', { email: true, inApp: true, push: true }],
    ['live-classes', { email: true, inApp: true, push: true }],
    ['review-replies', { email: true, inApp: true, push: true }],
    ['study-groups', { email: true, inApp: true, push: true }],
    ['learning-reminders', { email: true, push: true }],
    ['learning-goals', { email: true, inApp: true, push: true }],
    ['achievements', { inApp: true }],
    ['marketing', { email: false }],
  ]);
  assert.deepEqual(await topics('mod'), [
    ['review-queue', { email: true, inApp: true }],
    ['qa-replies', { email: true, inApp: true, push: true }],
    ['assignment-results', { email: true, inApp: true, push: true }],
    ['course-announcements', { email: true, inApp: true, push: true }],
    ['live-classes', { email: true, inApp: true, push: true }],
    ['review-replies', { email: true, inApp: true, push: true }],
    ['study-groups', { email: true, inApp: true, push: true }],
    ['learning-reminders', { email: true, push: true }],
    ['learning-goals', { email: true, inApp: true, push: true }],
    ['achievements', { inApp: true }],
    ['marketing', { email: false }],
  ]);
  const learner = await call('learner', 'GET', '/account/notifications');
  assert.ok(
    learner.body.always.some((a) => /receipts/i.test(a)) &&
      learner.body.always.some((a) => /password/i.test(a)),
    'what is always sent is listed',
  );

  // Changing one channel keeps the others; offers and news by email is the sign-up opt-in.
  const off = await call('teacher', 'PATCH', '/account/notifications', {
    topics: { 'course-updates': { email: false } },
  });
  assert.equal(off.status, 200, JSON.stringify(off.body));
  assert.deepEqual(off.body.topics.find((t) => t.key === 'course-updates').channels, {
    email: false,
    inApp: true,
  });
  const news = await call('learner', 'PATCH', '/account/notifications', {
    topics: { marketing: { email: true } },
  });
  assert.deepEqual(news.body.topics.find((t) => t.key === 'marketing').channels, { email: true });
  const learnerRow = await prisma.user.findUniqueOrThrow({
    where: { email: TEST_LEARNER.email },
    select: { marketingOptIn: true, notificationPrefs: true },
  });
  assert.deepEqual(
    [learnerRow.marketingOptIn, learnerRow.notificationPrefs],
    [true, {}],
    'kept as the opt-in, not twice',
  );
  const teacherRow = await prisma.user.findUniqueOrThrow({
    where: { email: TEST_INSTRUCTOR.email },
    select: { notificationPrefs: true },
  });
  assert.deepEqual(
    teacherRow.notificationPrefs,
    { 'course-updates': { email: false } },
    'only changes from the defaults are stored',
  );

  // Refused: topics not offered to the person, unknown topics, the wrong shape, and anyone not logged in.
  const notOffered = await call('learner', 'PATCH', '/account/notifications', {
    topics: { 'course-updates': { email: false } },
  });
  assert.deepEqual([notOffered.status, notOffered.body.code], [400, 'BAD_TOPIC']);
  assert.equal(
    (
      await call('mod', 'PATCH', '/account/notifications', {
        topics: { 'made-up': { email: false } },
      })
    ).body.code,
    'BAD_TOPIC',
  );
  for (const bad of [{}, { topics: [] }, { topics: 'all' }]) {
    assert.deepEqual(
      (await call('mod', 'PATCH', '/account/notifications', bad)).body.code,
      'BAD_PREFS',
      JSON.stringify(bad),
    );
  }
  assert.equal((await call(null, 'GET', '/account/notifications')).status, 401);
  assert.equal(
    (
      await call(null, 'PATCH', '/account/notifications', {
        topics: { marketing: { email: true } },
      })
    ).status,
    401,
  );
  await resetChoices();
});

tc('API-NPF-02', async () => {
  // Defaults: sending a course back notifies its instructor both ways, and a submitted course emails the reviewers.
  const first = await submitAndReject('TB NPF Defaults');
  assert.equal(
    (await inApp(TEST_INSTRUCTOR.email, first.title)).filter((n) => n.type === 'course.rejected')
      .length,
    1,
  );
  const [sentBack] = await waitForMail(TEST_INSTRUCTOR.email, {
    subject: `“${first.title}” needs changes`,
  });
  assert.match(sentBack.text, /Please add an example to the first page\./);
  assert.match(
    sentBack.text,
    new RegExp(`${WEB.replace(/[.:/]/g, '\\$&')}/instructor/courses/${first.id}`),
    'links to the course in the builder',
  );
  assert.match(sentBack.text, /You get this email because you teach on Qademy\./);
  const [waiting] = await waitForMail(TEST_MODERATOR.email, {
    subject: `“${first.title}” is waiting for review`,
  });
  assert.match(waiting.text, /You get this email because you review courses on Qademy\./);

  // Every optional email can be stopped in one click: a link, and the headers mail apps use (RFC 8058).
  const headers = await headersOf(sentBack.id);
  assert.match(
    headers['List-Unsubscribe']?.[0] ?? '',
    /^<https?:\/\/[^>]+\/unsubscribe\/one-click\?token=[^>]+>$/,
  );
  assert.deepEqual(headers['List-Unsubscribe-Post'], ['List-Unsubscribe=One-Click']);
  assert.ok(unsubscribeLink(sentBack), 'an unsubscribe link in the email');
  assert.match(sentBack.html, /Unsubscribe from “Your courses” emails/);

  // Email off, on Qademy on: the notification is there, the email isn't.
  await call('teacher', 'PATCH', '/account/notifications', {
    topics: { 'course-updates': { email: false } },
  });
  const second = await submitAndReject('TB NPF Email Off');
  assert.equal((await inApp(TEST_INSTRUCTOR.email, second.title)).length, 1, 'still on Qademy');
  await noMail(TEST_INSTRUCTOR.email, second.title);

  // The other way round, and the reviewers' choice too.
  await call('teacher', 'PATCH', '/account/notifications', {
    topics: { 'course-updates': { email: true, inApp: false } },
  });
  await call('mod', 'PATCH', '/account/notifications', {
    topics: { 'review-queue': { email: false, inApp: false } },
  });
  const third = await submitAndReject('TB NPF In-app Off');
  await waitForMail(TEST_INSTRUCTOR.email, { subject: `“${third.title}” needs changes` });
  assert.equal((await inApp(TEST_INSTRUCTOR.email, third.title)).length, 0, 'nothing on Qademy');
  assert.equal(
    (await inApp(TEST_MODERATOR.email, third.title)).length,
    0,
    'the moderator chose neither',
  );
  await noMail(TEST_MODERATOR.email, third.title);
  await resetChoices();
});

tc('API-NPF-03', async () => {
  const { title } = await submitAndReject('TB NPF Unsubscribe');
  const [mail] = await waitForMail(TEST_INSTRUCTOR.email, { subject: `“${title}” needs changes` });
  const link = unsubscribeLink(mail);
  const token = tokenOf(link);

  // Opening the link (as a mail scanner does) changes nothing; it says what the link is for, with the address hidden.
  const looked = await call(
    null,
    'GET',
    `/notifications/unsubscribe?token=${encodeURIComponent(token)}`,
  );
  assert.deepEqual(looked.body, {
    topic: 'course-updates',
    label: 'Your courses',
    email: 'i•••@qademy.test',
    subscribed: true,
  });

  // A mail app's one-click unsubscribe: a POST to the header's address, on the site, with no log-in and no cookie.
  const header = (await headersOf(mail.id))['List-Unsubscribe'][0].slice(1, -1);
  assert.ok(header.startsWith(`${WEB}/unsubscribe/one-click?`), header);
  const oneClick = await fetch(header, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'List-Unsubscribe=One-Click',
  });
  assert.equal(oneClick.status, 200);
  const row = await prisma.user.findUniqueOrThrow({
    where: { email: TEST_INSTRUCTOR.email },
    select: { notificationPrefs: true },
  });
  assert.deepEqual(
    row.notificationPrefs,
    { 'course-updates': { email: false } },
    'only this topic, only email',
  );
  const after = await submitAndReject('TB NPF After Unsubscribe');
  await noMail(TEST_INSTRUCTOR.email, after.title);
  assert.equal((await inApp(TEST_INSTRUCTOR.email, after.title)).length, 1, 'still on Qademy');

  // The unsubscribe page's undo turns it back on.
  const again = await call(null, 'POST', '/notifications/unsubscribe', { token, subscribed: true });
  assert.deepEqual([again.status, again.body.subscribed], [200, true]);

  // A link for offers and news turns off the sign-up opt-in.
  await prisma.user.update({
    where: { email: TEST_LEARNER.email },
    data: { marketingOptIn: true },
  });
  const { signToken } = await import('../../apps/api/dist/modules/auth/signed-token.js');
  const learner = await prisma.user.findUniqueOrThrow({
    where: { email: TEST_LEARNER.email },
    select: { id: true },
  });
  const news = signToken('unsubscribe', { u: learner.id, t: 'marketing' }, 3600);
  const stopped = await call(null, 'POST', '/notifications/unsubscribe', {
    token: news,
    subscribed: false,
  });
  assert.deepEqual([stopped.body.label, stopped.body.subscribed], ['Offers and news', false]);
  assert.equal(
    (await prisma.user.findUniqueOrThrow({ where: { email: TEST_LEARNER.email } })).marketingOptIn,
    false,
  );

  // Refused: a changed token, one made for something else, an expired one, one for an unknown topic, and none.
  const [body, mac] = token.split('.');
  const forged = Buffer.from(
    JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url').toString()), u: learner.id }),
  ).toString('base64url');
  for (const bad of [
    `${forged}.${mac}`,
    signToken('oauth-state', { u: learner.id, t: 'marketing' }, 3600),
    signToken('unsubscribe', { u: learner.id, t: 'marketing' }, -1),
    signToken('unsubscribe', { u: learner.id, t: 'made-up' }, 3600),
    '',
  ]) {
    const r = await call(null, 'POST', '/notifications/unsubscribe', {
      token: bad,
      subscribed: false,
    });
    assert.deepEqual([r.status, r.body.code], [404, 'BAD_UNSUBSCRIBE_LINK'], bad.slice(0, 40));
  }
  assert.equal(
    (await fetch(`${WEB}/unsubscribe/one-click?token=nope`, { method: 'POST' })).status,
    404,
  );
  await resetChoices();
});

// ------------------------------------------------------------------------------------------------ browser

tc('UI-44', async () => {
  const j = await journey('UI-44', { session: s.teacher });
  try {
    const { page } = j;
    await j.go('/account#notifications');
    const section = page.locator('#notifications');
    await section.getByRole('heading', { name: 'Notifications' }).scrollIntoViewIfNeeded();
    const email = section.getByRole('checkbox', { name: 'Your courses: Email', exact: true });
    assert.equal(await email.isChecked(), true);
    assert.equal(
      await section.getByRole('checkbox', { name: 'Offers and news: Email' }).isChecked(),
      false,
    );
    await j.step(
      'Account › Notifications: the instructor sees "Your courses" on both channels, offers and news off, and what is always sent',
    );

    await email.uncheck();
    await section.getByText('“Your courses” no longer comes by email.').waitFor();
    const row = await prisma.user.findUniqueOrThrow({
      where: { email: TEST_INSTRUCTOR.email },
      select: { notificationPrefs: true },
    });
    assert.deepEqual(row.notificationPrefs, { 'course-updates': { email: false } });
    await j.step('Untick "Your courses" by email: it saves at once and says so');

    await page.reload();
    assert.equal(
      await page
        .locator('#notifications')
        .getByRole('checkbox', { name: 'Your courses: Email', exact: true })
        .isChecked(),
      false,
      'kept after reloading',
    );
    await email.check();
    await section.getByText('“Your courses” now comes by email.').waitFor();
    await j.step('Tick it again: email is back on');

    // The unsubscribe link from an email, opened in a browser that is not logged in.
    const { title } = await submitAndReject('TB NPF Browser');
    const [mail] = await waitForMail(TEST_INSTRUCTOR.email, {
      subject: `“${title}” needs changes`,
    });
    await j.context.clearCookies();
    await page.goto(unsubscribeLink(mail));
    await page.getByRole('heading', { name: 'You’re unsubscribed' }).waitFor();
    await page.getByText('i•••@qademy.test').waitFor();
    assert.equal(
      (await prisma.user.findUniqueOrThrow({ where: { email: TEST_INSTRUCTOR.email } }))
        .notificationPrefs['course-updates']?.email,
      false,
    );
    await j.step(
      'Open the email\'s unsubscribe link without logging in: one click, and "Your courses" emails stop',
    );

    await page.getByRole('button', { name: 'Undo: keep getting these emails' }).click();
    await page.getByRole('heading', { name: 'You’re subscribed again' }).waitFor();
    assert.equal(
      (await prisma.user.findUniqueOrThrow({ where: { email: TEST_INSTRUCTOR.email } }))
        .notificationPrefs['course-updates']?.email,
      true,
    );
    await j.step('Undo: the emails are back on');

    await page.goto(`${WEB}/unsubscribe?token=broken`);
    await page.getByRole('heading', { name: 'We couldn’t unsubscribe you' }).waitFor();
    await j.step('A broken link says so and points to Account › Notifications');
  } catch (err) {
    await j
      .step(
        `FAILED here: ${String(err.message ?? err)
          .split('\n')[0]
          .slice(0, 80)}`,
      )
      .catch(() => {});
    throw err;
  } finally {
    await j.close();
    await resetChoices();
  }
});
