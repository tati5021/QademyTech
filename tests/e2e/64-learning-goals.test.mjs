/**
 * Weekly learning goals and their reminders (FR-DSH-004) (API-GOAL-01 to API-GOAL-03, UI-126).
 *
 * A free course (tb-goal-*) and throwaway learners who enrol in it; their learning days are then set in the database.
 * The goals are chosen from the day of the week, so a reminder is due whatever day the tests run. A support admin
 * starts the daily run. Everything is deleted afterwards.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { TEST_SUPPORT } from '@qademy/db/dist/test-fixtures.js';
import { goalProgress, goalReminderText, weekDays, weekStartOf } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, inbox, login, prisma, sleep, waitForMail, WEB } from './helpers.mjs';

const SLUG = 'tb-goal-course';
const TITLE = 'TB Goal Course';
const LEARNERS = ['setter', 'due', 'today', 'paused', 'nudged', 'off', 'done', 'viewer'];
const s = {};
const people = {};
const emails = {};
let course;

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const WEEK = weekDays(weekStartOf(today));
/** The days of this week before today. */
const past = WEEK.filter((d) => d < today);
/** A goal that can just be reached by learning every day from today, whatever day it is. */
const TIGHT = 7 - past.length;
const asDate = (day) => new Date(`${day}T00:00:00Z`);
const daysAgo = (n) => new Date(asDate(today).getTime() - n * 86_400_000);

const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const run = () => ok('support', 'POST', '/admin/learning-reminders/runs');
const setGoal = (who, daysPerWeek) => ok(who, 'PUT', '/learning/goal', { daysPerWeek });
const goalMails = (who) => inbox(emails[who], 'your weekly goal');
const goalNotices = (who) => prisma.notification.findMany({ where: { userId: people[who], type: 'goal.reminder' } });

async function learnedOn(who, days) {
  await prisma.learnerActivity.deleteMany({ where: { userId: people[who] } });
  await prisma.learnerActivity.createMany({ data: days.map((d) => ({ userId: people[who], courseId: course.id, day: typeof d === 'string' ? asDate(d) : d })) });
}

const removeAll = async () => {
  const courses = await prisma.course.findMany({ where: { slug: { startsWith: 'tb-goal-' } }, select: { id: true } });
  const cid = courses.map((c) => c.id);
  await prisma.learnerActivity.deleteMany({ where: { courseId: { in: cid } } });
  await prisma.lectureProgress.deleteMany({ where: { lecture: { section: { courseId: { in: cid } } } } });
  await prisma.enrollment.deleteMany({ where: { courseId: { in: cid } } });
  await prisma.course.deleteMany({ where: { id: { in: cid } } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  for (const key of ['teacher', ...LEARNERS]) {
    const a = await createAccount(`goal-${key}`);
    s[key] = a.session;
    people[key] = a.user.id;
    emails[key] = a.email;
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
        { title: 'Next steps', type: 'ARTICLE', position: 1, sourceKey: `${SLUG}/p2` },
      ] } }] },
    },
    select: { id: true },
  });
  for (const key of LEARNERS) await ok(key, 'POST', '/learning/enrollments', { slug: SLUG });
  const support = await login(TEST_SUPPORT.email, TEST_SUPPORT.password);
  assert.equal(support.status, 200, JSON.stringify(support.body));
  s.support = support.session.value;
});

after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-GOAL-01', async () => {
  for (const [method, body] of [['GET'], ['PUT', { daysPerWeek: 3 }], ['DELETE']]) assert.equal((await call(null, method, '/learning/goal', body)).status, 401, method);
  await learnedOn('setter', []);
  assert.deepEqual(await ok('setter', 'GET', '/learning/goal'), { daysPerWeek: null, today, weekStart: WEEK[0], learnedDays: [] });
  for (const daysPerWeek of [0, 8, 2.5, '3', null]) {
    const bad = await call('setter', 'PUT', '/learning/goal', { daysPerWeek });
    assert.equal(bad.status, 400, String(daysPerWeek));
    assert.match(JSON.stringify(bad.body.message), /Choose a goal of 1 to 7 days a week\./);
  }
  assert.equal((await setGoal('setter', 3)).daysPerWeek, 3);
  assert.equal((await setGoal('setter', 5)).daysPerWeek, 5);

  // Reading a page counts today, once; last week's days aren't listed.
  await learnedOn('setter', [daysAgo(7), ...past]);
  await ok('setter', 'POST', `/learning/player/${SLUG}/progress`, { pageId: 'p1' });
  assert.deepEqual((await ok('setter', 'GET', '/learning/goal')).learnedDays, [...past, today]);

  assert.equal((await ok('setter', 'GET', '/account/export')).learningGoal.daysPerWeek, 5, 'in the data download');
  assert.equal((await ok('due', 'GET', '/learning/goal')).daysPerWeek, null, 'each learner has their own');
  assert.equal((await ok('setter', 'DELETE', '/learning/goal')).daysPerWeek, null);
  assert.equal((await ok('setter', 'DELETE', '/learning/goal')).daysPerWeek, null, 'removing again changes nothing');
});

tc('API-GOAL-02', async () => {
  await learnedOn('due', past);
  await learnedOn('today', [...past, today]);
  await learnedOn('paused', [daysAgo(29)]);
  await learnedOn('nudged', [daysAgo(8)]);
  await learnedOn('off', []);
  await learnedOn('done', []);
  await setGoal('due', 7);
  await setGoal('today', 7);
  for (const who of ['paused', 'nudged', 'off', 'done']) await setGoal(who, TIGHT);
  // paused set the goal and last learned 29 days ago, and gets no "pick up where you left off" email either.
  await prisma.learningGoal.update({ where: { userId: people.paused }, data: { setAt: daysAgo(29) } });
  await ok('paused', 'PATCH', '/account/notifications', { topics: { 'learning-reminders': { email: false } } });
  // nudged is away 8 days, so the same run sends them that email instead.
  await prisma.enrollment.updateMany({ where: { userId: people.nudged }, data: { createdAt: daysAgo(9) } });
  await prisma.enrollment.updateMany({ where: { userId: people.done }, data: { completedAt: new Date(), progressPct: 100 } });
  await ok('off', 'PATCH', '/account/notifications', { topics: { 'learning-goals': { email: false, inApp: false } } });

  const first = await run();
  assert.ok(first.goalReminders >= 1, JSON.stringify(first));
  const text = goalReminderText(7, goalProgress(7, past, today), { title: TITLE, progressPct: 0 });
  const [mail] = await waitForMail(emails.due, { subject: text.title });
  assert.ok(mail.text.includes(text.body), mail.text);
  assert.ok(mail.text.includes(`Start the course: ${WEB}/learn/${SLUG}`), mail.text);
  assert.match(mail.text, /because you set a weekly learning goal on Qademy/);
  assert.deepEqual((await goalNotices('due')).map((n) => [n.title, n.link]), [[text.title, `/learn/${SLUG}`]]);
  await waitForMail(emails.nudged, { subject: `Pick up where you left off in ${TITLE}` });

  // A second run the same week sends nothing more; the learner who turned reminders on gets theirs at once.
  await setGoal('due', 7);
  await ok('off', 'PATCH', '/account/notifications', { topics: { 'learning-goals': { inApp: true } } });
  await run();
  await sleep(3000);
  assert.equal((await goalMails('due')).length, 1, 'once a week');
  assert.equal((await goalNotices('due')).length, 1, 'once a week');
  assert.deepEqual([(await goalMails('off')).length, (await goalNotices('off')).length], [0, 1], 'on Qademy only');
  for (const who of ['today', 'paused', 'nudged', 'done']) assert.deepEqual([(await goalMails(who)).length, (await goalNotices(who)).length], [0, 0], who);

  // Reminded last week: due again this week.
  await prisma.learningGoal.update({ where: { userId: people.due }, data: { remindedWeek: new Date(asDate(WEEK[0]).getTime() - 7 * 86_400_000) } });
  await run();
  await waitForMail(emails.due, { subject: text.title, count: 2 });
});

tc('API-GOAL-03', async () => {
  const topic = async () => (await ok('due', 'GET', '/account/notifications')).topics.find((t) => t.key === 'learning-goals');
  assert.deepEqual([(await topic()).label, (await topic()).channels], ['Weekly goal reminders', { email: true, inApp: true, push: true }]);
  const [mail] = await goalMails('due');
  const full = (await waitForMail(emails.due, { subject: mail.subject ?? 'your weekly goal' }))[0];
  const link = /(https?:\/\/\S+\/unsubscribe\?token=[A-Za-z0-9_.%-]+)/.exec(full.text)?.[1];
  assert.ok(link, 'the email has an unsubscribe link');
  const token = decodeURIComponent(new URL(link).searchParams.get('token'));
  assert.equal((await ok(null, 'POST', '/notifications/unsubscribe', { token, subscribed: false })).subscribed, false);
  assert.deepEqual((await topic()).channels, { email: false, inApp: true, push: true });
});

tc('UI-126', async () => {
  await learnedOn('viewer', [...past, today]);
  const j = await journey('UI-126', { session: s.viewer });
  const { page: p } = j;
  try {
    const card = p.getByRole('region', { name: 'Weekly goal' });
    const check = async () => {
      await settle(p);
      const found = await axeViolations(p);
      assert.deepEqual(found, [], describeViolations(found));
    };
    await j.go('/my-learning');
    await card.getByRole('button', { name: 'Set a weekly goal' }).click();
    const select = card.getByLabel('Days a week');
    await select.waitFor();
    assert.equal(await select.evaluate((e) => e === document.activeElement), true, 'the keyboard goes to the choice');
    assert.equal(await select.inputValue(), '3');
    await check();
    await j.step('Set a weekly goal: choose the days a week');

    await select.selectOption({ label: 'Every day' });
    await card.getByRole('button', { name: 'Save goal' }).click();
    const done = past.length + 1;
    await card.getByText(`${done} of 7 days this week`).waitFor();
    assert.equal(await card.getByRole('listitem').filter({ hasText: ': learned' }).count(), done);
    assert.equal(await card.getByRole('listitem').count(), 7);
    await check();
    await j.step('The goal, how the week is going, and the days learned');

    await card.getByRole('button', { name: 'Change goal' }).click();
    await select.selectOption({ label: '1 day' });
    await card.getByRole('button', { name: 'Save goal' }).click();
    await card.getByText('You’ve reached your goal this week. Well done!').waitFor();
    await p.reload();
    await card.getByText(done > 1 ? `${done} days this week, past your goal of 1` : '1 of 1 day this week').waitFor();
    await check();
    await j.step('Changed to 1 day a week: reached, also after a reload');

    await p.setViewportSize({ width: 320, height: 720 });
    await card.getByRole('button', { name: 'Change goal' }).click();
    await check();
    assert.ok((await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, 'no sideways scroll at 320 px');
    await j.step('Changing the goal on a small phone');
    await card.getByRole('button', { name: 'Remove goal' }).click();
    await card.getByRole('button', { name: 'Set a weekly goal' }).waitFor();
    assert.equal(await prisma.learningGoal.count({ where: { userId: people.viewer } }), 0);
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});
