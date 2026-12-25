/**
 * Streaks, badges, points and the weekly leaderboard (FR-COM-005) (API-ACH-01 to API-ACH-04, UI-140).
 *
 * A free course (tb-ach-*) with 26 pages and a quiz, and throwaway learners; their learning is set in the database,
 * except where the tests are about learning itself. Everything is deleted afterwards. Other people may be on the
 * leaderboard of this database too, so the tests look for their own learners on it.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { weekStartOf } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, prisma } from './helpers.mjs';

const SLUG = 'tb-ach-course';
const s = {};
const people = {};
let course;
let lectures;
let askerPassword;

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const daysAgo = (n) => new Date(Date.parse(`${today}T00:00:00Z`) - n * 86_400_000);
/** Noon in India on a day: the day the points go to. */
const noon = (n) => new Date(daysAgo(n).getTime() + 6.5 * 3_600_000);

const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const mine = (who) => ok(who, 'GET', '/learning/achievements');
const earned = (view) => view.badges.filter((b) => b.earnedAt).map((b) => b.key);
const points = (view) => Object.fromEntries(view.sources.map((x) => [x.key, [x.count, x.points]]));
const notices = (who) => prisma.notification.findMany({ where: { userId: people[who], type: 'badge.earned' }, orderBy: { createdAt: 'asc' } });
const learnedOn = (who, ...days) => prisma.learnerActivity.createMany({ data: days.map((n) => ({ userId: people[who], courseId: course.id, day: daysAgo(n) })) });
const completed = (who, list, at) => prisma.lectureProgress.createMany({ data: list.map((l) => ({ userId: people[who], lectureId: l.id, completedAt: at })) });

const removeAll = async () => {
  const cid = (await prisma.course.findMany({ where: { slug: { startsWith: 'tb-ach-' } }, select: { id: true } })).map((c) => c.id);
  const inCourse = { section: { courseId: { in: cid } } };
  await prisma.answer.deleteMany({ where: { question: { lecture: inCourse } } });
  await prisma.question.deleteMany({ where: { lecture: inCourse } });
  await prisma.learnerActivity.deleteMany({ where: { courseId: { in: cid } } });
  await prisma.lectureProgress.deleteMany({ where: { lecture: inCourse } });
  await prisma.enrollment.deleteMany({ where: { courseId: { in: cid } } });
  await prisma.course.deleteMany({ where: { id: { in: cid } } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  for (const key of ['teacher', 'past', 'fresh', 'helper', 'asker', 'top', 'low', 'out', 'gone', 'ui']) {
    const a = await createAccount(`ach-${key}`);
    s[key] = a.session;
    people[key] = a.user.id;
    if (key === 'asker') askerPassword = a.password;
  }
  await prisma.user.update({ where: { id: people.teacher }, data: { roles: ['LEARNER', 'INSTRUCTOR'] } });
  course = await prisma.course.create({
    data: {
      slug: SLUG, title: 'TB Achievements Course', priceMinor: 0, status: 'PUBLISHED', publishedAt: new Date(), instructorId: people.teacher,
      sections: { create: [{ title: 'Basics', position: 0, lectures: { create: [
        ...Array.from({ length: 26 }, (_, i) => ({ title: `Page ${i + 1}`, type: 'ARTICLE', position: i, sourceKey: `${SLUG}/p${i + 1}` })),
        { title: 'Quiz', type: 'QUIZ', position: 26, sourceKey: `${SLUG}/quiz`, quiz: { create: { passPct: 60 } } },
      ] } }] },
    },
    select: { id: true },
  });
  lectures = await prisma.lecture.findMany({ where: { section: { courseId: course.id } }, orderBy: { position: 'asc' }, select: { id: true, quiz: { select: { id: true } } } });
  await prisma.enrollment.createMany({ data: ['past', 'fresh', 'helper', 'asker', 'top', 'low', 'out', 'gone', 'ui'].map((k) => ({ userId: people[k], courseId: course.id })) });
});

after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-ACH-01', async () => {
  // Learning from before there were badges: all of it counts the first time someone looks.
  await learnedOn('past', 40, 41, 42, 1, 0);
  await completed('past', lectures.slice(0, 24), noon(40)); // 24 pages in a day: points for 20
  await completed('past', lectures.slice(24, 26), noon(41));
  await completed('past', [lectures[26]], noon(41));
  await prisma.quizAttempt.create({ data: { quizId: lectures[26].quiz.id, userId: people.past, scorePct: 100, answers: {} } });
  await prisma.enrollment.updateMany({ where: { userId: people.past }, data: { completedAt: noon(40), progressPct: 100 } });

  const view = await mine('past');
  assert.deepEqual(points(view), { days: [5, 50], pages: [22, 110], tests: [1, 15], courses: [1, 100], answers: [0, 0] });
  assert.equal(view.points, 275);
  assert.deepEqual(view.streak, { current: 2, longest: 3, learnedToday: true });
  assert.equal(view.weekPoints, 10 * [0, 1].filter((n) => daysAgo(n).toISOString().slice(0, 10) >= weekStartOf(today)).length, 'only this week’s days');
  assert.deepEqual(earned(view), ['first-page', 'streak-3', 'full-marks', 'course-1']);
  const badge = (key) => view.badges.find((b) => b.key === key).have;
  assert.deepEqual([badge('pages-100'), badge('streak-7'), badge('tests-10'), badge('course-5')], [27, 3, 1, 1], 'every page counts for the badge');

  // One notification for the four, and none when looking again; a badge stays when what earned it is gone.
  const told = await notices('past');
  assert.deepEqual(told.map((n) => [n.title, n.link]), [['You earned 4 badges', '/achievements']]);
  await prisma.quizAttempt.deleteMany({ where: { userId: people.past } });
  const again = await mine('past');
  assert.deepEqual(earned(again), earned(view));
  assert.equal(again.badges.find((b) => b.key === 'full-marks').have, 1);
  assert.equal((await notices('past')).length, 1);
});

tc('API-ACH-02', async () => {
  for (const [method, path, body] of [['GET', '/learning/achievements'], ['GET', '/learning/leaderboard'], ['PUT', '/learning/leaderboard', { joined: true }]]) assert.equal((await call(null, method, path, body)).status, 401, `${method} ${path}`);

  // Two days in a row, and today's learning makes it three: the first page earns two badges, the next page none.
  await learnedOn('fresh', 2, 1);
  await Promise.all([1, 1, 1].map((n) => ok('fresh', 'POST', `/learning/player/${SLUG}/progress`, { pageId: `p${n}` })));
  const titles = async (who) => (await notices(who)).map((n) => n.title).sort();
  // Requests at the same moment may tell of the two badges in one notification or in two: each is told of once.
  const first = await notices('fresh');
  const words = first.map((n) => `${n.title} ${n.body}`).join(' ');
  for (const name of ['First steps', 'Warming up']) assert.equal(words.split(name).length - 1, 1, `${name}, at once and once: ${words}`);
  assert.deepEqual((await prisma.learnerBadge.findMany({ where: { userId: people.fresh }, select: { key: true } })).map((b) => b.key).sort(), ['first-page', 'streak-3']);
  await ok('fresh', 'POST', `/learning/player/${SLUG}/progress`, { pageId: 'p2' });
  assert.equal((await notices('fresh')).length, first.length, 'the next page earns none');
  const view = await mine('fresh');
  assert.deepEqual([view.points, view.streak.current], [3 * 10 + 2 * 5, 3]);
  assert.deepEqual(await prisma.learnerBadge.count({ where: { userId: people.fresh } }), 2);

  // An answer the instructor accepts; the instructor's own earns nothing.
  const q = await prisma.question.create({ data: { lectureId: lectures[0].id, userId: people.asker, title: 'How?', body: 'How does this work?' } });
  const a = await prisma.answer.create({ data: { questionId: q.id, userId: people.helper, body: 'Like this.' } });
  const own = await prisma.answer.create({ data: { questionId: q.id, userId: people.teacher, body: 'Or like this.' } });
  await ok('teacher', 'PUT', `/learning/courses/${SLUG}/answers/${a.id}/accept`);
  assert.deepEqual(await titles('helper'), ['You earned a badge: Helping hand']);
  assert.deepEqual(points(await mine('helper')).answers, [1, 20]);
  await ok('teacher', 'PUT', `/learning/courses/${SLUG}/answers/${own.id}/accept`);
  assert.equal((await mine('teacher')).points, 0);
});

tc('API-ACH-03', async () => {
  const names = { top: 'Tbach Alpha Top', low: 'Tbach Beta', out: 'Tbach Gamma', gone: 'Tbach Delta' };
  for (const [key, name] of Object.entries(names)) await prisma.user.update({ where: { id: people[key] }, data: { name } });
  for (const key of Object.keys(names)) await learnedOn(key, 0);
  await completed('top', lectures.slice(0, 3), new Date());
  await completed('out', lectures.slice(0, 5), new Date());
  await completed('low', lectures.slice(0, 5), noon(8)); // last week or before: not this week's points

  // Off it until they join, and then nothing to see of others.
  assert.deepEqual(await ok('low', 'GET', '/learning/leaderboard'), { joined: false, weekStart: weekStartOf(today), rows: [], you: null });
  for (const body of [{}, { joined: 'yes' }, { joined: 1 }]) assert.equal((await call('low', 'PUT', '/learning/leaderboard', body)).status, 400, JSON.stringify(body));
  for (const key of ['top', 'low', 'gone']) assert.equal((await ok(key, 'PUT', '/learning/leaderboard', { joined: true })).joined, true);
  await prisma.user.update({ where: { id: people.gone }, data: { suspendedAt: new Date() } });

  const board = await ok('low', 'GET', '/learning/leaderboard');
  const seen = [...board.rows, ...(board.you ? [board.you] : [])].filter((r) => r.name.startsWith('Tbach')).map((r) => [r.name, r.points, r.you]);
  assert.deepEqual(seen, [['Tbach T.', 25, false], ['Tbach B.', 10, true]], 'not those who didn’t join, nor a suspended account');
  assert.ok(!JSON.stringify(board).includes(people.top) && !JSON.stringify(board).includes('Alpha'), 'no ids or full names');

  const left = await ok('top', 'PUT', '/learning/leaderboard', { joined: false });
  assert.deepEqual([left.joined, left.rows], [false, []]);
  assert.ok(!JSON.stringify(await ok('low', 'GET', '/learning/leaderboard')).includes('Tbach T.'), 'gone from it at once');
});

tc('API-ACH-04', async () => {
  // A choice in the notification settings: on Qademy only, no email. The badge comes either way.
  const topic = async () => (await ok('asker', 'GET', '/account/notifications')).topics.find((t) => t.key === 'achievements');
  assert.deepEqual([(await topic()).label, (await topic()).channels], ['Badges', { inApp: true }]);
  await ok('asker', 'PATCH', '/account/notifications', { topics: { achievements: { inApp: false } } });
  await ok('asker', 'POST', `/learning/player/${SLUG}/progress`, { pageId: 'p1' });
  assert.deepEqual(earned(await mine('asker')), ['first-page']);
  assert.equal((await notices('asker')).length, 0);

  // In the data download, and gone with the account.
  await ok('asker', 'PUT', '/learning/leaderboard', { joined: true });
  const data = await ok('asker', 'GET', '/account/export');
  assert.deepEqual(data.badges.map((b) => b.badge), ['First steps']);
  assert.ok(data.leaderboardJoinedAt);
  await ok('asker', 'POST', '/account/delete', { password: askerPassword });
  assert.equal(await prisma.learnerBadge.count({ where: { userId: people.asker } }), 0);
  assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: people.asker } })).leaderboardJoinedAt, null);
});

tc('UI-140', async () => {
  await prisma.user.update({ where: { id: people.ui }, data: { name: 'Uma Rao' } });
  await learnedOn('ui', 2, 1, 0);
  await completed('ui', lectures.slice(0, 12), new Date());
  const j = await journey('UI-140', { session: s.ui });
  const { page: p } = j;
  const check = async () => {
    await settle(p);
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
  };
  try {
    await j.go('/my-learning');
    const card = p.getByRole('region', { name: 'Achievements' });
    await card.getByText('3-day streak · 90 points · 2 of 12 badges').waitFor();
    await check();
    await j.step('My learning shows the streak, points and badges');

    await card.getByRole('link', { name: 'See achievements' }).click();
    await p.getByRole('heading', { level: 1, name: 'Achievements' }).waitFor();
    await p.getByText('2 of 12 earned.').waitFor();
    const badges = p.getByRole('region', { name: 'Badges' }).getByRole('listitem');
    assert.equal(await badges.count(), 12);
    assert.match(await badges.filter({ hasText: 'Warming up' }).innerText(), /Earned \d/);
    assert.match(await badges.filter({ hasText: 'Page turner' }).innerText(), /12 of 100/);
    await check();
    await j.step('The Achievements page: streak, points, badges and what earns points');

    const board = p.getByRole('region', { name: 'Weekly leaderboard' });
    await board.getByRole('button', { name: 'Join the leaderboard' }).press('Enter');
    const leave = board.getByRole('button', { name: 'Leave the leaderboard' });
    await leave.waitFor();
    await board.getByRole('row', { name: /Uma R\. \(you\)/ }).waitFor();
    assert.equal(await leave.evaluate((e) => e === document.activeElement), true, 'the keyboard stays on the button');
    await check();
    await leave.scrollIntoViewIfNeeded();
    await j.step('On the weekly leaderboard after joining');

    await p.setViewportSize({ width: 320, height: 720 });
    await check();
    assert.ok((await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, 'no sideways scroll at 320 px');
    await j.step('The page on a small phone');
    await leave.click();
    await board.getByRole('button', { name: 'Join the leaderboard' }).waitFor();
    assert.equal(await board.getByRole('table').count(), 0);

    await p.setViewportSize({ width: 1280, height: 800 });
    await p.goto(new URL('/notifications', p.url()).toString());
    await p.getByText('You earned 2 badges').waitFor();
    await j.step('The notification about the badges');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});
