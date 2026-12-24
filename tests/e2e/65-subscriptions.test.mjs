/**
 * Subscriptions, cancelling, pay by learning, and instructors opting in (FR-PAY-008, FR-PAY-009, FR-INS-012)
 * (API-SUB-01 to API-SUB-06, UI-127, UI-128).
 *
 * Courses (tb-sub-…), two instructors and throwaway learners. Payments go through the local test checkout (those cases
 * skip when Razorpay keys are set). The months that are split are in 2018, before anything real; the subscription
 * settings are put back afterwards.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { TEST_FINANCE, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, inbox, login, prisma, waitForMail } from './helpers.mjs';

const started = new Date();
const RULES = { open: true, monthlyMinor: 59000, annualMinor: 590000, poolPct: 50 };
const LEARNERS = ['lee', 'mia', 'guest', 'viewer', 'rem', 'can', 'end'];
const DAY = 86_400_000;
const slug = (n) => `tb-sub-${n}`;
const title = (n) => `TB Sub ${n}`;
const s = {};
const people = {};
const emails = {};
const course = {};
let settingsBefore;
let sandbox = false;

const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const refused = async (status, code, ...args) => {
  const res = await call(...args);
  assert.deepEqual([res.status, res.body.code], [status, code], `${args[1]} ${args[2]}: ${JSON.stringify(res.body)}`);
};
const needsSandbox = (t) => {
  if (!sandbox) t.skip('Razorpay keys are set, so the test checkout is off');
  return !sandbox;
};
const pay = (who, orderId, outcome = 'paid') => ok(who, 'POST', '/payments/sandbox/complete', { orderId, outcome, method: 'upi', upiApp: 'phonepe' });
const checkout = (who, plan = 'MONTHLY') => ok(who, 'POST', '/subscription/checkout', { plan, priceMinor: plan === 'ANNUAL' ? RULES.annualMinor : RULES.monthlyMinor });
const subscribe = async (who, plan) => pay(who, (await checkout(who, plan)).orderId);
const offer = (who) => ok(who, 'GET', '/subscription');
const stateOf = (who, n) => ok(who, 'GET', `/learning/courses/${slug(n)}/state`);
const open = (who, n) => call(who, 'POST', `/learning/player/${slug(n)}/progress`, { pageId: 'p1' });
const optIn = (who, n, inSubscription, inSales = false) => ok(who, 'PUT', `/instructor/programs/${slug(n)}`, { inSubscription, inSales });
const setUntil = (who, accessUntil, more = {}) => prisma.subscription.update({ where: { userId: people[who] }, data: { accessUntil, ...more } });
const months = { month: { startsWith: '2018-' } };

const removeAll = async () => {
  const where = { course: { slug: { startsWith: 'tb-sub-' } } };
  await prisma.subscriptionMonth.deleteMany({ where: months }); // their earnings go with them
  await prisma.payout.deleteMany({ where: { instructor: { email: { startsWith: 'tb-sub-' } } } });
  await prisma.order.deleteMany({ where: { OR: [{ items: { some: where } }, { user: { email: { startsWith: 'tb-sub-' } } }] } });
  await prisma.enrollment.deleteMany({ where });
  await prisma.course.deleteMany({ where: { slug: { startsWith: 'tb-sub-' } } });
  await prisma.sale.deleteMany({ where: { name: { startsWith: 'TB sub sale' } } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  settingsBefore = await prisma.subscriptionSettings.findUnique({ where: { id: 'subscriptions' } });
  sandbox = (await api('GET', '/payments/config')).body.gateway === 'SANDBOX';
  for (const [key, who] of [['finance', TEST_FINANCE], ['mod', TEST_MODERATOR]]) s[key] = (await login(who.email, who.password)).session.value;
  for (const key of ['ann', 'bob', ...LEARNERS]) {
    const a = await createAccount(`sub-${key}`);
    s[key] = a.session;
    people[key] = a.user.id;
    emails[key] = a.email;
  }
  for (const key of ['ann', 'bob'])
    await prisma.user.update({ where: { id: people[key] }, data: { name: `TB Sub ${key}`, roles: ['LEARNER', 'INSTRUCTOR'], instructorProfile: { create: { termsAcceptedAt: new Date(), termsVersion: 'test' } } } });
  for (const [n, who, priceMinor] of [['a', 'ann', 118000], ['b', 'bob', 118000], ['out', 'bob', 59000], ['free', 'ann', 0]]) {
    const c = await prisma.course.create({
      data: {
        slug: slug(n), title: title(n), priceMinor, status: 'PUBLISHED', publishedAt: new Date(), instructorId: people[who],
        sections: { create: [{ title: 'Basics', position: 0, lectures: { create: [1, 2].map((i) => ({ title: `Page ${i}`, type: 'ARTICLE', position: i, sourceKey: `${slug(n)}/p${i}` })) } }] },
      },
      select: { id: true },
    });
    course[n] = c.id;
  }
});

after(async () => {
  saveEvidence();
  await closeBrowser();
  await prisma.subscriptionSettings.deleteMany();
  if (settingsBefore) await prisma.subscriptionSettings.create({ data: settingsBefore });
  await prisma.auditLog.deleteMany({ where: { createdAt: { gte: started }, OR: [{ targetType: 'SubscriptionSettings', actor: { email: TEST_FINANCE.email } }, { action: 'course.programs', targetId: { in: Object.values(course) } }, { action: 'course.assign', targetId: { in: Object.values(course) } }] } });
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-SUB-01', async () => {
  // Finance only.
  for (const who of ['lee', 'ann', 'mod']) for (const [m, p] of [['GET', ''], ['PUT', '']]) assert.equal((await call(who, m, `/admin/subscriptions${p}`, m === 'PUT' ? RULES : undefined)).status, 403, who);
  assert.equal((await call(null, 'GET', '/admin/subscriptions')).status, 401);
  const bad = await call('finance', 'PUT', '/admin/subscriptions', { ...RULES, annualMinor: RULES.monthlyMinor * 13, poolPct: 120 });
  assert.deepEqual([bad.status, bad.body.code, bad.body.problems.length], [400, 'SUBSCRIPTION_RULES_INVALID', 2]);
  const board = await ok('finance', 'PUT', '/admin/subscriptions', RULES);
  assert.deepEqual([board.rules, board.placeholder], [RULES, false]);
  const log = await prisma.auditLog.findFirst({ where: { action: 'subscription-settings.update', createdAt: { gte: started } } });
  assert.equal(log.after.monthlyMinor, 59000);

  // Instructors choose for their own published, paid courses only; nothing is in before they do.
  await refused(403, 'NOT_INSTRUCTOR', 'lee', 'GET', '/instructor/programs');
  const mine = await ok('ann', 'GET', '/instructor/programs');
  assert.deepEqual(mine.courses.map((c) => [c.slug, c.inSubscription, c.inSales]), [[slug('a'), false, false]], 'the free course isn’t listed');
  assert.equal(mine.poolPct, 50);
  for (const n of ['b', 'free', 'nothing']) await refused(404, 'PROGRAM_COURSE_NOT_FOUND', 'ann', 'PUT', `/instructor/programs/${slug(n)}`, { inSubscription: true, inSales: true });
  assert.equal((await call('ann', 'PUT', `/instructor/programs/${slug('a')}`, { inSubscription: true })).status, 400, 'both choices have to be given');
  await optIn('ann', 'a', true);
  assert.equal((await optIn('bob', 'b', true)).courses.find((c) => c.slug === slug('b')).inSubscription, true);
  const listed = (await offer(null)).courses.map((c) => c.slug).filter((x) => x.startsWith('tb-sub-'));
  assert.deepEqual(listed, [slug('a'), slug('b')]);
  // Finance chooses for Qademy's own courses, not for an instructor's.
  await refused(404, 'PROGRAM_COURSE_NOT_FOUND', 'finance', 'PUT', `/admin/subscriptions/courses/${slug('out')}`, { inSubscription: true, inSales: true });
  assert.ok(!board.house.some((c) => c.slug.startsWith('tb-sub-')));

  // A course handed to another instructor starts without the first one's choices.
  await optIn('bob', 'out', true, true);
  await ok('mod', 'PUT', `/admin/courses/${slug('out')}/instructor`, { instructorId: people.ann });
  const moved = await prisma.course.findUnique({ where: { id: course.out }, select: { instructorId: true, inSubscription: true, inSales: true } });
  assert.deepEqual(moved, { instructorId: people.ann, inSubscription: false, inSales: false });
  await prisma.course.update({ where: { id: course.out }, data: { instructorId: people.bob } });
});

tc('API-SUB-02', async (t) => {
  if (needsSandbox(t)) return;
  assert.equal((await call(null, 'POST', '/subscription/checkout', { plan: 'MONTHLY', priceMinor: 59000 })).status, 401);
  assert.equal((await call('lee', 'POST', '/subscription/checkout', { plan: 'WEEKLY', priceMinor: 59000 })).status, 400);
  await refused(409, 'PRICE_CHANGED', 'lee', 'POST', '/subscription/checkout', { plan: 'MONTHLY', priceMinor: 100 });
  await refused(402, 'PAYMENT_REQUIRED', 'lee', 'POST', '/learning/enrollments', { slug: slug('a') });
  assert.deepEqual((await stateOf('lee', 'a')).subscription, { included: true, active: false, using: false, ended: false });

  // A failed payment gives nothing; the same checkout can be paid after it.
  const first = await checkout('lee');
  assert.deepEqual([first.subscription, first.amountMinor, first.courses], ['Monthly subscription', 59000, []]);
  assert.equal((await checkout('lee')).orderId, first.orderId, 'an open checkout is used again');
  assert.equal((await pay('lee', first.orderId, 'failed')).status, 'FAILED');
  assert.equal((await offer('lee')).mine, null);
  const paid = await pay('lee', first.orderId);
  assert.equal(paid.status, 'PAID');
  await pay('lee', first.orderId); // told twice: counted once
  const { mine } = await offer('lee');
  assert.deepEqual([mine.plan, mine.active, mine.cancelled, mine.canPay, mine.accessUntil], ['MONTHLY', true, false, true, paid.subscribedUntil]);
  const days = (Date.parse(mine.accessUntil) - Date.now()) / DAY;
  assert.ok(days > 27.9 && days <= 31, `${days} days`);
  const period = await prisma.subscriptionPeriod.findUnique({ where: { orderId: first.orderId }, include: { order: true } });
  assert.equal(period.netMinor, 59000 - period.order.taxMinor);
  assert.deepEqual([period.poolPct, period.poolMinor], [50, Math.round(period.netMinor / 2)]);

  // The receipt, the purchases page's data and Admin › Transactions.
  const [mail] = await waitForMail(emails.lee, { subject: 'Your Qademy receipt for Monthly subscription' });
  assert.match(mail.text, /Your subscription is paid for until .+ It doesn’t renew by itself/);
  assert.equal(mail.attachments.length, 1);
  const [order] = await ok('lee', 'GET', '/payments/orders');
  assert.deepEqual([order.items, order.subscription], [[], { title: 'Monthly subscription', startsAt: mine.startedAt, endsAt: mine.accessUntil }]);
  const tx = (await ok('finance', 'GET', `/admin/transactions?q=${encodeURIComponent(emails.lee)}`)).items[0];
  assert.deepEqual([tx.subscription, tx.instructorsMinor, tx.platformMinor], ['Monthly subscription', period.poolMinor, period.netMinor - period.poolMinor]);

  // Every course in the subscription, and only those.
  assert.equal((await ok('lee', 'POST', '/learning/enrollments', { slug: slug('a') })).subscription.using, true);
  assert.ok((await open('lee', 'a')).status < 300);
  await refused(402, 'PAYMENT_REQUIRED', 'lee', 'POST', '/learning/enrollments', { slug: slug('out') });
  await refused(403, 'NOT_ENROLLED', 'lee', 'POST', `/learning/player/${slug('b')}/progress`, { pageId: 'p1' });
  const activity = await prisma.learnerActivity.findMany({ where: { userId: people.lee } });
  assert.deepEqual(activity.map((a) => [a.courseId, a.viaSubscription]), [[course.a, true]]);
  assert.equal((await ok('ann', 'GET', '/instructor/programs')).courses[0].daysThisMonth, 1);

  // The next period starts when this one ends; no more than one is paid ahead.
  const next = await subscribe('lee', 'ANNUAL');
  const start = await prisma.subscriptionPeriod.findUnique({ where: { orderId: next.orderId } });
  assert.equal(start.startsAt.toISOString(), mine.accessUntil);
  await refused(409, 'SUBSCRIPTION_PAID_AHEAD', 'lee', 'POST', '/subscription/checkout', { plan: 'MONTHLY', priceMinor: 59000 });

  // Taken off sale: nobody new, but a paid one runs on.
  await ok('finance', 'PUT', '/admin/subscriptions', { ...RULES, open: false });
  assert.equal((await offer('guest')).open, false);
  await refused(409, 'SUBSCRIPTIONS_CLOSED', 'guest', 'POST', '/subscription/checkout', { plan: 'MONTHLY', priceMinor: 59000 });
  assert.equal((await stateOf('lee', 'a')).enrolled, true);
  await ok('finance', 'PUT', '/admin/subscriptions', RULES);
});

tc('API-SUB-03', async (t) => {
  if (needsSandbox(t)) return;
  await refused(404, 'NO_SUBSCRIPTION', 'mia', 'POST', '/subscription/cancel');
  await subscribe('mia');
  await ok('mia', 'POST', '/learning/enrollments', { slug: slug('a') });
  await ok('mia', 'POST', '/learning/enrollments', { slug: slug('b') });
  assert.ok((await open('mia', 'a')).status < 300);
  const note = () => call('mia', 'GET', `/learning/courses/${slug('a')}/notes`);
  assert.equal((await note()).status, 200);

  const cancelled = (await ok('mia', 'POST', '/subscription/cancel')).mine;
  assert.deepEqual([cancelled.active, cancelled.cancelled], [true, true]);
  assert.ok((await open('mia', 'a')).status < 300, 'open until the paid period ends');
  assert.equal((await ok('mia', 'POST', '/subscription/resume')).mine.cancelled, false);
  await ok('mia', 'POST', '/subscription/cancel');

  // The paid period ends: closed everywhere, with the progress kept.
  await setUntil('mia', new Date(Date.now() - 1000));
  const closed = await stateOf('mia', 'a');
  assert.deepEqual([closed.enrolled, closed.subscription.active, closed.subscription.ended], [false, false, true]);
  await refused(403, 'NOT_ENROLLED', 'mia', 'POST', `/learning/player/${slug('a')}/progress`, { pageId: 'p2' });
  assert.equal((await note()).status, 403);
  assert.equal((await call('mia', 'GET', `/learning/courses/${slug('a')}/announcements`)).status, 403);
  const cards = await ok('mia', 'GET', '/learning/my-courses');
  assert.deepEqual(cards.map((c) => [c.slug, c.access]).sort(), [[slug('a'), 'ended'], [slug('b'), 'ended']]);
  assert.equal(cards.find((c) => c.slug === slug('a')).progressPct, 50);
  await refused(404, 'NO_SUBSCRIPTION', 'mia', 'POST', '/subscription/cancel');

  // Buying one makes it theirs, with the progress; subscribing again opens the rest, no longer cancelled.
  const buy = await ok('mia', 'POST', '/payments/checkout', { slug: slug('a') });
  await pay('mia', buy.orderId);
  const own = await stateOf('mia', 'a');
  assert.deepEqual([own.enrolled, own.subscription.using, own.progressPct], [true, false, 50]);
  await refused(409, 'ALREADY_ENROLLED', 'mia', 'POST', '/payments/checkout', { slug: slug('a') });
  assert.equal((await stateOf('mia', 'b')).enrolled, false);
  await subscribe('mia');
  assert.equal((await stateOf('mia', 'b')).enrolled, true);
  const { mine } = await offer('mia');
  assert.deepEqual([mine.active, mine.cancelled], [true, false]);
  assert.ok(Date.parse(mine.startedAt) > started.getTime());

  // An instructor takes the course out: those who started keep it, nobody new can start it.
  await optIn('bob', 'b', false);
  assert.equal((await stateOf('mia', 'b')).enrolled, true);
  await subscribe('guest');
  await refused(402, 'PAYMENT_REQUIRED', 'guest', 'POST', '/learning/enrollments', { slug: slug('b') });
  await optIn('bob', 'b', true);

  const data = await ok('mia', 'GET', '/account/export');
  assert.equal(data.subscription.plan, 'MONTHLY');
  assert.equal(data.purchases.filter((p) => p.subscription).length, 2);
});

tc('API-SUB-04', async () => {
  const at = (d) => new Date(`${d}T00:00:00+05:30`);
  const paidPeriod = (who, from, to, netMinor) =>
    prisma.order.create({
      data: {
        userId: people[who], gateway: 'SANDBOX', status: 'PAID', subtotalMinor: netMinor, totalMinor: netMinor, currency: 'INR', paidAt: at(from), createdAt: at(from),
        subscriptionPeriod: { create: { plan: 'MONTHLY', startsAt: at(from), endsAt: at(to), netMinor, poolPct: 50, poolMinor: netMinor / 2 } },
      },
    });
  const learned = (who, n, ...days) => prisma.learnerActivity.createMany({ data: days.map((d) => ({ userId: people[who], courseId: course[n], day: new Date(`${d}T00:00:00Z`), viaSubscription: true })) });
  // March: 3 days in Ann's course and 1 in Bob's. Ann's own learning, days without the subscription and other months don't count.
  await paidPeriod('lee', '2018-03-01', '2018-04-01', 100000);
  await learned('lee', 'a', '2018-03-01', '2018-03-31');
  await learned('mia', 'a', '2018-03-31');
  await learned('mia', 'b', '2018-03-10');
  await learned('ann', 'a', '2018-03-11', '2018-03-12');
  await prisma.learnerActivity.create({ data: { userId: people.guest, courseId: course.a, day: new Date('2018-03-15T00:00:00Z') } });
  // April and May (61 days) are paid together; nobody learned in April, so its part goes to May.
  await paidPeriod('mia', '2018-04-01', '2018-06-01', 122000);
  await learned('mia', 'b', '2018-05-20');

  const board = await ok('finance', 'GET', '/admin/subscriptions');
  const row = (m) => {
    const { settledAt, ...r } = board.months.find((x) => x.month === m);
    assert.ok(settledAt);
    return r;
  };
  assert.deepEqual(row('2018-03'), { month: '2018-03', incomeMinor: 100000, poolMinor: 50000, carriedInMinor: 0, carriedOutMinor: 0, learningDays: 4, instructorsMinor: 50000, houseMinor: 0 });
  assert.deepEqual(row('2018-04'), { month: '2018-04', incomeMinor: 60000, poolMinor: 30000, carriedInMinor: 0, carriedOutMinor: 30000, learningDays: 0, instructorsMinor: 0, houseMinor: 0 });
  assert.deepEqual(row('2018-05'), { month: '2018-05', incomeMinor: 62000, poolMinor: 31000, carriedInMinor: 30000, carriedOutMinor: 0, learningDays: 1, instructorsMinor: 61000, houseMinor: 0 });

  // Once: neither another look nor later learning changes a month that was split.
  await learned('lee', 'b', '2018-03-20');
  await Promise.all([1, 2, 3].map(() => ok('finance', 'GET', '/admin/subscriptions')));
  assert.equal(await prisma.subscriptionEarning.count({ where: months }), 3);

  const ann = await ok('ann', 'GET', '/instructor/earnings');
  assert.deepEqual([ann.totalMinor >= 37500, ann.subscriptions.totalMinor], [true, 37500]);
  assert.deepEqual(ann.subscriptions.items.map((r) => [r.month, r.course, r.learningDays, r.amountMinor]), [['2018-03', title('a'), 3, 37500]]);
  assert.deepEqual(ann.months.at(-1), { month: '2018-03', sales: 0, earnedMinor: 37500, paidMinor: 0, balanceMinor: 37500 });
  assert.ok(!JSON.stringify(ann).includes(emails.lee), 'never who learned');
  const csv = await ok('bob', 'GET', '/instructor/earnings/statements/2018-05/csv');
  assert.match(csv, /31 May 2018"?,"?Subscriptions"?,"?TB Sub b: 1 learning day of subscribers"?,.*610\.00,,735\.00/);
  assert.equal((await call('bob', 'GET', '/instructor/earnings/statements/2018-05/pdf')).status, 200);
  const dash = await ok('ann', 'GET', '/instructor/dashboard?period=custom&from=2018-03-01&to=2018-03-31');
  assert.equal(dash.totals.earnedMinor, 37500);
  const owed = (await ok('finance', 'GET', '/admin/payouts')).instructors;
  assert.equal(owed.find((i) => i.id === people.bob).pendingMinor, 73500);
});

tc('API-SUB-05', async () => {
  const now = Date.now();
  const make = (who, plan, inDays, more = {}) => prisma.subscription.create({ data: { userId: people[who], plan, startedAt: new Date(now - 20 * DAY), accessUntil: new Date(now + inDays * DAY), ...more } });
  await make('rem', 'MONTHLY', 2);
  await make('can', 'MONTHLY', 2, { cancelledAt: new Date() });
  await make('end', 'ANNUAL', -1);
  assert.equal((await call('ann', 'POST', '/admin/subscriptions/reminders')).status, 403);
  await Promise.all([1, 2].map(() => ok('finance', 'POST', '/admin/subscriptions/reminders')));
  const notices = async (who) => (await prisma.notification.findMany({ where: { userId: people[who], type: { startsWith: 'subscription.' } } })).map((n) => n.type);
  assert.deepEqual(await notices('rem'), ['subscription.ending'], 'once, also when two runs meet');
  assert.deepEqual(await notices('can'), [], 'cancelled: not reminded');
  assert.deepEqual(await notices('end'), ['subscription.ended']);
  const [mail] = await waitForMail(emails.rem, { subject: 'Your Qademy subscription ends on' });
  assert.match(mail.text, /doesn’t renew by itself/);
  assert.match(mail.text, /\/subscribe/);

  // The next period has its own reminder.
  await setUntil('rem', new Date(now + 2.5 * DAY));
  await ok('finance', 'POST', '/admin/subscriptions/reminders');
  await waitForMail(emails.rem, { subject: 'Your Qademy subscription ends on', count: 2 });
  assert.equal((await inbox(emails.can, 'subscription ends')).length, 0);
});

tc('API-SUB-06', async () => {
  const today = new Date();
  const category = await prisma.category.create({ data: { name: 'TB Sub Topic', slug: `tb-sub-topic-${Date.now()}`, position: 999 } });
  try {
    await prisma.course.updateMany({ where: { id: { in: [course.a, course.b] } }, data: { categoryId: category.id } });
    await prisma.sale.create({ data: { name: 'TB sub sale', percentOff: 25, startsAt: new Date(today.getTime() - DAY), endsAt: new Date(today.getTime() + DAY), categoryIds: [category.id] } });
    await optIn('ann', 'a', true, true);
    const sale = async (n) => (await api('GET', `/catalog/courses/${slug(n)}`)).body.sale?.priceMinor ?? null;
    assert.deepEqual([await sale('a'), await sale('b')], [88500, null], 'only the course that opted in');
    assert.equal((await stateOf('viewer', 'b')).salePriceMinor, null);
    if (sandbox) assert.equal((await ok('viewer', 'POST', '/payments/checkout', { slug: slug('b') })).amountMinor, 118000);
    if (sandbox) assert.equal((await ok('viewer', 'POST', '/payments/checkout', { slug: slug('a') })).amountMinor, 88500);
    await optIn('ann', 'a', true, false);
    assert.equal(await sale('a'), null, 'and out again');
  } finally {
    await prisma.sale.deleteMany({ where: { name: 'TB sub sale' } });
    await prisma.course.updateMany({ where: { categoryId: category.id }, data: { categoryId: null } });
    await prisma.category.delete({ where: { id: category.id } });
  }
});

const checked = async (p) => {
  await settle(p);
  const found = await axeViolations(p);
  assert.deepEqual(found, [], describeViolations(found));
};
const noSideways = async (p) => assert.ok((await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, 'no sideways scroll');

tc('UI-127', async (t) => {
  if (needsSandbox(t)) return;
  const j = await journey('UI-127', { session: s.viewer });
  const { page: p } = j;
  try {
    await j.go(`/courses/${slug('a')}`);
    await p.getByRole('link', { name: 'Included in the subscription' }).click();
    await p.getByRole('heading', { name: 'Qademy subscription', level: 1 }).waitFor();
    await checked(p);
    await j.step('The subscription, its plans and its courses', { fullPage: true });

    await p.getByRole('button', { name: 'Subscribe for a month' }).click();
    await p.getByRole('dialog').getByText('Monthly subscription').waitFor();
    await j.step('The test checkout for a month');
    await p.getByRole('button', { name: /^Pay ₹590 \(test\)$/ }).click();
    await p.getByText(/Thank you\. Your subscription is paid for until/).waitFor();
    await p.getByRole('heading', { name: 'Your subscription' }).waitFor();
    await checked(p);
    await j.step('Subscribed: until when, and that it doesn’t renew by itself');

    await p.getByRole('link', { name: title('a') }).click();
    await p.getByRole('button', { name: 'Start with your subscription' }).click();
    await p.waitForURL(`**/learn/${slug('a')}**`);
    await j.go(`/courses/${slug('a')}`);
    await p.getByText('It is open through your subscription.').waitFor();
    await checked(p);
    await j.step('A course started with the subscription, which can still be bought');

    await p.setViewportSize({ width: 320, height: 720 });
    await j.go('/subscribe');
    await p.getByRole('button', { name: 'Cancel subscription' }).click();
    await checked(p);
    await noSideways(p);
    await p.getByRole('button', { name: 'Yes, cancel' }).click();
    await p.getByText(/^Cancelled\. Your courses stay open until/).waitFor();
    await p.getByRole('button', { name: 'Keep my subscription' }).waitFor();
    await j.step('Cancelled on a small phone: the courses stay open until the end');

    await setUntil('viewer', new Date(Date.now() - 1000));
    await p.setViewportSize({ width: 1366, height: 860 });
    await j.go('/my-learning');
    await p.getByText('Closed because your subscription ended. Your progress is kept.').waitFor();
    await p.getByRole('link', { name: 'Subscribe again' }).waitFor();
    await checked(p);
    await j.step('My learning after the subscription ended');
    await j.go('/purchases');
    await p.getByRole('link', { name: /^Monthly subscription/ }).waitFor();
    await checked(p);
    await j.step('The subscription in Purchases');
  } finally {
    await j.close();
  }
});

tc('UI-128', async () => {
  const j = await journey('UI-128', { session: s.bob });
  const { page: p } = j;
  try {
    await optIn('bob', 'b', false);
    await j.go('/instructor/programs');
    const box = p.getByRole('checkbox', { name: `${title('b')}: in the subscription` });
    assert.equal(await box.isChecked(), false);
    await checked(p);
    await box.click();
    await p.getByText(`${title('b')} is now in the subscription.`).waitFor();
    assert.equal(await box.isChecked(), true);
    await j.step('An instructor puts a course in the subscription');
    await p.reload();
    assert.equal(await box.isChecked(), true);
    await p.setViewportSize({ width: 320, height: 720 });
    await checked(p);
    await noSideways(p);
    await j.step('The choices on a small phone');
    await p.setViewportSize({ width: 1366, height: 860 });
    await j.go('/instructor/earnings');
    await p.getByRole('heading', { name: 'Subscriptions', exact: true }).waitFor();
    await checked(p);
    await j.step('What subscribers’ learning earned', { fullPage: true });
  } finally {
    await j.close();
  }

  const f = await journey('UI-128', { session: s.finance, joins: j });
  try {
    await f.go('/admin/subscriptions');
    await f.page.getByLabel('Monthly price (₹)').fill('649');
    await f.page.getByLabel('Annual price (₹)').fill('9000');
    await f.page.getByRole('button', { name: 'Save settings' }).click();
    await f.page.getByRole('alert').getByText('can’t be more than twelve monthly payments').waitFor();
    await f.page.getByLabel('Annual price (₹)').fill('6490');
    await f.page.getByRole('button', { name: 'Save settings' }).click();
    await f.page.getByText('Saved. Subscriptions are on sale').waitFor();
    // Switched on with no course in it, the page says why learners can't subscribe.
    const inIt = await prisma.course.findMany({ where: { inSubscription: true }, select: { id: true } });
    await prisma.course.updateMany({ data: { inSubscription: false } });
    try {
      await f.page.getByRole('button', { name: 'Save settings' }).click();
      await f.page.getByText('Saved. Subscriptions go on sale once a course is in').waitFor();
      await f.page.getByText('no course is in the subscription').waitFor();
      assert.equal((await offer(null)).open, false);
      await checked(f.page);
    } finally {
      await prisma.course.updateMany({ where: { id: { in: inIt.map((c) => c.id) } }, data: { inSubscription: true } });
    }
    await f.page.getByRole('button', { name: 'Save settings' }).click();
    await f.page.getByText('Saved. Subscriptions are on sale').waitFor();
    assert.equal((await offer(null)).plans[0].priceMinor, 64900);
    await checked(f.page);
    await f.step('Finance changes the prices, and sees each month’s split', { fullPage: true });
    await f.page.setViewportSize({ width: 320, height: 720 });
    await checked(f.page);
    await noSideways(f.page);
    await f.step('Admin › Subscriptions on a small phone');
  } finally {
    await f.close();
    await ok('finance', 'PUT', '/admin/subscriptions', RULES);
  }
});
