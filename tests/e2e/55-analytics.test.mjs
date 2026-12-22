/**
 * Learning analytics for instructors (FR-INS-018) and the admin dashboard (FR-ADM-008) (API-ACT-01, API-ANL-01,
 * API-ANL-02, API-ADB-01, API-ADB-02, UI-114, UI-115).
 *
 * An instructor's free course (tb-anl-*) with two modules and a quiz, throwaway learners who learn in it through the
 * API, and, for the admin dashboard, accounts, enrolments, activity and an order dated in May 2018, so the figures of
 * that month are known. Everything is deleted afterwards.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { TEST_FINANCE, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, login, prisma } from './helpers.mjs';

const SLUG = 'tb-anl-course';
const OLD_A = 'tb-anl-old-a';
const OLD_B = 'tb-anl-old-b';
const MAY = 'period=custom&from=2018-05-01&to=2018-05-31';
const s = {};
const people = {};
const ids = {};

const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const open = (who, page, complete) => ok(who, 'POST', `/learning/player/${SLUG}/progress`, { pageId: page, ...(complete ? { complete: true } : {}) });
const at = (d) => new Date(`${d}T06:30:00Z`);

const removeAll = async () => {
  const courses = await prisma.course.findMany({ where: { slug: { startsWith: 'tb-anl-' } }, select: { id: true } });
  const cid = courses.map((c) => c.id);
  const orders = await prisma.order.findMany({ where: { items: { some: { courseId: { in: cid } } } }, select: { id: true } });
  await prisma.order.deleteMany({ where: { id: { in: orders.map((o) => o.id) } } });
  await prisma.learnerActivity.deleteMany({ where: { courseId: { in: cid } } });
  await prisma.quizAttempt.deleteMany({ where: { quiz: { lecture: { section: { courseId: { in: cid } } } } } });
  await prisma.enrollment.deleteMany({ where: { courseId: { in: cid } } });
  await prisma.course.deleteMany({ where: { id: { in: cid } } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  for (const key of ['teacher', 'a', 'b', 'c', 'd', 'e', 'f', 'old1', 'old2', 'old3']) {
    const acct = await createAccount(`anl-${key}`);
    s[key] = acct.session;
    people[key] = acct.user.id;
  }
  await prisma.user.update({ where: { id: people.teacher }, data: { name: 'TB Analytics Teacher', roles: ['LEARNER', 'INSTRUCTOR'] } });
  const course = await prisma.course.create({
    data: {
      slug: SLUG,
      title: 'TB Analytics Course',
      priceMinor: 0,
      status: 'PUBLISHED',
      publishedAt: new Date(),
      instructorId: people.teacher,
      sections: {
        create: [
          { title: 'Basics', position: 0, lectures: { create: [
            { title: 'Welcome', type: 'ARTICLE', position: 0, sourceKey: `${SLUG}/p1` },
            { title: 'Setting up', type: 'ARTICLE', position: 1, sourceKey: `${SLUG}/p2` },
            { title: 'Check yourself', type: 'QUIZ', position: 2, sourceKey: `${SLUG}/q1`, quiz: { create: { passPct: 70 } } },
          ] } },
          { title: 'Going further', position: 1, lectures: { create: [{ title: 'Next steps', type: 'ARTICLE', position: 0, sourceKey: `${SLUG}/p3` }] } },
        ],
      },
    },
    select: { id: true, sections: { select: { lectures: { select: { id: true, quiz: { select: { id: true } } } } } } },
  });
  ids.course = course.id;
  ids.quiz = course.sections.flatMap((x) => x.lectures).find((l) => l.quiz).quiz.id;

  // Five learners enrol now and get this far: a every page and completes; b to the quiz; c and e the first page; d nothing.
  for (const k of ['a', 'b', 'c', 'd', 'e']) await ok(k, 'POST', '/learning/enrollments', { slug: SLUG });
  for (const p of ['p1', 'p2', 'p3']) await open('a', p);
  await open('b', 'p1');
  await open('b', 'p2');
  await open('c', 'p1');
  await open('e', 'p1');
  // Quizzes are marked on the server from the package, which this course has none of: their tries are made here.
  const attempt = (k, scorePct, right, ms) =>
    prisma.quizAttempt.create({ data: { quizId: ids.quiz, userId: people[k], scorePct, answers: { source: 'server', right, correct: right.filter(Boolean).length, total: right.length }, createdAt: new Date(Date.now() - ms) } });
  await attempt('a', 50, [true, false], 3000);
  await attempt('a', 100, [true, true], 2000);
  await attempt('b', 0, [false, false], 1000);
  const quizLecture = await prisma.lecture.findFirst({ where: { sourceKey: `${SLUG}/q1` }, select: { id: true } });
  for (const k of ['a', 'b']) await prisma.lectureProgress.upsert({ where: { userId_lectureId: { userId: people[k], lectureId: quizLecture.id } }, update: {}, create: { userId: people[k], lectureId: quizLecture.id } });
  await prisma.lectureProgress.updateMany({ where: { userId: people.a, lectureId: quizLecture.id }, data: { completedAt: new Date() } });
  await prisma.enrollment.updateMany({ where: { userId: people.a, courseId: ids.course }, data: { progressPct: 100, completedAt: new Date() } });
  // f enrolled two months ago and finished: outside the last 30 days.
  await prisma.enrollment.create({ data: { userId: people.f, courseId: ids.course, progressPct: 100, completedAt: new Date(Date.now() - 50 * 86_400_000), createdAt: new Date(Date.now() - 60 * 86_400_000) } });

  // May 2018, for the admin dashboard: three accounts, three enrolments, two active learners and one paid order.
  for (const [k, d] of [['old1', '2018-05-02'], ['old2', '2018-05-02'], ['old3', '2018-05-10']]) await prisma.user.update({ where: { id: people[k] }, data: { createdAt: at(d) } });
  for (const [slug, title] of [[OLD_A, 'TB Analytics Old A'], [OLD_B, 'TB Analytics Old B']]) {
    ids[slug] = (await prisma.course.create({ data: { slug, title, priceMinor: 118000, status: 'PUBLISHED', publishedAt: at('2018-04-01'), instructorId: people.teacher }, select: { id: true } })).id;
  }
  await prisma.enrollment.createMany({
    data: [
      { userId: people.old1, courseId: ids[OLD_A], createdAt: at('2018-05-02') },
      { userId: people.old2, courseId: ids[OLD_A], createdAt: at('2018-05-02') },
      { userId: people.old3, courseId: ids[OLD_B], createdAt: at('2018-05-10') },
    ],
  });
  // Two reviews of 3 and 4 stars, and one a moderator has hidden.
  await prisma.review.createMany({
    data: [
      { userId: people.old1, courseId: ids[OLD_A], rating: 3, createdAt: at('2018-05-03') },
      { userId: people.old2, courseId: ids[OLD_A], rating: 4, createdAt: at('2018-05-10') },
      { userId: people.old3, courseId: ids[OLD_B], rating: 1, createdAt: at('2018-05-10'), hiddenAt: new Date(), hiddenReason: 'Made by the tests' },
    ],
  });
  await prisma.learnerActivity.createMany({
    data: [
      { userId: people.old1, courseId: ids[OLD_A], day: new Date('2018-05-02') },
      { userId: people.old2, courseId: ids[OLD_A], day: new Date('2018-05-02') },
      { userId: people.old1, courseId: ids[OLD_A], day: new Date('2018-05-03') },
    ],
  });
  await prisma.order.create({
    data: {
      userId: people.old3, status: 'PAID', gateway: 'SANDBOX', subtotalMinor: 118000, taxMinor: 18000, totalMinor: 118000, currency: 'INR', paidAt: at('2018-05-10'), createdAt: at('2018-05-10'),
      items: { create: { courseId: ids[OLD_B], priceMinor: 118000, taxMinor: 18000, instructorShareMinor: 70000, platformShareMinor: 30000, sharePct: 70, instructorId: people.teacher } },
    },
  });
  await prisma.order.create({ data: { userId: people.old3, status: 'PENDING', gateway: 'SANDBOX', subtotalMinor: 118000, totalMinor: 118000, currency: 'INR', createdAt: at('2018-05-11'), items: { create: { courseId: ids[OLD_A], priceMinor: 118000, instructorShareMinor: 0, platformShareMinor: 118000 } } } });
  for (const [key, who] of [['finance', TEST_FINANCE], ['mod', TEST_MODERATOR]]) s[key] = (await login(who.email, who.password)).session.value;
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-ACT-01', async () => {
  // Opening pages recorded one day of learning for each learner who did, however many pages; d did nothing.
  const rows = await prisma.learnerActivity.findMany({ where: { courseId: ids.course }, select: { userId: true, day: true } });
  const who = Object.fromEntries(Object.entries(people).map(([k, v]) => [v, k]));
  assert.deepEqual(rows.map((r) => who[r.userId]).sort(), ['a', 'b', 'c', 'e']);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  assert.ok(rows.every((r) => r.day.toISOString().slice(0, 10) === today), 'the day is today in India');
  // Again today changes nothing; it is in the learner's data download, and goes when the account is deleted.
  await open('a', 'p1');
  assert.equal(await prisma.learnerActivity.count({ where: { courseId: ids.course, userId: people.a } }), 1);
  const mine = (await ok('a', 'GET', '/account/export')).learningDays;
  assert.deepEqual(mine, [{ course: SLUG, day: today }]);
});

tc('API-ANL-01', async () => {
  assert.equal((await call(null, 'GET', '/instructor/analytics')).status, 401);
  assert.equal((await call('a', 'GET', '/instructor/analytics')).status, 403);
  assert.equal((await call('teacher', 'GET', '/instructor/analytics?period=custom&from=2026-02-02&to=2026-01-01')).body.code, 'ANALYTICS_BAD_PERIOD');

  const all = await ok('teacher', 'GET', '/instructor/analytics?period=30d');
  const row = all.courses.find((c) => c.slug === SLUG);
  // Five enrolled in the last 30 days (not f), one completed; four learned in it.
  assert.deepEqual([row.learners, row.completed, row.completionPct, row.activeLearners, row.pages, row.quizzes], [5, 1, 20, 4, 4, 1]);
  assert.deepEqual([all.totals.learners, all.totals.completed], [5, 1]);
  const ever = (await ok('teacher', 'GET', '/instructor/analytics?period=all')).courses.find((c) => c.slug === SLUG);
  assert.deepEqual([ever.learners, ever.completed, ever.completionPct], [6, 2, 33]);
  // Others' courses aren't theirs to see.
  assert.equal((await call('teacher', 'GET', '/instructor/analytics/the-complete-python-course')).body.code, 'ANALYTICS_UNKNOWN_COURSE');
});

tc('API-ANL-02', async () => {
  const one = await ok('teacher', 'GET', `/instructor/analytics/${SLUG}?period=30d`);
  assert.deepEqual([one.learners, one.completed, one.completionPct, one.activeLearners], [5, 1, 20, 4]);
  // Reached: 4, 2, 2 and 1 of 5. Drops of 20, 40, 0 and 20 points; the biggest marked, the quiz page not.
  assert.deepEqual(
    one.pages.map((p) => [p.number, p.title, p.kind, p.reached, p.reachedPct, p.dropPct, p.biggestDrop]),
    [
      ['1.1', 'Welcome', 'page', 4, 80, 20, true],
      ['1.2', 'Setting up', 'page', 2, 40, 40, true],
      ['1.3', 'Check yourself', 'quiz', 2, 40, 0, false],
      ['2.1', 'Next steps', 'page', 1, 20, 20, true],
    ],
  );
  assert.deepEqual(one.pages.map((p) => p.module), ['Basics', 'Basics', 'Basics', 'Going further']);
  // The quiz: a tried twice (50, then 100), b once (0); a passed. Question 2 nobody got right first time.
  const [z] = one.quizzes;
  assert.deepEqual([z.number, z.passPct, z.learners, z.attempts, z.passed, z.passRatePct, z.avgFirstScorePct, z.avgBestScorePct], ['1.3', 70, 2, 3, 1, 50, 25, 50]);
  assert.deepEqual(z.hardest.map((h) => [h.number, h.text, h.rightPct, h.answered]), [[2, 'Question 2', 0, 2], [1, 'Question 1', 50, 2]]);
  // All time takes in f, who finished.
  const ever = await ok('teacher', 'GET', `/instructor/analytics/${SLUG}?period=all`);
  assert.deepEqual([ever.learners, ever.completed], [6, 2]);
});

tc('API-ADB-01', async () => {
  assert.equal((await call(null, 'GET', '/admin/dashboard')).status, 401);
  assert.equal((await call('a', 'GET', '/admin/dashboard')).body.code, 'NOT_STAFF');
  assert.equal((await call('teacher', 'GET', '/admin/dashboard')).body.code, 'NOT_STAFF');
  const d = await ok('finance', 'GET', `/admin/dashboard?${MAY}`);
  assert.deepEqual([d.from, d.to, d.unit, d.money, d.series.length], ['2018-05-01', '2018-05-31', 'day', true, 31]);
  assert.deepEqual(d.totals, { newUsers: 3, activeLearners: 2, enrolments: 3, reviews: 2, ratingSum: 7, orders: 1, revenueMinor: 118000, taxMinor: 18000, platformMinor: 30000, refundedMinor: 0 });
  const day = (k) => d.series.find((b) => b.key === k);
  assert.deepEqual([day('2018-05-02').newUsers, day('2018-05-02').enrolments, day('2018-05-02').activeLearners, day('2018-05-03').activeLearners, day('2018-05-10').revenueMinor], [2, 2, 2, 1, 118000]);
  assert.deepEqual([day('2018-05-03').reviews, day('2018-05-10').reviews, day('2018-05-10').ratingSum], [1, 1, 4], 'the hidden one is not counted');
  assert.deepEqual(
    d.topCourses.map((c) => [c.slug, c.enrolments, c.sales, c.revenueMinor, c.instructor]),
    [[OLD_A, 2, 0, 0, 'TB Analytics Teacher'], [OLD_B, 1, 1, 118000, 'TB Analytics Teacher']],
  );
  // Days before the first day recorded (here 2 May, this test's own) are estimated, and it says from when.
  assert.equal(d.estimatedBefore, '2018-05-02');
  assert.equal((await ok('finance', 'GET', '/admin/dashboard?period=custom&from=2018-05-02&to=2018-05-31')).estimatedBefore, null);
});

tc('API-ADB-02', async () => {
  // A content moderator sees the counts without the money.
  const d = await ok('mod', 'GET', `/admin/dashboard?${MAY}`);
  assert.equal(d.money, false);
  assert.deepEqual([d.totals.newUsers, d.totals.activeLearners, d.totals.enrolments, d.totals.reviews, d.totals.revenueMinor, d.totals.orders], [3, 2, 3, 2, null, null]);
  assert.ok(d.series.every((b) => b.revenueMinor === null && b.platformMinor === null));
  assert.deepEqual(d.topCourses.map((c) => [c.slug, c.sales, c.revenueMinor]), [[OLD_A, null, null], [OLD_B, null, null]]);
  // A year is shown month by month; a bad period is refused.
  const year = await ok('mod', 'GET', '/admin/dashboard?period=custom&from=2018-01-01&to=2018-12-31');
  assert.deepEqual([year.unit, year.series.length, year.series.find((b) => b.key === '2018-05').enrolments], ['month', 12, 3]);
  assert.equal((await call('mod', 'GET', '/admin/dashboard?period=custom&from=2018-05-31&to=2018-05-01')).body.code, 'ANALYTICS_BAD_PERIOD');
});

/** Two journeys of one case, the second joining the first, so both sets of screenshots are kept. */
async function runBoth(id, first, second) {
  const j = await journey(id, first[0]);
  try {
    await first[1](j);
    const k = await journey(id, { ...second[0], joins: j });
    try {
      await second[1](k);
    } finally {
      await k.close();
    }
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
}

async function run(id, options, fn) {
  const j = await journey(id, options);
  try {
    await fn(j);
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
}

tc('UI-114', async () => {
  await run('UI-114', { session: s.teacher }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/instructor/analytics');
    const courses = main.getByRole('region', { name: 'Your courses' });
    await courses.getByRole('link', { name: 'TB Analytics Course' }).waitFor();
    await settle(p);
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('Analytics: each course’s learners and completion rate for the last 30 days');

    await courses.getByRole('link', { name: 'TB Analytics Course' }).click();
    await p.waitForURL(/course=tb-anl-course/);
    const stops = main.getByRole('region', { name: 'Where learners stop' });
    await stops.getByRole('row', { name: /Setting up/ }).getByText('Biggest drop').waitFor();
    await main.getByText('The biggest drops are at page 1.1, page 1.2, page 2.1.').waitFor();
    await main.getByRole('heading', { name: /Check yourself/, level: 3 }).waitFor();
    await main.getByText('Question 2: 0% right first time', { exact: false }).waitFor();
    await settle(p);
    const onCourse = await axeViolations(p);
    assert.deepEqual(onCourse, [], describeViolations(onCourse));
    await j.step('One course: how far learners got page by page, and the quiz’s results and hardest questions');
  });
});

tc('UI-115', async () => {
  await runBoth(
    'UI-115',
    [{ session: s.finance }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/admin');
    await main.getByRole('link', { name: /^Dashboard/ }).click();
    await p.waitForURL(/\/admin\/dashboard/);
    await main.getByLabel('Period').selectOption('custom');
    await main.getByLabel('From', { exact: true }).fill('2018-05-01');
    await main.getByLabel('To', { exact: true }).fill('2018-05-31');
    await main.getByRole('button', { name: 'Show' }).click();
    await p.waitForURL(/from=2018-05-01/);
    await main.getByText('What learners paid for 1 order', { exact: false }).waitFor();
    await main.getByRole('region', { name: 'Top courses' }).getByRole('link', { name: 'TB Analytics Old A' }).waitFor();
    await main.getByRole('figure', { name: 'Revenue per day' }).waitFor();
    await main.getByRole('figure', { name: 'New reviews per day' }).waitFor();
    await main.getByText('3.5 ★ on average.', { exact: false }).waitFor();
    await settle(p);
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('A finance admin: May 2018’s new users, active learners, enrolments, revenue and top courses');
    }],
    [{ session: s.mod }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go(`/admin/dashboard?${MAY}`);
    await main.getByText('Revenue is shown to finance admins and super admins.').waitFor();
    assert.equal(await main.getByRole('figure', { name: 'Revenue per day' }).count(), 0);
    await settle(p);
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('A content moderator sees the same counts without the money');
    }],
  );
});
