/**
 * Learning reminders (FR-NOT-004) (API-REM-01 to API-REM-03).
 *
 * A free course (tb-rem-*) and throwaway learners who enrol in it; their learning days are then moved back in the
 * database, so each is away as long as the test needs. A support admin starts the daily run. Everything is deleted
 * afterwards.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { TEST_SUPPORT } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { api, assertStackUp, cleanUp, createAccount, inbox, login, MAILPIT, prisma, sleep, waitForMail, WEB } from './helpers.mjs';

const SLUG = 'tb-rem-course';
const TITLE = 'TB Reminder Course';
const s = {};
const people = {};
const emails = {};

const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const run = () => call('support', 'POST', '/admin/learning-reminders/runs');

/** Today in India time, and a day `n` days before it, as YYYY-MM-DD and as the Date the database keeps. */
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const daysAgo = (n) => new Date(Date.parse(`${today}T00:00:00Z`) - n * 86_400_000);
/** Midday India time on that day, for timestamps. */
const noonAgo = (n) => new Date(daysAgo(n).getTime() + 6.5 * 3600_000);

/** Make a learner's last learning day `n` days ago: their enrolment, page progress and activity days. */
async function awayFor(key, n) {
  const userId = people[key];
  await prisma.enrollment.updateMany({ where: { userId }, data: { createdAt: noonAgo(n + 1) } });
  await prisma.lectureProgress.updateMany({ where: { userId }, data: { updatedAt: noonAgo(n) } });
  await prisma.learnerActivity.deleteMany({ where: { userId } });
  await prisma.learnerActivity.create({ data: { userId, courseId: courseId(), day: daysAgo(n) } });
}
let course;
const courseId = () => course.id;

const reminderMails = (key, subject) => inbox(emails[key], subject);
const REMINDER = `Pick up where you left off in ${TITLE}`;
const COMEBACK = `Your course is waiting: ${TITLE}`;

const removeAll = async () => {
  const courses = await prisma.course.findMany({ where: { slug: { startsWith: 'tb-rem-' } }, select: { id: true } });
  const cid = courses.map((c) => c.id);
  await prisma.learnerActivity.deleteMany({ where: { courseId: { in: cid } } });
  await prisma.lectureProgress.deleteMany({ where: { lecture: { section: { courseId: { in: cid } } } } });
  await prisma.enrollment.deleteMany({ where: { courseId: { in: cid } } });
  await prisma.course.deleteMany({ where: { id: { in: cid } } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  for (const key of ['teacher', 'away3', 'away8', 'away31', 'away200', 'done', 'off']) {
    const acct = await createAccount(`rem-${key}`);
    s[key] = acct.session;
    people[key] = acct.user.id;
    emails[key] = acct.email;
  }
  await prisma.user.update({ where: { id: people.teacher }, data: { roles: ['LEARNER', 'INSTRUCTOR'] } });
  course = await prisma.course.create({
    data: {
      slug: SLUG,
      title: TITLE,
      priceMinor: 0,
      status: 'PUBLISHED',
      publishedAt: new Date(),
      instructorId: people.teacher,
      sections: { create: [{ title: 'Basics', position: 0, lectures: { create: [
        { title: 'Welcome', type: 'ARTICLE', position: 0, sourceKey: `${SLUG}/p1` },
        { title: 'Setting up', type: 'ARTICLE', position: 1, sourceKey: `${SLUG}/p2` },
        { title: 'Next steps', type: 'ARTICLE', position: 2, sourceKey: `${SLUG}/p3` },
      ] } }] },
    },
    select: { id: true },
  });
  for (const key of ['away3', 'away8', 'away31', 'away200', 'done', 'off']) {
    const res = await call(key, 'POST', '/learning/enrollments', { slug: SLUG });
    assert.ok(res.status < 300, `enrol ${key}: ${res.status} ${JSON.stringify(res.body)}`);
  }
  // away8 reads the first of three pages.
  assert.ok((await call('away8', 'POST', `/learning/player/${SLUG}/progress`, { pageId: 'p1', complete: true })).status < 300);
  for (const [key, n] of [['away3', 3], ['away8', 8], ['away31', 31], ['away200', 200], ['done', 8], ['off', 10]]) await awayFor(key, n);
  await prisma.enrollment.updateMany({ where: { userId: people.done }, data: { completedAt: noonAgo(8), progressPct: 100 } });
  const off = await call('off', 'PATCH', '/account/notifications', { topics: { 'learning-reminders': { email: false } } });
  assert.equal(off.status, 200, JSON.stringify(off.body));

  const support = await login(TEST_SUPPORT.email, TEST_SUPPORT.password);
  assert.equal(support.status, 200, JSON.stringify(support.body));
  s.support = support.session.value;
});

after(async () => {
  await removeAll();
  await cleanUp();
});

tc('API-REM-01', async () => {
  assert.equal((await call(null, 'POST', '/admin/learning-reminders/runs')).status, 401);
  assert.equal((await call('away8', 'POST', '/admin/learning-reminders/runs')).status, 403);

  const res = await run();
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.today, today);
  assert.ok(res.body.reminders >= 1 && res.body.comebacks >= 1, JSON.stringify(res.body));

  const [mail] = await waitForMail(emails.away8, { subject: REMINDER });
  assert.match(mail.text, /You're 33% of the way through TB Reminder Course\./);
  assert.match(mail.text, /It's been 8 days since you last learned/);
  assert.ok(mail.text.includes(`Continue learning: ${WEB}/learn/${SLUG}`), mail.text);
  assert.match(mail.text, /you have an unfinished course on Qademy and haven’t learned for a while/);
  assert.match(mail.text, /Stop getting "Learning reminders" emails: http\S+\/unsubscribe\?token=/);
  const headers = await (await fetch(`${MAILPIT}/api/v1/message/${mail.id}/headers`)).json();
  assert.match(headers['List-Unsubscribe'][0], /^<http\S+\/unsubscribe\/one-click\?token=\S+>$/);
  assert.equal(headers['List-Unsubscribe-Post'][0], 'List-Unsubscribe=One-Click');

  const [last] = await waitForMail(emails.away31, { subject: COMEBACK });
  assert.match(last.text, /You haven't started TB Reminder Course yet\./);
  assert.match(last.text, /This is the last reminder we'll send until you learn again\./);
  assert.ok(last.text.includes(`Start the course: ${WEB}/learn/${SLUG}`), last.text);
  assert.equal((await reminderMails('away31', REMINDER)).length, 0, 'only the last email after 30 days');

  await sleep(3000);
  for (const key of ['away3', 'away200', 'done', 'off']) assert.equal((await reminderMails(key, TITLE)).length, 0, `no reminder to ${key}`);

  const kept = await prisma.learningReminder.findMany({ where: { userId: { in: Object.values(people) } }, select: { userId: true, kind: true, lastActiveDay: true, courseId: true } });
  assert.deepEqual(
    kept.map((k) => [k.userId, k.kind, k.lastActiveDay.toISOString().slice(0, 10), k.courseId]).sort(),
    [[people.away8, 'REMINDER', daysAgo(8).toISOString().slice(0, 10), course.id], [people.away31, 'COMEBACK', daysAgo(31).toISOString().slice(0, 10), course.id]].sort(),
  );
  assert.equal(await prisma.notification.count({ where: { userId: { in: Object.values(people) }, type: { startsWith: 'learning.' } } }), 0, 'email only');
  const audit = await prisma.auditLog.findFirst({ where: { action: 'learning-reminders.run', targetId: today }, orderBy: { createdAt: 'desc' } });
  assert.ok(audit, 'the run is audit-logged');
});

tc('API-REM-02', async () => {
  const before = await prisma.learningReminder.count({ where: { userId: { in: Object.values(people) } } });
  const again = await run();
  assert.equal(again.status, 200);
  assert.equal(await prisma.learningReminder.count({ where: { userId: { in: Object.values(people) } } }), before);
  await sleep(3000);
  assert.equal((await reminderMails('away8', REMINDER)).length, 1, 'not sent twice');
  assert.equal((await reminderMails('away31', COMEBACK)).length, 1, 'not sent twice');

  // away8 comes back and reads the second page (the course is still unfinished), then is away 7 days: a new spell.
  assert.ok((await call('away8', 'POST', `/learning/player/${SLUG}/progress`, { pageId: 'p2' })).status < 300);
  await awayFor('away8', 7);
  // off turns reminders on again, and gets one at once: nothing was recorded while they were off.
  assert.equal((await call('off', 'PATCH', '/account/notifications', { topics: { 'learning-reminders': { email: true } } })).status, 200);

  assert.equal((await run()).status, 200);
  await waitForMail(emails.away8, { subject: REMINDER, count: 2 });
  const [offMail] = await waitForMail(emails.off, { subject: REMINDER });
  assert.match(offMail.text, /It's been 10 days/);
  assert.deepEqual(
    (await prisma.learningReminder.findMany({ where: { userId: people.away8 }, orderBy: { lastActiveDay: 'asc' } })).map((r) => r.lastActiveDay.toISOString().slice(0, 10)),
    [daysAgo(8), daysAgo(7)].map((d) => d.toISOString().slice(0, 10)),
  );
});

tc('API-REM-03', async () => {
  const settings = await call('away8', 'GET', '/account/notifications');
  const topic = settings.body.topics.find((t) => t.key === 'learning-reminders');
  assert.deepEqual([topic?.label, topic?.channels], ['Learning reminders', { email: true, push: true }]);

  const [mail] = await waitForMail(emails.away8, { subject: REMINDER });
  const link = /(https?:\/\/\S+\/unsubscribe\?token=[A-Za-z0-9_.%-]+)/.exec(mail.text)?.[1];
  assert.ok(link, 'the email has an unsubscribe link');
  const token = decodeURIComponent(new URL(link).searchParams.get('token'));
  const status = await call(null, 'GET', `/notifications/unsubscribe?token=${encodeURIComponent(token)}`);
  assert.deepEqual([status.body.label, status.body.subscribed], ['Learning reminders', true]);
  const off = await call(null, 'POST', '/notifications/unsubscribe', { token, subscribed: false });
  assert.equal(off.body.subscribed, false);
  const after = await call('away8', 'GET', '/account/notifications');
  assert.deepEqual(after.body.topics.find((t) => t.key === 'learning-reminders').channels, { email: false, push: true });
});
