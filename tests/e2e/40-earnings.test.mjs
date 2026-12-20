/**
 * Instructor earnings (FR-INS-019): the balance, monthly statements, payout history and sales
 * (API-ERN-01 to API-ERN-05, UI-83, UI-84).
 *
 * One sale is made through the local test checkout (skipped when Razorpay keys are set); older sales and the payouts are
 * written to the database, because payouts are not made by the site yet (FR-INS-020). The courses TB Earn … (tb-earn-…)
 * and their instructors are made here and removed afterwards.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before } from 'node:test';
import { pdfText } from '../scripts/pdf-text.mjs';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, MOBILE, saveEvidence } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, prisma, WEB } from './helpers.mjs';

const people = {};
const course = {};
let buyer;
const PATH = '/instructor/earnings';
const overview = async (who, query = '') => {
  const res = await api('GET', PATH + query, { session: people[who].session });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body;
};
/** A statement from the site's own address, as the page links to it. */
const statement = (month, format, session) =>
  fetch(`${WEB}/instructor/statements/${month}/${format}`, { headers: session ? { cookie: `qademy_session=${encodeURIComponent(session)}` } : {} });
const csvOf = async (month, who) => {
  const res = await statement(month, 'csv', people[who].session);
  assert.equal(res.status, 200, month);
  return (await res.text()).replace(/^\uFEFF/, '').trimEnd().split('\r\n');
};

/** A sale as the checkout leaves it, paid at `at`. */
const sell = (who, at, { priceMinor = 118000, taxMinor = 18000, sharePct = 33, kind = 'STANDARD', status = 'PAID' } = {}) => {
  const instructorShareMinor = Math.round(((priceMinor - taxMinor) * sharePct) / 100);
  return prisma.order.create({
    data: {
      userId: buyer.user.id, status, gateway: 'SANDBOX', subtotalMinor: priceMinor, totalMinor: priceMinor, taxMinor, currency: 'INR', paidAt: new Date(at),
      items: { create: { courseId: course[who], priceMinor, taxMinor, sharePct, saleKind: kind, instructorId: people[who].id, instructorShareMinor, platformShareMinor: priceMinor - taxMinor - instructorShareMinor } },
    },
  });
};
const payOut = (who, amountMinor, status, at) =>
  prisma.payout.create({
    data: {
      instructorId: people[who].id, amountMinor, currency: 'INR', status, createdAt: new Date(at), paidAt: status === 'PAID' ? new Date(at) : null,
      periodStart: new Date('2026-09-30T18:30:00Z'), periodEnd: new Date('2026-10-31T18:29:59Z'), destination: 'Bank account ••••6789 (HDFC0001234)',
    },
  });

const removeAll = async () => {
  const where = { course: { slug: { startsWith: 'tb-earn-' } } };
  await prisma.order.deleteMany({ where: { items: { some: where } } });
  await prisma.enrollment.deleteMany({ where });
  await prisma.payout.deleteMany({ where: { instructorId: { in: Object.values(people).map((p) => p.id) } } });
  await prisma.course.deleteMany({ where: { slug: { startsWith: 'tb-earn-' } } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  buyer = await createAccount('earn-buyer');
  for (const key of ['ann', 'bob', 'new', 'gone']) {
    const a = await createAccount(`earn-${key}`);
    people[key] = { ...a, id: a.user.id };
    await prisma.user.update({
      where: { id: a.user.id },
      data: { name: `TB Earn ${key}`, roles: ['LEARNER', 'INSTRUCTOR'], instructorProfile: { create: { termsAcceptedAt: new Date(), termsVersion: 'test' } } },
    });
    course[key] = (await prisma.course.create({ data: { slug: `tb-earn-${key}`, title: `TB Earn course ${key}`, priceMinor: 118000, status: 'PUBLISHED', instructorId: a.user.id } })).id;
  }
  // Ann: the last second of October and the first of November in India, then a coupon sale.
  await sell('ann', '2026-10-31T18:29:59Z');
  await sell('ann', '2026-10-31T18:30:00Z');
  await sell('ann', '2026-11-20T06:00:00Z', { sharePct: 70, kind: 'INSTRUCTOR_COUPON' });
  await sell('ann', '2026-11-21T06:00:00Z', { status: 'REFUNDED' });
  await payOut('ann', 33000, 'PAID', '2026-11-05T06:00:00Z');
  await payOut('ann', 40000, 'FAILED', '2026-11-28T06:00:00Z');
  await payOut('ann', 50000, 'PENDING', '2026-11-29T06:00:00Z');
  await payOut('ann', 10000, 'ON_HOLD', '2026-11-30T06:00:00Z');
  for (let i = 0; i < 23; i++) await sell('bob', new Date(Date.UTC(2026, 10, 1, 6, i)), { priceMinor: 10000 + i, taxMinor: 0, sharePct: 50 });
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeAll();
  // The deleted account's address has changed, so cleanUp doesn't find it.
  await prisma.auditLog.deleteMany({ where: { actorId: people.gone?.id ?? 'none' } });
  await prisma.user.deleteMany({ where: { id: people.gone?.id ?? 'none' } });
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-ERN-01', async () => {
  const e = await overview('ann');
  // Earned 330 + 330 + 700; the refunded sale doesn't count. Only the PAID payout lowers the balance.
  assert.deepEqual(
    [e.currency, e.totalMinor, e.paidMinor, e.pendingMinor, e.processingMinor, e.thisMonthMinor],
    ['INR', 136000, 33000, 103000, 60000, 0],
  );
  assert.equal(e.totalMinor, e.paidMinor + e.pendingMinor);
  assert.deepEqual(e.months, [
    { month: '2026-11', sales: 2, earnedMinor: 103000, paidMinor: 33000, balanceMinor: 103000 },
    { month: '2026-10', sales: 1, earnedMinor: 33000, paidMinor: 0, balanceMinor: 33000 },
  ]);
  assert.deepEqual(e.payouts.map((p) => [p.status, p.amountMinor]), [['ON_HOLD', 10000], ['PENDING', 50000], ['FAILED', 40000], ['PAID', 33000]]);
  assert.equal(e.payouts[3].destination, 'Bank account ••••6789 (HDFC0001234)');
  assert.deepEqual(e.sales.items.map((s) => [s.course, s.kind, s.sharePct, s.priceMinor, s.taxMinor, s.earnedMinor]), [
    ['TB Earn course ann', 'INSTRUCTOR_COUPON', 70, 118000, 18000, 70000],
    ['TB Earn course ann', 'STANDARD', 33, 118000, 18000, 33000],
    ['TB Earn course ann', 'STANDARD', 33, 118000, 18000, 33000],
  ]);
  const text = JSON.stringify(e);
  for (const secret of [buyer.email, buyer.user.name, buyer.user.id]) assert.ok(!text.includes(secret), 'the buyer is never shown');

  const none = await overview('new');
  assert.deepEqual([none.totalMinor, none.pendingMinor, none.months, none.payouts, none.sales.items, none.sales.pages], [0, 0, [], [], [], 1]);
});

tc('API-ERN-02', async () => {
  const oct = await csvOf('2026-10', 'ann');
  assert.equal(oct.length, 4);
  assert.ok(oct[1].endsWith(',0.00'), 'opens at nothing');
  assert.ok(oct[2].startsWith('"31 Oct 2026","Sale"'), 'the last second of October');
  assert.ok(oct[3].includes('"Closing balance"') && oct[3].endsWith(',330.00'));

  const nov = await csvOf('2026-11', 'ann');
  assert.ok(nov[1].endsWith(',330.00'), 'November opens where October closed');
  assert.deepEqual(nov.slice(2, -1).map((l) => l.split(',').slice(0, 2).join()), ['"1 Nov 2026","Sale"', '"5 Nov 2026","Payout"', '"20 Nov 2026","Sale"']);
  assert.ok(nov.at(-1).endsWith(',1030.00'));
  assert.equal((await overview('ann')).months[0].balanceMinor, 103000, 'the page says the same');

  const res = await statement('2026-11', 'pdf', people.ann.session);
  assert.deepEqual([res.status, res.headers.get('content-type')], [200, 'application/pdf']);
  assert.equal(res.headers.get('content-disposition'), 'attachment; filename="qademy-statement-2026-11.pdf"');
  assert.match(res.headers.get('cache-control'), /no-store/);
  const shown = pdfText(Buffer.from(await res.arrayBuffer()));
  for (const want of ['November 2026', 'TB Earn ann', people.ann.email, 'INR 330.00', 'INR 1,030.00', '-330.00', 'Sale with the instructor']) assert.ok(shown.includes(want), want);
  assert.ok(!shown.includes(buyer.email));
});

tc('API-ERN-03', async () => {
  // Only the person's own, and only when there is something to show.
  assert.equal((await api('GET', PATH)).status, 401);
  const learner = await api('GET', PATH, { session: buyer.session });
  assert.deepEqual([learner.status, learner.body.code], [403, 'NOT_INSTRUCTOR']);
  for (const format of ['pdf', 'csv']) {
    assert.equal((await statement('2026-11', format)).status, 401, 'signed out');
    assert.equal((await statement('2026-11', format, buyer.session)).status, 403, 'a learner');
    assert.equal((await statement('2026-11', format, people.new.session)).status, 404, 'an instructor without sales');
    for (const month of ['2026-09', '2099-01', '2026-13', 'latest']) assert.equal((await statement(month, format, people.ann.session)).status, 404, month);
  }
  assert.ok(!JSON.stringify(await overview('bob')).includes('TB Earn course ann'), 'no one else’s sales');

  // Someone the instructor role was taken away from still sees what they earned.
  await prisma.user.update({ where: { id: people.bob.id }, data: { roles: ['LEARNER'] } });
  try {
    assert.equal((await overview('bob')).sales.total, 23);
  } finally {
    await prisma.user.update({ where: { id: people.bob.id }, data: { roles: ['LEARNER', 'INSTRUCTOR'] } });
  }
});

tc('API-ERN-04', async (t) => {
  const first = await overview('bob');
  const second = await overview('bob', '?page=2');
  assert.deepEqual([first.sales.items.length, first.sales.page, first.sales.pages, second.sales.items.length, second.sales.page], [20, 1, 2, 3, 2]);
  assert.equal(new Set([...first.sales.items, ...second.sales.items].map((s) => s.id)).size, 23, 'each sale once');
  assert.equal((await overview('bob', '?page=99')).sales.page, 2);
  for (const odd of ['0', '-1', 'x']) assert.equal((await overview('bob', `?page=${odd}`)).sales.page, 1, odd);

  // A sale through the checkout counts at once, for exactly the instructor's part kept with it.
  if ((await api('GET', '/payments/config')).body.gateway !== 'SANDBOX') return t.skip('Razorpay keys are set, so the test checkout is off');
  const a = await createAccount('earn-direct');
  const { orderId } = (await api('POST', '/payments/checkout', { session: a.session, body: { slug: 'tb-earn-bob' } })).body;
  assert.equal((await overview('bob')).sales.total, 23, 'not before it is paid');
  await api('POST', '/payments/sandbox/complete', { session: a.session, body: { orderId, outcome: 'paid', method: 'upi', upiApp: 'phonepe' } });
  const item = await prisma.orderItem.findFirstOrThrow({ where: { orderId } });
  const now = await overview('bob');
  assert.ok(item.instructorShareMinor > 0);
  assert.deepEqual([now.sales.total, now.totalMinor - first.totalMinor, now.thisMonthMinor - first.thisMonthMinor], [24, item.instructorShareMinor, item.instructorShareMinor]);
  const month = now.months[0].month;
  const lines = await csvOf(month, 'bob');
  assert.ok(lines.at(-1).includes('"Balance so far"') && lines.at(-1).endsWith(`,${(now.pendingMinor / 100).toFixed(2)}`));
});

tc('API-ERN-05', async () => {
  const { gone } = people;
  await sell('gone', '2026-11-10T06:00:00Z');
  await payOut('gone', 33000, 'PAID', '2026-11-12T06:00:00Z');
  const mine = (await api('GET', '/account/export', { session: gone.session })).body.teaching;
  assert.deepEqual(mine.earnings.map((s) => [s.course, s.price, s.tax, s.sharePct, s.earned]), [['tb-earn-gone', 1180, 180, 33, 330]]);
  assert.deepEqual(mine.payouts.map((p) => [p.amount, p.status]), [[330, 'PAID']]);
  assert.ok(!JSON.stringify(mine).includes(buyer.email));

  // Their course goes to someone else, then they delete the account: the money records stay.
  await prisma.course.update({ where: { id: course.gone }, data: { instructorId: people.new.id } });
  const res = await api('POST', '/account/delete', { session: gone.session, body: { password: gone.password } });
  assert.ok(res.status < 300, JSON.stringify(res.body));
  assert.equal(await prisma.payout.count({ where: { instructorId: gone.id } }), 1);
  assert.equal(await prisma.orderItem.count({ where: { instructorId: gone.id } }), 1);
  assert.equal((await overview('new')).totalMinor, 0, 'the new instructor doesn’t get the earlier sale');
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

tc('UI-83', async () => {
  await run('UI-83', { session: people.ann.session }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/instructor');
    await main.getByRole('link', { name: 'Earnings', exact: true }).click();
    await main.getByRole('heading', { name: 'Earnings', level: 1 }).waitFor();
    const box = (name) => main.locator('dl > div').filter({ has: p.getByText(name, { exact: true }) });
    for (const [name, value] of [['Pending balance', '₹1,030'], ['Total earned', '₹1,360'], ['Paid out', '₹330']]) await box(name).getByText(value, { exact: true }).waitFor();
    await box('Pending balance').getByText('₹600 of it is in a payout being processed or on hold').waitFor();
    await main.getByRole('link', { name: 'Add payout details' }).waitFor();
    const found = await axeViolations(p);
    assert.equal(found.length, 0, describeViolations(found));
    await j.step('An instructor opens Earnings: the pending balance, this month, all earnings and what was paid out');

    const months = main.getByRole('region', { name: 'Monthly statements' });
    assert.match(await months.getByRole('row').nth(1).innerText(), /November 2026[\s\S]*₹1,030[\s\S]*₹330[\s\S]*₹1,030/);
    await months.scrollIntoViewIfNeeded();
    for (const [format, start] of [['PDF', '%PDF-'], ['CSV', '\uFEFF"Date']]) {
      const [file] = await Promise.all([p.waitForEvent('download'), months.getByRole('link', { name: `${format} statement for November 2026` }).click()]);
      assert.equal(file.suggestedFilename(), `qademy-statement-2026-11.${format.toLowerCase()}`);
      assert.ok((await readFile(await file.path(), 'utf8')).startsWith(start), format);
    }
    await j.step('The November statement is downloaded as a PDF and as a CSV file');

    const payouts = main.getByRole('region', { name: 'Payout history' });
    for (const text of ['On hold', 'Being processed', 'Failed: still in your balance', 'Paid']) await payouts.getByText(text, { exact: true }).waitFor();
    await payouts.scrollIntoViewIfNeeded();
    await j.step('Payout history: each payout with where it went and how it stands');

    const sales = main.getByRole('region', { name: 'Sales' });
    assert.match(await sales.getByRole('row').nth(1).innerText(), /TB Earn course ann[\s\S]*₹1,180[\s\S]*₹180[\s\S]*70%[\s\S]*₹700/);
    await sales.scrollIntoViewIfNeeded();
    await j.step('Every sale, with the price, the GST, the share and what was earned');
  });
});

tc('UI-84', async () => {
  await run('UI-84', { viewport: MOBILE, session: people.bob.session }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/instructor/earnings');
    await main.getByRole('heading', { name: 'Earnings', level: 1 }).waitFor();
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'nothing sticks out on a phone');
    await j.step('On a phone: the same page, with tables that scroll sideways');
    await main.getByRole('link', { name: 'Older' }).click();
    await main.getByText(/^Page 2 of 2$/).waitFor();
    await main.getByRole('link', { name: 'Newer' }).scrollIntoViewIfNeeded();
    await j.step('The older sales, on the second page');

    await j.context.addCookies([{ name: 'qademy_session', value: people.new.session, url: WEB }]);
    await j.go('/instructor/earnings');
    for (const text of ['No statements yet.', 'No payouts yet.', 'No sales yet.']) await main.getByText(text).waitFor();
    await j.step('A new instructor is told what will appear here');

    await j.context.addCookies([{ name: 'qademy_session', value: buyer.session, url: WEB }]);
    await j.go('/instructor/earnings');
    await p.waitForURL('**/instructor/apply');
    await j.step('A learner is taken to Apply to teach instead');
  });
});
