/**
 * Monthly payouts (FR-INS-020), and Admin › Payouts and transactions (FR-ADM-006): API-POUT-01 to API-POUT-08,
 * API-TRX-01 to API-TRX-03, UI-86 to UI-88.
 *
 * The run pays a month that is over; these tests run it for June 2019, with sales written to the database in May and
 * June 2019, so no other instructor in the database is owed anything up to then and nobody else is paid. Payouts go
 * through the local payout sandbox, which refuses accounts whose token has "fail" in it. The courses TB Pay …
 * (tb-pay-…) and their instructors are made here and removed afterwards, with the run, and the payout rules are put
 * back as they were.
 */
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, before } from 'node:test';
import { TEST_FINANCE, TEST_MODERATOR, TEST_SUPER_ADMIN, TEST_SUPPORT } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, MOBILE, saveEvidence } from './browser.mjs';
import { API, api, assertStackUp, cleanUp, createAccount, inbox, login, prisma, waitForMail, WEB } from './helpers.mjs';

const MONTH = '2019-06';
const started = new Date();
const s = {};
const people = {};
const course = {};
let buyer;
let rulesBefore = null;

const call = (who, method, path, body) => api(method, path, { session: s[who], body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const LABEL = 'Bank account ••••6789 (HDFC0001234)';
/** An instructor as payouts need them: payout details at the sandbox, verified, or without either. */
const INSTRUCTORS = {
  ann: { details: 'sandbox:fa_ann01', verified: true }, // owed ₹1,650: paid
  bob: { details: 'sandbox:fa_bob01', verified: true }, // owed ₹495: below the minimum
  cat: { details: null, verified: true }, // no payout details
  dan: { details: 'sandbox:fa_dan01', verified: false }, // not verified
  eve: { details: 'sandbox:fa_fail01', verified: true }, // the bank refuses
  fay: { details: 'sandbox:fa_fay01', verified: true }, // held before the run
  gus: { details: 'sandbox:fa_gus01', verified: true }, // earned only after June
};

/** A paid sale of `who`'s course at `at`, split at 33% after 18% GST, as the checkout leaves it. */
const sell = (who, at, { priceMinor = 590000, status = 'PAID', buyerId = buyer.user.id } = {}) => {
  const taxMinor = Math.round((priceMinor * 18) / 118);
  const instructorShareMinor = Math.round(((priceMinor - taxMinor) * 33) / 100);
  return prisma.order.create({
    data: {
      userId: buyerId, status, gateway: 'SANDBOX', subtotalMinor: priceMinor, totalMinor: priceMinor, taxMinor, currency: 'INR', createdAt: new Date(at),
      paidAt: status === 'PENDING' || status === 'FAILED' ? null : new Date(at), paymentDetail: 'UPI (PhonePe)',
      invoiceNumber: status === 'PAID' ? `TB/PAY/${Math.random().toString(36).slice(2, 10)}` : null,
      items: { create: { courseId: course[who], priceMinor, taxMinor, sharePct: status === 'PAID' ? 33 : null, instructorId: people[who].id, instructorShareMinor, platformShareMinor: priceMinor - taxMinor - instructorShareMinor } },
    },
  });
};
const payoutsOf = (who) => prisma.payout.findMany({ where: { instructorId: people[who].id }, orderBy: { createdAt: 'asc' } });
const board = (query = '') => ok('finance', 'GET', `/admin/payouts${query}`);
const balanceOf = async (who) => (await board()).instructors.find((i) => i.id === people[who].id);

const ids = () => Object.values(people).map((p) => p.id);
const removeAll = async () => {
  const where = { course: { slug: { startsWith: 'tb-pay-' } } };
  await prisma.order.deleteMany({ where: { items: { some: where } } });
  await prisma.payout.deleteMany({ where: { OR: [{ instructorId: { in: ids() } }, { runMonth: MONTH }] } });
  await prisma.payoutRun.deleteMany({ where: { month: MONTH } });
  await prisma.course.deleteMany({ where: { slug: { startsWith: 'tb-pay-' } } });
};

before(async () => {
  await assertStackUp();
  await prisma.payoutRun.deleteMany({ where: { month: MONTH } });
  await prisma.course.deleteMany({ where: { slug: { startsWith: 'tb-pay-' } } }).catch(() => undefined);
  rulesBefore = await prisma.payoutSettings.findUnique({ where: { id: 'payouts' } });
  await prisma.payoutSettings.deleteMany();
  for (const [key, who] of [['finance', TEST_FINANCE], ['admin', TEST_SUPER_ADMIN], ['mod', TEST_MODERATOR], ['support', TEST_SUPPORT]]) s[key] = (await login(who.email, who.password)).session.value;
  s.financeId = (await prisma.user.findUniqueOrThrow({ where: { email: TEST_FINANCE.email } })).id;
  buyer = await createAccount('pay-buyer');
  await prisma.user.update({ where: { id: buyer.user.id }, data: { name: '=HYPERLINK("x") TB Pay Buyer' } });
  s.learner = buyer.session;
  for (const [key, c] of Object.entries(INSTRUCTORS)) {
    const a = await createAccount(`pay-${key}`);
    people[key] = { ...a, id: a.user.id, name: `TB Pay ${key[0].toUpperCase()}${key.slice(1)}` };
    s[key] = a.session;
    await prisma.user.update({
      where: { id: a.user.id },
      data: {
        name: people[key].name,
        roles: ['LEARNER', 'INSTRUCTOR'],
        instructorProfile: {
          create: {
            termsAcceptedAt: new Date(), termsVersion: 'test', verifiedAt: c.verified ? new Date('2019-04-01') : null,
            ...(c.details ? { payoutAccountRef: c.details, payoutMethod: 'BANK', payoutLabel: LABEL, payoutHolder: people[key].name, payoutUpdatedAt: new Date('2019-04-01') } : {}),
          },
        },
      },
    });
    course[key] = (await prisma.course.create({ data: { slug: `tb-pay-${key}`, title: `TB Pay course ${key}`, priceMinor: 590000, status: 'PUBLISHED', instructorId: a.user.id } })).id;
  }
  // ₹5,900 with ₹900 GST: ₹1,650 to the instructor. Ann sells in May and on the last second of June in India.
  await sell('ann', '2019-05-10T06:00:00Z', { priceMinor: 295000 });
  await sell('ann', '2019-06-30T18:29:59Z', { priceMinor: 295000 });
  await sell('ann', '2019-06-30T18:30:00Z'); // 1 July in India: the next run's
  await sell('bob', '2019-06-01T06:00:00Z', { priceMinor: 177000 }); // ₹1,770 with ₹270 GST: ₹495
  for (const k of ['cat', 'dan', 'eve', 'fay']) await sell(k, '2019-06-02T06:00:00Z');
  await sell('gus', '2019-07-02T06:00:00Z');
  await sell('ann', '2019-06-03T06:00:00Z', { status: 'FAILED' });
  await sell('ann', '2019-06-04T06:00:00Z', { status: 'PENDING' });
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeAll();
  await prisma.payoutSettings.deleteMany();
  if (rulesBefore) await prisma.payoutSettings.create({ data: { id: 'payouts', minimumMinor: rulesBefore.minimumMinor, tdsBasisPoints: rulesBefore.tdsBasisPoints, payoutDay: rulesBefore.payoutDay } });
  await prisma.notification.deleteMany({ where: { userId: { in: ids() } } });
  await prisma.auditLog.deleteMany({ where: { createdAt: { gte: started }, OR: [{ targetType: { in: ['PayoutSettings', 'PayoutRun', 'Payout'] } }, { targetId: { in: ids() } }] } });
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-POUT-01', async () => {
  const b = await board();
  assert.deepEqual(b.rules, { minimumMinor: 100000, tdsBasisPoints: 10, payoutDay: 15 }, 'the starting rules: ₹1,000, 0.1% TDS, the 15th');
  assert.equal(b.currency, 'INR');
  assert.equal(b.provider, 'SANDBOX');
  assert.equal(b.automatic, false, 'the automatic run is off outside production');
  assert.match(b.nextRun.on, /^\d{4}-\d{2}-15$/);

  const bad = await call('finance', 'PUT', '/admin/payouts/settings', { minimumMinor: 50, tdsBasisPoints: 4000, payoutDay: 31 });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.code, 'PAYOUT_RULES_INVALID');
  assert.equal(bad.body.problems.length, 3, 'every problem at once');
  const changed = await ok('finance', 'PUT', '/admin/payouts/settings', { minimumMinor: 150000, tdsBasisPoints: 125, payoutDay: 10 });
  assert.deepEqual(changed.rules, { minimumMinor: 150000, tdsBasisPoints: 125, payoutDay: 10 });
  const audit = await prisma.auditLog.findFirst({ where: { action: 'payout-settings.update', createdAt: { gte: started } }, orderBy: { createdAt: 'desc' } });
  assert.deepEqual([audit.actorId, audit.before.minimumMinor, audit.after.tdsBasisPoints], [s.financeId, 100000, 125]);
  assert.deepEqual((await ok('admin', 'PUT', '/admin/payouts/settings', { minimumMinor: 100000, tdsBasisPoints: 10, payoutDay: 15 })).rules, { minimumMinor: 100000, tdsBasisPoints: 10, payoutDay: 15 }, 'super admins may too');

  for (const who of ['mod', 'support', 'learner', 'ann']) {
    for (const [method, path, body] of [['GET', '/admin/payouts'], ['PUT', '/admin/payouts/settings', { minimumMinor: 100, tdsBasisPoints: 0, payoutDay: 1 }], ['POST', '/admin/payouts/runs', { month: MONTH }], ['GET', '/admin/transactions']]) {
      const res = await call(who, method, path, body);
      assert.equal(res.status, 403, `${who} ${method} ${path}`);
    }
  }
  assert.equal((await api('GET', '/admin/payouts')).status, 401);
  assert.equal((await api('GET', '/admin/transactions')).status, 401);
});

tc('API-POUT-02', async () => {
  await ok('finance', 'PUT', `/admin/payouts/instructors/${people.fay.id}/hold`, { held: true, reason: 'Checking a chargeback on her sales' });
  const { summary } = await ok('finance', 'POST', '/admin/payouts/runs', { month: MONTH });
  assert.equal(summary.month, MONTH);
  assert.equal(summary.cutoff, '2019-06-30T18:30:00.000Z', 'up to midnight at the end of June in India');
  assert.deepEqual([summary.paid, summary.sending, summary.held, summary.failed], [1, 0, 1, 1], 'Ann paid, Fay on hold, Eve refused');
  assert.deepEqual(
    summary.skipped.map((x) => [x.name, x.why, x.payableMinor]).sort(),
    [['TB Pay Bob', 'BELOW_MINIMUM', 49500], ['TB Pay Cat', 'NO_DETAILS', 165000], ['TB Pay Dan', 'NOT_VERIFIED', 165000]],
  );
  assert.deepEqual([summary.totalMinor, summary.tdsMinor], [495000, 495], 'three payouts of ₹1,650, with 0.1% TDS each');

  const [ann] = await payoutsOf('ann');
  assert.deepEqual(
    [ann.status, ann.amountMinor, ann.tdsMinor, ann.tdsBasisPoints, ann.runMonth, ann.destination, ann.provider],
    ['PAID', 165000, 165, 10, MONTH, LABEL, 'SANDBOX'],
    'the July sale and the unpaid orders are not in it',
  );
  assert.match(ann.providerRef, /^sandbox:pout_/);
  assert.ok(ann.paidAt && ann.sentAt);
  assert.equal(ann.periodStart.toISOString(), '2019-04-30T18:30:00.000Z', 'from the start of May, her first sale');
  assert.equal(ann.periodEnd.toISOString(), '2019-06-30T18:29:59.000Z');
  assert.equal((await payoutsOf('gus')).length, 0, 'Gus earned only in July');
  for (const k of ['bob', 'cat', 'dan']) assert.equal((await payoutsOf(k)).length, 0, k);

  // Her earnings: the payout lowers the balance by its whole amount, of which ₹1.65 was TDS.
  const e = await ok('ann', 'GET', '/instructor/earnings');
  assert.deepEqual([e.totalMinor, e.paidMinor, e.pendingMinor], [330000, 165000, 165000]);
  assert.deepEqual(e.payouts.map((p) => [p.status, p.amountMinor, p.tdsMinor, p.netMinor]), [['PAID', 165000, 165, 164835]]);
  assert.deepEqual(e.schedule.minimumMinor, 100000);

  const [mail] = await waitForMail(people.ann.email, { subject: 'Qademy sent you' });
  assert.equal(mail.subject, 'Qademy sent you ₹1,648.35');
  for (const text of ['Earnings: ₹1,650', 'TDS withheld (0.1%): ₹1.65', 'Sent to you: ₹1,648.35', LABEL]) assert.ok(mail.text.includes(text), text);
  const note = await prisma.notification.findFirst({ where: { userId: people.ann.id, type: 'payout.sent' } });
  assert.equal(note?.link, '/instructor/earnings');
  const run = await prisma.auditLog.findFirst({ where: { action: 'payout.run', targetId: MONTH } });
  assert.equal(run?.actorId, s.financeId);
});

tc('API-POUT-03', async () => {
  const again = await call('admin', 'POST', '/admin/payouts/runs', { month: MONTH });
  assert.equal(again.status, 409, 'a month is paid once');
  assert.equal(again.body.code, 'PAYOUT_RUN_DONE');
  const now = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 7);
  const open = await call('finance', 'POST', '/admin/payouts/runs', { month: now });
  assert.equal(open.status, 400, 'this month isn’t over');
  assert.equal(open.body.code, 'PAYOUT_MONTH_NOT_OVER');
  for (const month of ['2019-13', 'June', '', '2019-6']) {
    const res = await call('finance', 'POST', '/admin/payouts/runs', { month });
    assert.equal(res.status, 400, month);
  }
  assert.equal(await prisma.payout.count({ where: { instructorId: people.ann.id } }), 1, 'still one payout');
  const b = await board();
  assert.ok(b.runs.some((r) => r.month === MONTH && r.startedBy === 'Test Finance' && r.summary.paid === 1));
});

tc('API-POUT-04', async () => {
  const [eve] = await payoutsOf('eve');
  assert.equal(eve.status, 'FAILED');
  assert.match(eve.failureReason, /refused/);
  assert.equal(eve.paidAt, null);
  const e = await ok('eve', 'GET', '/instructor/earnings');
  assert.deepEqual([e.paidMinor, e.pendingMinor, e.processingMinor], [0, 165000, 0], 'the money stays in her balance');
  const [mail] = await waitForMail(people.eve.email, { subject: 'couldn’t be sent' });
  assert.ok(mail.text.includes('The money stays in your balance'));
  assert.equal((await balanceOf('eve')).next, 'pay', 'the next run pays it again');

  // She gives working details; finance pays her now, whatever the minimum.
  await prisma.instructorProfile.update({ where: { userId: people.eve.id }, data: { payoutAccountRef: 'sandbox:fa_eve02' } });
  await ok('finance', 'POST', `/admin/payouts/instructors/${people.eve.id}/pay`);
  const [, paid] = await payoutsOf('eve');
  assert.deepEqual([paid.status, paid.amountMinor, paid.tdsMinor, paid.runMonth, paid.createdById], ['PAID', 165000, 165, null, s.financeId]);
  const nothing = await call('finance', 'POST', `/admin/payouts/instructors/${people.eve.id}/pay`);
  assert.equal(nothing.status, 409, 'nothing more is owed');
  const cat = await call('finance', 'POST', `/admin/payouts/instructors/${people.cat.id}/pay`);
  assert.deepEqual([cat.status, cat.body.message], [409, 'This instructor hasn’t given payout details yet.']);
  const dan = await call('finance', 'POST', `/admin/payouts/instructors/${people.dan.id}/pay`);
  assert.deepEqual([dan.status, dan.body.message], [409, 'This instructor’s identity and tax details aren’t verified yet.']);
  const own = await call('finance', 'POST', `/admin/payouts/instructors/${s.financeId}/pay`);
  assert.equal(own.status, 403, 'nobody pays themselves');
});

tc('API-POUT-05', async () => {
  const [fay] = await payoutsOf('fay');
  assert.deepEqual([fay.status, fay.holdReason, fay.sentAt], ['ON_HOLD', 'Checking a chargeback on her sales', null], 'the run made it on hold');
  const [mail] = await waitForMail(people.fay.email, { subject: 'on hold' });
  assert.ok(!mail.text.includes('chargeback'), 'the instructor is never told why');
  assert.equal((await ok('fay', 'GET', '/instructor/earnings')).payouts[0].status, 'ON_HOLD');
  const held = await board('?status=ON_HOLD');
  const row = held.payouts.items.find((p) => p.id === fay.id);
  assert.deepEqual([row.canHold, row.canRelease, row.hold.reason, row.netMinor], [false, true, 'Checking a chargeback on her sales', 164835]);
  assert.ok(held.payouts.items.every((p) => p.status === 'ON_HOLD'), 'only payouts on hold');
  assert.equal((await balanceOf('fay')).next, 'NOTHING_DUE', 'her held payout already covers what she is owed');

  // Releasing the instructor sends what was held.
  await ok('finance', 'PUT', `/admin/payouts/instructors/${people.fay.id}/hold`, { held: false });
  const [released] = await payoutsOf('fay');
  assert.deepEqual([released.status, released.releasedById], ['PAID', s.financeId]);
  assert.equal((await prisma.instructorProfile.findUnique({ where: { userId: people.fay.id } })).payoutsHeldAt, null);
  const actions = await prisma.auditLog.findMany({ where: { targetId: people.fay.id, action: { startsWith: 'instructor.payouts-' } }, orderBy: { createdAt: 'asc' } });
  assert.deepEqual(actions.map((a) => a.action), ['instructor.payouts-hold', 'instructor.payouts-release']);
  assert.equal(actions[0].after.reason, 'Checking a chargeback on her sales');
});

tc('API-POUT-06', async () => {
  // A payout made while the provider couldn't be reached waits, unsent; finance holds it, then releases it.
  const unsent = await prisma.payout.create({
    data: { instructorId: people.gus.id, amountMinor: 165000, tdsMinor: 165, tdsBasisPoints: 10, currency: 'INR', periodStart: new Date('2019-06-30T18:30:00Z'), periodEnd: new Date('2019-07-31T18:29:59Z'), destination: LABEL },
  });
  const short = await call('finance', 'POST', `/admin/payouts/${unsent.id}/hold`, { reason: 'why' });
  assert.deepEqual([short.status, short.body.code], [400, 'PAYOUT_REASON_NEEDED']);
  await ok('finance', 'POST', `/admin/payouts/${unsent.id}/hold`, { reason: 'The bank account looks new; checking it' });
  assert.equal((await prisma.payout.findUnique({ where: { id: unsent.id } })).status, 'ON_HOLD');
  const twice = await call('finance', 'POST', `/admin/payouts/${unsent.id}/hold`, { reason: 'The bank account looks new; checking it' });
  assert.deepEqual([twice.status, twice.body.message], [409, 'This payout is already on hold.']);
  await ok('admin', 'POST', `/admin/payouts/${unsent.id}/release`);
  const sent = await prisma.payout.findUnique({ where: { id: unsent.id } });
  assert.deepEqual([sent.status, sent.holdReason], ['PAID', 'The bank account looks new; checking it'], 'the reason stays on record');

  const [ann] = await payoutsOf('ann');
  const paid = await call('finance', 'POST', `/admin/payouts/${ann.id}/hold`, { reason: 'Too late to hold this one' });
  assert.deepEqual([paid.status, paid.body.message], [409, 'This payout was already sent, so it can’t be held.']);
  assert.equal((await call('finance', 'POST', `/admin/payouts/${ann.id}/release`)).status, 409);
  assert.equal((await call('finance', 'POST', '/admin/payouts/nope/release')).status, 404);
  assert.equal((await call('finance', 'PUT', `/admin/payouts/instructors/${s.financeId}/hold`, { held: true, reason: 'Holding my own payouts' })).status, 403);
  assert.equal((await call('finance', 'PUT', `/admin/payouts/instructors/${people.gus.id}/hold`, { held: true, reason: 'short' })).status, 400);
  const logged = await prisma.auditLog.findMany({ where: { targetId: unsent.id }, orderBy: { createdAt: 'asc' } });
  assert.deepEqual(logged.map((a) => a.action), ['payout.hold', 'payout.release']);
});

tc('API-POUT-07', async (t) => {
  const make = (ref) =>
    prisma.payout.create({
      data: { instructorId: people.dan.id, amountMinor: 1000, tdsMinor: 1, currency: 'INR', periodStart: new Date('2019-06-30T18:30:00Z'), periodEnd: new Date('2019-07-31T18:29:59Z'), sentAt: new Date(), provider: 'RAZORPAYX', providerRef: `razorpayx:${ref}` },
    });
  const processed = await make(`pout_tb${Date.now()}a`);
  const reversed = await make(`pout_tb${Date.now()}b`);
  const hook = (body, signature) =>
    fetch(`${API}/payouts/webhooks/razorpayx`, { method: 'POST', headers: { 'content-type': 'application/json', ...(signature ? { 'x-razorpay-signature': signature } : {}) }, body });
  const event = (p, status, extra = {}) => JSON.stringify({ event: `payout.${status}`, payload: { payout: { entity: { id: p.providerRef.slice(10), status, ...extra } } } });
  for (const sig of [undefined, 'a'.repeat(64)]) assert.ok([400, 503].includes((await hook(event(processed, 'processed'), sig)).status), 'unsigned or forged: refused');
  assert.equal((await prisma.payout.findUnique({ where: { id: processed.id } })).status, 'PENDING');

  const secret = process.env.RAZORPAYX_WEBHOOK_SECRET ?? process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return t.skip('No webhook secret is set, so signed webhooks can’t be tried');
  const sign = (body) => createHmac('sha256', secret).update(body).digest('hex');
  for (const [p, status, extra] of [[processed, 'processed', {}], [reversed, 'reversed', { status_details: { description: 'Beneficiary account is closed' } }]]) {
    const body = event(p, status, extra);
    assert.equal((await hook(body, sign(body))).status, 200);
  }
  const [a, b] = await Promise.all([prisma.payout.findUnique({ where: { id: processed.id } }), prisma.payout.findUnique({ where: { id: reversed.id } })]);
  assert.deepEqual([a.status, !!a.paidAt, b.status, b.failureReason], ['PAID', true, 'FAILED', 'Beneficiary account is closed']);
  const replay = event(reversed, 'processed');
  assert.equal((await hook(replay, sign(replay))).status, 200);
  assert.equal((await prisma.payout.findUnique({ where: { id: reversed.id } })).status, 'FAILED', 'a payout that ended stays ended');
});

tc('API-POUT-08', async () => {
  const b = await board();
  const by = Object.fromEntries(b.instructors.filter((i) => ids().includes(i.id)).map((i) => [i.name.replace('TB Pay ', '').toLowerCase(), i]));
  assert.deepEqual([by.ann.pendingMinor, by.ann.payableMinor, by.ann.next], [165000, 165000, 'pay'], 'Ann’s July sale is paid in the next run');
  assert.deepEqual([by.bob.next, by.cat.next, by.dan.next], ['BELOW_MINIMUM', 'NO_DETAILS', 'NOT_VERIFIED']);
  assert.equal(by.cat.payoutLabel, null);
  assert.equal(by.dan.verified, false);
  assert.ok(b.totals.owedMinor >= 165000 * 3, 'Ann, Cat and Dan are still owed');
  assert.ok(b.totals.paidMinor >= 165000 * 3 && b.totals.tdsMinor >= 495);
  const all = await board('?status=PAID&page=1');
  assert.ok(all.payouts.items.every((p) => p.status === 'PAID'));
  assert.ok(all.payouts.items.some((p) => p.instructor.id === people.ann.id && p.runMonth === MONTH));
  const far = await board('?page=999');
  assert.equal(far.payouts.page, far.payouts.pages, 'a page past the end shows the last');
});

tc('API-TRX-01', async () => {
  const q = encodeURIComponent('TB Pay Buyer');
  const all = await ok('finance', 'GET', `/admin/transactions?q=${q}`);
  assert.equal(all.total, 11, 'every order of the buyer, paid or not');
  assert.deepEqual([all.totals.paidCount, all.totals.totalMinor], [9, 295000 * 2 + 590000 * 6 + 177000]);
  assert.equal(all.totals.instructorsMinor + all.totals.platformMinor + all.totals.taxMinor, all.totals.totalMinor, 'the splits add up');
  const first = all.items[0];
  assert.equal(first.paidAt, '2019-07-02T06:00:00.000Z', 'newest first');
  assert.deepEqual([first.buyer.email, first.items[0].course, first.items[0].instructor, first.items[0].sharePct], [buyer.email, 'TB Pay course gus', 'TB Pay Gus', 33]);
  const failed = await ok('finance', 'GET', `/admin/transactions?q=${q}&status=FAILED`);
  assert.deepEqual([failed.total, failed.items[0].status, failed.items[0].instructorsMinor, failed.totals.paidCount], [1, 'FAILED', 0, 0]);
  const may = await ok('admin', 'GET', `/admin/transactions?q=${q}&from=2019-05-01&to=2019-05-31`);
  assert.deepEqual([may.total, may.items[0].items[0].course], [1, 'TB Pay course ann']);
  // The last second of June in India is in June; a second later is July.
  const june = await ok('finance', 'GET', `/admin/transactions?q=${q}&from=2019-06-01&to=2019-06-30`);
  assert.equal(june.total, 8);
  const byCourse = await ok('finance', 'GET', `/admin/transactions?q=${encodeURIComponent('TB Pay course eve')}`);
  assert.equal(byCourse.total, 1);
  const receipt = all.items.find((o) => o.receiptNumber)?.receiptNumber;
  assert.equal((await ok('finance', 'GET', `/admin/transactions?q=${encodeURIComponent(receipt)}`)).total, 1, 'by receipt number');
});

tc('API-TRX-02', async () => {
  const q = encodeURIComponent('TB Pay Buyer');
  const res = await fetch(`${WEB}/admin/transactions/export?q=${q}`, { headers: { cookie: `qademy_session=${encodeURIComponent(s.finance)}` } });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/csv/);
  assert.match(res.headers.get('content-disposition'), /attachment; filename="qademy-transactions-\d{4}-\d{2}-\d{2}\.csv"/);
  assert.equal(res.headers.get('cache-control'), 'private, no-store');
  const lines = (await res.text()).replace(/^\uFEFF/, '').trimEnd().split('\r\n');
  assert.equal(lines.length, 12, 'a heading and a line per course bought');
  assert.match(lines[0], /^"Order","Created \(UTC\)"/);
  assert.ok(lines.slice(1).every((l) => l.includes(`"'=HYPERLINK(""x"") TB Pay Buyer"`)), 'a name like a formula is defused');
  assert.ok(lines.some((l) => l.includes('"TB Pay course ann","TB Pay Ann",2950.00,0.00,"",450.00,33,825.00,1675.00')));
  const denied = await fetch(`${WEB}/admin/transactions/export`, { headers: { cookie: `qademy_session=${encodeURIComponent(s.mod)}` } });
  assert.equal(denied.status, 403);
});

tc('API-TRX-03', async () => {
  const instructors = await ok('finance', 'GET', '/admin/transactions?q=TB%20Pay%20Buyer');
  const text = JSON.stringify(instructors);
  assert.ok(!text.includes('sandbox:fa_'), 'payout tokens never leave the server');
  // Instructors see their own sales without the buyer; only finance sees who bought.
  const own = JSON.stringify(await ok('ann', 'GET', '/instructor/earnings'));
  assert.ok(!own.includes(buyer.email) && !own.includes('TB Pay Buyer'));
  const shown = JSON.stringify(await ok('finance', 'GET', '/admin/payouts'));
  assert.ok(!shown.includes('sandbox:fa_'), 'nor from the payouts board');
  assert.ok(!(await inbox(people.fay.email)).some((m) => /chargeback/i.test(m.Subject)));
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

tc('UI-86', async () => {
  await run('UI-86', { session: s.finance }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/admin');
    await main.getByRole('link', { name: /^Payouts/ }).click();
    await main.getByRole('heading', { name: 'Payouts', level: 1 }).waitFor();
    await main.getByRole('heading', { name: 'Next payout run' }).waitFor();
    assert.equal(await main.getByLabel('Minimum payout (₹)').inputValue(), '1000');
    assert.equal(await main.getByLabel('TDS (%)').inputValue(), '0.1');
    const found = await axeViolations(p);
    assert.equal(found.length, 0, describeViolations(found));
    await j.step('A finance admin opens Payouts: the next run, the rules, what is owed and what was paid');

    const rows = main.getByRole('region', { name: 'Instructors' }).getByRole('row');
    const bob = rows.filter({ hasText: 'TB Pay Bob' });
    await bob.getByText('Below the minimum payout').waitFor();
    await rows.filter({ hasText: 'TB Pay Cat' }).getByText('No payout details', { exact: true }).first().waitFor();
    await rows.filter({ hasText: 'TB Pay Dan' }).getByText('Identity and tax details not verified').waitFor();
    await bob.scrollIntoViewIfNeeded();
    await j.step('Each instructor with what they are owed and why the next run would not pay them');

    const gus = rows.filter({ hasText: 'TB Pay Gus' });
    await gus.getByRole('button', { name: 'Hold payouts of TB Pay Gus' }).click();
    await gus.getByLabel('Why hold the payouts of TB Pay Gus?').fill('short');
    await gus.getByRole('button', { name: 'Hold', exact: true }).click();
    await gus.getByText(/Give a reason of 10 to 500 characters/).waitFor();
    await gus.getByLabel('Why hold the payouts of TB Pay Gus?').fill('A learner disputes the July sale');
    await gus.getByRole('button', { name: 'Hold', exact: true }).click();
    await main.getByText('The payouts of TB Pay Gus are on hold.').waitFor();
    await gus.getByText(/“A learner disputes the July sale”/).waitFor();
    await j.step('A short reason is refused; with a reason the instructor’s payouts are held');

    await gus.getByRole('button', { name: 'Release payouts' }).click();
    await main.getByText(/The payouts of TB Pay Gus are released/).waitFor();
    await main.getByRole('link', { name: 'Paid', exact: true }).click();
    await main.getByRole('region', { name: 'Payouts' }).getByRole('row').filter({ hasText: 'TB Pay Ann' }).first().waitFor();
    await main.getByRole('region', { name: 'Payouts' }).scrollIntoViewIfNeeded();
    await j.step('Released; the paid payouts with their TDS and what was sent');

    await main.getByRole('list', { name: 'Payout runs' }).getByText('June 2019').click();
    await main.getByText(/TB Pay Bob: ₹495 not paid, below the minimum payout/).waitFor();
    await j.step('The June 2019 run: who was paid, and who wasn’t and why');
    assert.equal(j.evidence.consoleErrors.length, 0, j.evidence.consoleErrors.join('\n'));
  });
});

tc('UI-87', async () => {
  await run('UI-87', { session: s.finance }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/admin/payouts');
    await main.getByRole('link', { name: 'See every transaction' }).click();
    await main.getByRole('heading', { name: 'Transactions', level: 1 }).waitFor();
    const found = await axeViolations(p);
    assert.equal(found.length, 0, describeViolations(found));
    await j.step('Transactions: every order, newest first, with totals');

    await main.getByLabel('Search').fill('TB Pay Buyer');
    await main.getByLabel('Status').selectOption('PAID');
    await main.getByRole('button', { name: 'Filter' }).click();
    await main.getByText('9 transactions.').waitFor();
    const table = main.getByRole('region', { name: 'Transactions' });
    await table.getByText('TB Pay course gus').waitFor();
    assert.match(await main.getByText('Instructors’ share').locator('..').innerText(), /₹/);
    await j.step('Filtered to the buyer’s paid orders: what each course earned its instructor and Qademy');

    const download = p.waitForEvent('download');
    await main.getByRole('link', { name: /Download CSV/ }).click();
    assert.match((await download).suggestedFilename(), /^qademy-transactions-\d{4}-\d{2}-\d{2}\.csv$/);
    await j.step('The same transactions download as CSV');

    await p.setViewportSize(MOBILE);
    await j.go('/admin/transactions?q=TB+Pay+Buyer');
    const width = await p.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(width <= MOBILE.width, `nothing sticks out (${width} px)`);
    await j.step('On a phone the table scrolls sideways inside the page');
  });
});

tc('UI-88', async () => {
  await run('UI-88', { session: s.ann }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/instructor/earnings');
    await main.getByText(/Next payout: /).waitFor();
    assert.match(await main.locator('#next-payout').innerText(), /once that is at least ₹1,000[\s\S]*withholds 0\.1% TDS/);
    const history = main.getByRole('region', { name: 'Payout history' });
    const row = history.getByRole('row').filter({ hasText: 'Paid' });
    assert.match(await row.innerText(), /₹1,650[\s\S]*₹1\.65[\s\S]*₹1,648\.35/);
    const found = await axeViolations(p);
    assert.equal(found.length, 0, describeViolations(found));
    await history.scrollIntoViewIfNeeded();
    await j.step('The instructor sees when the next payout is, and each payout with its TDS and what they got');
  });
});
