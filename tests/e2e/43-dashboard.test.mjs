/**
 * The instructor dashboard (FR-INS-017): enrolments, revenue and ratings per course and per period: API-DSH-01 to
 * API-DSH-03 and UI-91.
 *
 * An instructor made here teaches two courses, TB Dash Alpha and TB Dash Beta (tb-dsh-…, unpublished so the catalog
 * doesn't show them), with enrolments, sales and reviews written to the database in March 2025, India time. Another
 * instructor's sale of Alpha, a failed order, a hidden review and the instructor's own enrolment must not count. Everything
 * is removed afterwards.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, MOBILE, saveEvidence } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, prisma } from './helpers.mjs';

const MARCH = 'period=custom&from=2025-03-01&to=2025-03-31';
const s = {};
const people = {};
const course = {};
const slugs = {};

const call = (who, path) => api('GET', path, { session: s[who] });
const ok = async (who, path) => {
  const res = await call(who, path);
  assert.equal(res.status, 200, `${path}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const enrol = (who, c, at) => prisma.enrollment.create({ data: { userId: people[who].id, courseId: course[c], createdAt: new Date(at) } });
const review = (who, c, rating, at, hidden = false) =>
  prisma.review.create({ data: { userId: people[who].id, courseId: course[c], rating, createdAt: new Date(at), hiddenAt: hidden ? new Date(at) : null } });
/** A sale of `c` at `at`: ₹1,180 with ₹180 GST, ₹330 to `earner`. */
const sell = (buyer, c, at, { status = 'PAID', earner = 'inst' } = {}) =>
  prisma.order.create({
    data: {
      userId: people[buyer].id, status, gateway: 'SANDBOX', subtotalMinor: 118000, totalMinor: 118000, taxMinor: 18000, currency: 'INR', createdAt: new Date(at),
      paidAt: status === 'PAID' ? new Date(at) : null, invoiceNumber: status === 'PAID' ? `TB/DSH/${Math.random().toString(36).slice(2, 10)}` : null,
      items: { create: { courseId: course[c], priceMinor: 118000, taxMinor: 18000, sharePct: 33, instructorId: people[earner].id, instructorShareMinor: 33000, platformShareMinor: 67000 } },
    },
  });

const removeAll = async () => {
  const where = { course: { slug: { startsWith: 'tb-dsh-' } } };
  await prisma.order.deleteMany({ where: { items: { some: where } } });
  await prisma.enrollment.deleteMany({ where });
  await prisma.review.deleteMany({ where });
  await prisma.course.deleteMany({ where: { slug: { startsWith: 'tb-dsh-' } } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  for (const key of ['inst', 'other', 'ann', 'bob', 'cat', 'dan']) {
    const a = await createAccount(`dsh-${key}`);
    people[key] = { id: a.user.id };
    s[key] = a.session;
  }
  for (const key of ['inst', 'other']) {
    await prisma.user.update({ where: { id: people[key].id }, data: { name: `TB Dash ${key}`, roles: ['LEARNER', 'INSTRUCTOR'], timeZone: 'Asia/Kolkata' } });
  }
  for (const [key, title] of [['a', 'TB Dash Alpha'], ['b', 'TB Dash Beta']]) {
    course[key] = (await prisma.course.create({ data: { slug: `tb-dsh-${key}-${Math.random().toString(36).slice(2, 8)}`, title, priceMinor: 118000, status: 'UNPUBLISHED', instructorId: people.inst.id } })).id;
  }
  course.o = (await prisma.course.create({ data: { slug: `tb-dsh-o-${Math.random().toString(36).slice(2, 8)}`, title: 'TB Dash Other', priceMinor: 0, status: 'UNPUBLISHED', instructorId: people.other.id } })).id;
  slugs.a = (await prisma.course.findUniqueOrThrow({ where: { id: course.a } })).slug;
  slugs.o = (await prisma.course.findUniqueOrThrow({ where: { id: course.o } })).slug;

  // 5 March, India time: three learners enrol in Alpha and two buy it; the instructor's own enrolment doesn't count.
  for (const who of ['ann', 'bob', 'cat']) await enrol(who, 'a', '2025-03-05T06:00:00Z');
  await enrol('inst', 'a', '2025-03-05T06:00:00Z');
  await sell('ann', 'a', '2025-03-05T06:00:00Z');
  await sell('bob', 'a', '2025-03-05T07:00:00Z');
  await sell('cat', 'a', '2025-03-05T08:00:00Z', { status: 'FAILED' }); // not paid
  await sell('dan', 'a', '2025-03-06T08:00:00Z', { earner: 'other' }); // earned by someone else
  // 6 March: reviews of Alpha, one hidden by a moderator.
  await review('ann', 'a', 5, '2025-03-06T06:00:00Z');
  await review('bob', 'a', 4, '2025-03-06T06:00:00Z');
  await review('cat', 'a', 1, '2025-03-06T06:00:00Z', true);
  // 20 March: Beta.
  await enrol('dan', 'b', '2025-03-20T06:00:00Z');
  await review('dan', 'b', 3, '2025-03-20T06:00:00Z');
  // 19:00 UTC on 31 March is 1 April in India (00:30) but 31 March in New York (15:00).
  await enrol('dan', 'a', '2025-03-31T19:00:00Z');
  // Another instructor's course.
  await enrol('ann', 'o', '2025-03-10T06:00:00Z');
});

after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-DSH-01', async () => {
  assert.equal((await api('GET', '/instructor/dashboard')).status, 401);
  const learner = await call('ann', '/instructor/dashboard');
  assert.equal(learner.status, 403);
  assert.equal(learner.body.code, 'NOT_INSTRUCTOR');
  const other = await call('inst', `/instructor/dashboard?${MARCH}&course=${slugs.o}`);
  assert.equal(other.status, 404, 'another instructor’s course');
  assert.equal(other.body.code, 'DASHBOARD_UNKNOWN_COURSE');
  for (const [q, message] of [
    ['period=custom', 'Choose both dates.'],
    ['period=custom&from=2025-03-31&to=2025-03-01', 'The first date has to be on or before the last.'],
    ['period=custom&from=2999-01-01&to=2999-01-02', 'The first date can’t be in the future.'],
    ['period=custom&from=2000-01-01&to=2025-01-01', 'Choose at most 10 years.'],
    ['period=custom&from=2025-02-30&to=2025-03-01', 'Choose both dates.'],
  ]) {
    const res = await call('inst', `/instructor/dashboard?${q}`);
    assert.equal(res.status, 400, q);
    assert.equal(res.body.code, 'DASHBOARD_BAD_PERIOD');
    assert.equal(res.body.message, message, q);
  }
  const mine = await ok('inst', '/instructor/dashboard');
  assert.equal(mine.period, '30d', 'the last 30 days to start with');
  assert.equal(mine.unit, 'day');
  assert.equal(mine.series.length, 30);
  assert.deepEqual(mine.courses.map((c) => c.title).sort(), ['TB Dash Alpha', 'TB Dash Beta'], 'only their own courses');
  assert.ok(!JSON.stringify(mine).includes(people.ann.id), 'learners are never named');
});

tc('API-DSH-02', async () => {
  const d = await ok('inst', `/instructor/dashboard?${MARCH}`);
  assert.deepEqual([d.from, d.to, d.unit, d.timeZone, d.currency], ['2025-03-01', '2025-03-31', 'day', 'Asia/Kolkata', 'INR']);
  assert.equal(d.series.length, 31);
  assert.deepEqual(d.totals, { enrolments: 4, sales: 2, earnedMinor: 66000, salesMinor: 236000, reviews: 3, ratingSum: 12 });
  const day = (key) => d.series.find((b) => b.key === key);
  assert.deepEqual(day('2025-03-05'), { key: '2025-03-05', enrolments: 3, sales: 2, earnedMinor: 66000, salesMinor: 236000, reviews: 0, ratingSum: 0 });
  assert.deepEqual(day('2025-03-06'), { key: '2025-03-06', enrolments: 0, sales: 0, earnedMinor: 0, salesMinor: 0, reviews: 2, ratingSum: 9 });
  assert.equal(day('2025-03-31').enrolments, 0, '00:30 on 1 April in India is not in March');
  assert.equal(d.series.reduce((n, b) => n + b.enrolments, 0), 4, 'zeros everywhere else');

  const [alpha, beta] = d.courses;
  assert.equal(alpha.title, 'TB Dash Alpha', 'the course that earned most first');
  assert.deepEqual({ enrolments: alpha.enrolments, sales: alpha.sales, earnedMinor: alpha.earnedMinor, reviews: alpha.reviews, ratingSum: alpha.ratingSum }, { enrolments: 3, sales: 2, earnedMinor: 66000, reviews: 2, ratingSum: 9 });
  assert.equal(alpha.totalLearners, 5, 'every enrolment over its life, the instructor’s and April’s too');
  assert.equal(alpha.status, 'UNPUBLISHED');
  assert.deepEqual({ enrolments: beta.enrolments, reviews: beta.reviews, ratingSum: beta.ratingSum, earnedMinor: beta.earnedMinor }, { enrolments: 1, reviews: 1, ratingSum: 3, earnedMinor: 0 });

  const only = await ok('inst', `/instructor/dashboard?${MARCH}&course=${slugs.a}`);
  assert.equal(only.course, slugs.a);
  assert.deepEqual(only.totals, { enrolments: 3, sales: 2, earnedMinor: 66000, salesMinor: 236000, reviews: 2, ratingSum: 9 });
  assert.equal(only.courses.length, 2, 'the course list stays whole');

  const year = await ok('inst', '/instructor/dashboard?period=custom&from=2025-01-01&to=2025-12-31');
  assert.equal(year.unit, 'month', 'a year is shown month by month');
  assert.deepEqual(year.series.map((b) => b.key), ['2025-01', '2025-02', '2025-03', '2025-04', '2025-05', '2025-06', '2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12']);
  assert.equal(year.series[2].enrolments, 4);
  assert.equal(year.series[3].enrolments, 1, 'April has the enrolment of 1 April in India');

  // The other instructor earned from Alpha after it was taken from them: they see that sale, not Alpha's enrolments.
  const theirs = await ok('other', `/instructor/dashboard?${MARCH}`);
  assert.equal(theirs.totals.sales, 1);
  assert.equal(theirs.totals.earnedMinor, 33000);
  assert.equal(theirs.totals.enrolments, 1, 'only their own course’s enrolment');
  assert.deepEqual(theirs.courses.map((c) => c.title).sort(), ['TB Dash Alpha', 'TB Dash Other']);
});

tc('API-DSH-03', async () => {
  await prisma.user.update({ where: { id: people.inst.id }, data: { timeZone: 'America/New_York' } });
  try {
    const d = await ok('inst', `/instructor/dashboard?${MARCH}`);
    assert.equal(d.timeZone, 'America/New_York');
    assert.equal(d.series.find((b) => b.key === '2025-03-31').enrolments, 1, '15:00 on 31 March in New York');
    assert.equal(d.totals.enrolments, 5);
    const all = await ok('inst', '/instructor/dashboard?period=all');
    assert.equal(all.from, '2025-03-05', 'all time starts on the first day with anything');
    assert.equal(all.unit, 'month');
    assert.equal(all.series[0].key, '2025-03');
    const twelve = await ok('inst', '/instructor/dashboard?period=12m');
    assert.equal(twelve.series.length, 12);
    assert.equal(twelve.from.slice(8), '01', 'twelve whole months, this one included');
    assert.equal((await ok('inst', '/instructor/dashboard?period=7d')).series.length, 7);
    assert.equal((await ok('inst', '/instructor/dashboard?period=90d')).series.length, 90);
  } finally {
    await prisma.user.update({ where: { id: people.inst.id }, data: { timeZone: 'Asia/Kolkata' } });
  }
});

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

tc('UI-91', async () => {
  await run('UI-91', { session: s.inst }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/instructor');
    await main.getByRole('link', { name: 'Dashboard', exact: true }).click();
    await main.getByRole('heading', { name: 'Dashboard', level: 1 }).waitFor();
    await main.getByRole('heading', { name: /^Last 30 days:/ }).waitFor();
    await j.step('The instructor opens Dashboard from My courses: the last 30 days to start with');

    await main.getByLabel('Period', { exact: true }).selectOption('custom');
    await main.getByLabel('From', { exact: true }).fill('2025-03-01');
    await main.getByLabel('To', { exact: true }).fill('2025-03-31');
    await main.getByRole('button', { name: 'Show' }).click();
    await main.getByRole('heading', { name: 'Dates you choose: 1 Mar 2025 to 31 Mar 2025' }).waitFor();
    for (const [tile, value] of [['Enrolments', '4'], ['Earnings', '₹660'], ['Ratings', '4.0 ★']]) {
      await main.getByText(tile, { exact: true }).first().locator('..').getByText(value, { exact: true }).waitFor();
    }
    await main.getByText('Your share of 2 sales; learners paid ₹2,360 with GST.').waitFor();
    const found = await axeViolations(p);
    assert.equal(found.length, 0, describeViolations(found));
    await j.step('March 2025: 4 enrolments, ₹660 earned from 2 sales, 4.0 stars from 3 new reviews, with no accessibility problems');

    const chart = main.getByRole('img', { name: 'Enrolments per day' });
    await chart.focus();
    for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowRight');
    await main.getByText(/5 Mar 2025: 3 enrolments/).waitFor();
    await chart.scrollIntoViewIfNeeded();
    await j.step('Each chart shows one measure per day; the arrow keys read 5 March: 3 enrolments');

    await main.getByText('Show the figures day by day as a table').click();
    await main.getByRole('region', { name: 'Day by day' }).getByRole('row').filter({ hasText: '6 Mar 2025' }).getByText('4.5').waitFor();
    const courses = main.getByRole('region', { name: 'Your courses' });
    await courses.getByRole('row').filter({ hasText: 'TB Dash Alpha' }).getByText('₹660').waitFor();
    await courses.getByRole('link', { name: 'TB Dash Alpha' }).click();
    await main.getByRole('heading', { name: /TB Dash Alpha/ }).waitFor();
    await main.getByText('Your share of 2 sales; learners paid ₹2,360 with GST.').waitFor();
    assert.equal(await main.getByLabel('Course', { exact: true }).inputValue(), slugs.a);
    await courses.scrollIntoViewIfNeeded();
    await j.step('The table view, and each course’s figures; choosing Alpha narrows the dashboard to it');

    await p.setViewportSize(MOBILE);
    await p.evaluate(() => window.scrollTo(0, 0));
    const width = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(width <= 1, `nothing runs off a phone screen (${width}px)`);
    await j.step('On a phone the dashboard fits the screen');
    assert.equal(j.evidence.consoleErrors.length, 0, j.evidence.consoleErrors.join('\n'));
  });
});
