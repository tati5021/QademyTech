/**
 * Automatic renewal of subscriptions (FR-PAY-008): suite API-REN and UI-197.
 *
 * One course (tb-ren-…) in the subscription and throwaway learners. The first case and the browser use the local test
 * checkout (skipped when Razorpay keys are set); the others a second API with a made-up Razorpay beside it. The
 * subscription settings are put back afterwards.
 */
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import { after, before } from 'node:test';
import { TEST_FINANCE, TEST_SUPER_ADMIN } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, login, prisma, startApi, stopApis, waitForMail } from './helpers.mjs';

const started = new Date();
const RULES = { open: true, monthlyMinor: 59000, annualMinor: 590000, poolPct: 50 };
const DAY = 86_400_000;
const SLUG = 'tb-ren-a';
const [KEY, HOOK] = ['made-up-key-secret', 'made-up-webhook-secret'];
const s = {};
const people = {};
const accounts = {};
let settingsBefore;
let sandbox = false;
let razorpay;
let base;
/** What the made-up Razorpay was asked, and whether it is out of order. */
const asked = [];
let down = false;
let n = 0;

const call = (who, method, path, body, at) => api(method, path, { session: who ? s[who] : undefined, body, ...(at ? { base: at } : {}) });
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
const MONTH = { plan: 'MONTHLY', priceMinor: RULES.monthlyMinor };
const sub = (who) => prisma.subscription.findUnique({ where: { userId: people[who] } });
const mandates = (who) => prisma.subscriptionMandate.findMany({ where: { userId: people[who] }, orderBy: { createdAt: 'asc' } });
const paidOrders = (who) => prisma.order.count({ where: { userId: people[who], status: 'PAID' } });
/** Move the end of what is paid for, and the days after it, together. */
const setEnd = (who, days) => prisma.subscription.update({ where: { userId: people[who] }, data: { accessUntil: new Date(Date.now() + days * DAY), graceUntil: new Date(Date.now() + (days + 4) * DAY) } });
const run = () => ok('finance', 'POST', '/admin/subscriptions/reminders');
const canOpen = async (who) => (await call(who, 'POST', `/learning/player/${SLUG}/progress`, { pageId: 'p1' })).status < 300;
const enrol = (who) => prisma.course.findUnique({ where: { slug: SLUG } }).then((c) => prisma.enrollment.create({ data: { userId: people[who], courseId: c.id, viaSubscription: true } }));

const mail = async (who, subject) => (await waitForMail(accounts[who].email, { subject })).at(-1).text;

const hmac = (secret, text) => createHmac('sha256', secret).update(text).digest('hex');
const hook = async (event, subscription, payment, secret = HOOK) => {
  const body = JSON.stringify({ event, payload: { subscription: { entity: subscription }, ...(payment ? { payment: { entity: payment } } : {}) } });
  return (await fetch(`${base}/payments/webhooks/razorpay`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-razorpay-signature': hmac(secret, body) }, body })).status;
};
const payments = new Map();
const payment = (amount = RULES.monthlyMinor) => {
  const p = { id: `pay_TbRen${Date.now()}${n++}`, order_id: `order_TbRen${n}`, amount, currency: 'INR', status: 'captured', method: 'upi', vpa: 'someone@okbank' };
  payments.set(p.id, p);
  return p;
};

const removeAll = async () => {
  await prisma.order.deleteMany({ where: { user: { email: { startsWith: 'tb-ren-' } } } });
  await prisma.enrollment.deleteMany({ where: { course: { slug: SLUG } } });
  await prisma.course.deleteMany({ where: { slug: SLUG } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  settingsBefore = await prisma.subscriptionSettings.findUnique({ where: { id: 'subscriptions' } });
  sandbox = (await api('GET', '/payments/config')).body.gateway === 'SANDBOX';
  for (const [key, who] of [['finance', TEST_FINANCE], ['super', TEST_SUPER_ADMIN]]) s[key] = (await login(who.email, who.password)).session.value;
  for (const key of ['teach', 'ana', 'raz', 'on', 'gone', 'view']) {
    accounts[key] = await createAccount(`ren-${key}`);
    s[key] = accounts[key].session;
    people[key] = accounts[key].user.id;
  }
  await prisma.user.update({ where: { id: people.teach }, data: { name: 'TB Ren Teacher', roles: ['LEARNER', 'INSTRUCTOR'], instructorProfile: { create: { termsAcceptedAt: new Date(), termsVersion: 'test' } } } });
  await prisma.course.create({
    data: {
      slug: SLUG, title: 'TB Ren A', priceMinor: 118000, status: 'PUBLISHED', publishedAt: new Date(), instructorId: people.teach, inSubscription: true,
      sections: { create: [{ title: 'Basics', position: 0, lectures: { create: [{ title: 'Page 1', type: 'ARTICLE', position: 0, sourceKey: `${SLUG}/p1` }] } }] },
    },
  });
  await ok('finance', 'PUT', '/admin/subscriptions', RULES);

  razorpay = createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d)).on('end', () => {
      const known = payments.get(req.url.split(/[/?]/)[3]);
      if (known) return res.setHeader('content-type', 'application/json').end(JSON.stringify(known));
      asked.push({ method: req.method, path: req.url, body: body ? JSON.parse(body) : null });
      const id = req.url === '/v1/plans' ? `plan_TbRen${n++}` : req.url === '/v1/subscriptions' ? `sub_TbRen${Date.now()}${n++}` : req.url.split('/')[3];
      res.statusCode = down ? 500 : 200;
      res.setHeader('content-type', 'application/json').end(JSON.stringify(down ? { error: { description: 'made-up trouble' } } : { id, status: 'created' }));
    });
  });
  await new Promise((done) => razorpay.listen(0, done));
  base = await startApi(4102, { PAYMENTS_GATEWAY: 'razorpay', RAZORPAY_SUBSCRIPTIONS: 'on', RAZORPAY_KEY_ID: 'rzp_test_madeup', RAZORPAY_KEY_SECRET: KEY, RAZORPAY_WEBHOOK_SECRET: HOOK, RAZORPAY_API_URL: `http://localhost:${razorpay.address().port}` });
});

after(async () => {
  saveEvidence();
  await closeBrowser();
  await stopApis();
  razorpay?.close();
  await prisma.subscriptionSettings.deleteMany();
  if (settingsBefore) await prisma.subscriptionSettings.create({ data: settingsBefore });
  await prisma.auditLog.deleteMany({ where: { createdAt: { gte: started }, OR: [{ targetType: 'SubscriptionSettings', actor: { email: TEST_FINANCE.email } }, { targetId: { in: Object.values(people) } }] } });
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-REN-01', async (t) => {
  if (needsSandbox(t)) return;
  const first = await ok('ana', 'POST', '/subscription/checkout', { ...MONTH, autoRenew: true });
  assert.deepEqual([first.amountMinor, first.renewal.priceMinor, first.renewal.from], [59000, 59000, null]);
  assert.equal((await mandates('ana'))[0].status, 'PENDING', 'nothing is agreed to before it is paid');
  await ok('ana', 'POST', '/payments/sandbox/complete', { orderId: first.orderId, outcome: 'paid', method: 'upi', upiApp: 'phonepe' });
  await enrol('ana');
  let { mine } = await ok('ana', 'GET', '/subscription');
  assert.deepEqual([mine.renewal.priceMinor, mine.renewal.chargeOn, mine.renewal.failed, mine.canPay, mine.payFrom], [59000, mine.accessUntil, false, false, null]);
  await refused(409, 'SUBSCRIPTION_PAID_AHEAD', 'ana', 'POST', '/subscription/checkout', MONTH);
  assert.match(await mail('ana', 'receipt'), /renews automatically for ₹590/);
  assert.equal((await ok('finance', 'GET', '/admin/subscriptions')).renewing >= 1, true);

  // A new price is for new subscriptions; they are told of the charge once, with the price they agreed to.
  await ok('finance', 'PUT', '/admin/subscriptions', { ...RULES, monthlyMinor: 69000 });
  await setEnd('ana', 2);
  await Promise.all([run(), run()]);
  assert.match(await mail('ana', 'renews on'), /₹590 will be charged/);
  assert.equal(await prisma.notification.count({ where: { userId: people.ana, type: 'subscription.renewing' } }), 1);
  assert.equal(await prisma.notification.count({ where: { userId: people.ana, type: 'subscription.ending' } }), 0);

  // The end passes: open in the meantime, charged once, and the next month starts where the last ended.
  await setEnd('ana', -0.01);
  const ended = (await sub('ana')).accessUntil;
  assert.equal(await canOpen('ana'), true);
  await run();
  await run();
  assert.equal(await paidOrders('ana'), 2);
  const [, second] = await prisma.order.findMany({ where: { userId: people.ana }, orderBy: { createdAt: 'asc' }, include: { subscriptionPeriod: true } });
  assert.deepEqual([second.totalMinor, second.subscriptionPeriod.startsAt.getTime(), !!second.invoiceNumber], [59000, ended.getTime(), true]);
  await ok('finance', 'PUT', '/admin/subscriptions', RULES);

  // Cancelled: no more charges, open until the paid time ends. Keeping the subscription doesn't turn the charges on again.
  mine = (await ok('ana', 'POST', '/subscription/cancel')).mine;
  assert.deepEqual([mine.active, mine.cancelled, mine.renewal], [true, true, null]);
  mine = (await ok('ana', 'POST', '/subscription/resume')).mine;
  assert.deepEqual([mine.cancelled, mine.renewal], [false, null]);
  await prisma.subscription.update({ where: { userId: people.ana }, data: { accessUntil: new Date(Date.now() - 1000) } });
  await run();
  assert.equal(await paidOrders('ana'), 2);
  assert.equal(await canOpen('ana'), false);
});

tc('API-REN-02', async () => {
  const checkout = await ok('raz', 'POST', '/subscription/checkout', { ...MONTH, autoRenew: true }, base);
  const ref = checkout.razorpay.subscriptionId;
  assert.match(ref, /^sub_TbRen/);
  assert.equal(checkout.razorpay.orderId, undefined);
  assert.deepEqual(asked.map((a) => a.path), ['/v1/plans', '/v1/subscriptions']);
  assert.deepEqual([asked[0].body.period, asked[0].body.item.amount, asked[1].body.total_count, asked[1].body.start_at], ['monthly', 59000, 120, undefined]);
  assert.ok(!JSON.stringify(asked).includes(accounts.raz.email));
  assert.equal((await ok('raz', 'POST', '/subscription/checkout', { ...MONTH, autoRenew: true }, base)).orderId, checkout.orderId, 'asked again: the same one');

  // Confirmed only with Razorpay's signature for this very subscription.
  const paid = payment();
  const verify = (sig, id = ref) => call('raz', 'POST', '/payments/verify', { orderId: checkout.orderId, razorpaySubscriptionId: id, razorpayPaymentId: paid.id, razorpaySignature: sig }, base);
  assert.equal((await verify(hmac(KEY, `${ref}|${paid.id}`))).status, 400, 'the order’s way of signing');
  assert.equal((await verify(hmac(KEY, `${paid.id}|sub_Other`), 'sub_Other')).status, 400);
  assert.equal((await mandates('raz'))[0].status, 'PENDING');
  const done = await verify(hmac(KEY, `${paid.id}|${ref}`));
  assert.deepEqual([done.status, done.body.status], [200, 'PAID'], JSON.stringify(done.body));
  assert.equal((await mandates('raz'))[0].status, 'ACTIVE');
  await enrol('raz');

  // Razorpay's own message about the first charge changes nothing more, and an unsigned one is refused.
  assert.equal(await hook('subscription.charged', { id: ref }, paid), 200);
  assert.equal(await hook('subscription.charged', { id: ref }, payment(), 'wrong'), 400);
  assert.equal(await paidOrders('raz'), 1);

  // The next charge fails: told once, open while it is tried again.
  await setEnd('raz', -1);
  for (let i = 0; i < 2; i++) assert.equal(await hook('subscription.pending', { id: ref }), 200);
  assert.match(await mail('raz', 'payment didn’t go through'), /₹590/);
  assert.equal(await prisma.notification.count({ where: { userId: people.raz, type: 'subscription.renewal-failed' } }), 1);
  assert.equal((await ok('raz', 'GET', '/subscription', undefined, base)).mine.renewal.failed, true);
  assert.equal(await canOpen('raz'), true);

  // Then it goes through, told several times at once: one order, from where the last period ended to Razorpay's own end.
  const ended = (await sub('raz')).accessUntil;
  const next = payment();
  const currentEnd = Math.floor((Date.now() + 30 * DAY) / 1000);
  assert.deepEqual(await Promise.all([1, 2, 3].map(() => hook('subscription.charged', { id: ref, current_end: currentEnd }, next))), [200, 200, 200]);
  assert.equal(await paidOrders('raz'), 2);
  const renewal = await prisma.order.findFirstOrThrow({ where: { gatewayPaymentRef: next.id }, include: { subscriptionPeriod: true } });
  assert.deepEqual([renewal.subscriptionPeriod.startsAt.getTime(), renewal.subscriptionPeriod.endsAt.getTime()], [ended.getTime(), currentEnd * 1000]);
  assert.equal((await ok('raz', 'GET', '/subscription', undefined, base)).mine.renewal.failed, false);
  // A charge of another amount isn't taken for a renewal.
  assert.equal(await hook('subscription.charged', { id: ref }, payment(100)), 200);
  assert.equal(await paidOrders('raz'), 2);

  // Razorpay gives up: renewal is over, and the learner is told.
  assert.equal(await hook('subscription.halted', { id: ref }), 200);
  const [m] = await mandates('raz');
  assert.deepEqual([m.status, m.endReason], ['ENDED', 'unpaid']);
  assert.equal((await sub('raz')).graceUntil, null);
  assert.equal(await prisma.notification.count({ where: { userId: people.raz, type: 'subscription.renewal-off' } }), 1);
});

tc('API-REN-03', async () => {
  // Paid by hand for a month, then renewal is turned on: nothing now, the first charge at the end.
  const until = new Date(Date.now() + 20 * DAY);
  for (const who of ['on', 'gone']) await prisma.subscription.create({ data: { userId: people[who], plan: 'MONTHLY', startedAt: started, accessUntil: until } });
  await refused(409, 'PRICE_CHANGED', 'on', 'POST', '/subscription/auto-renew', { priceMinor: 1 }, base);
  await refused(409, 'AUTO_RENEWAL_UNAVAILABLE', 'raz', 'POST', '/subscription/checkout', { ...MONTH, autoRenew: true }, base);
  const turnOn = async (who) => {
    const c = await ok(who, 'POST', '/subscription/auto-renew', { priceMinor: 59000 }, base);
    const pay = payment(500);
    const body = { mandateId: c.renewal.mandateId, razorpayPaymentId: pay.id, razorpaySignature: hmac(KEY, `${pay.id}|${c.razorpay.subscriptionId}`) };
    return { c, body };
  };
  const { c, body } = await turnOn('on');
  assert.deepEqual([c.amountMinor, c.renewal.from], [0, until.toISOString()]);
  assert.equal(asked.at(-1).body.start_at, Math.floor(until.getTime() / 1000));
  await refused(404, 'RENEWAL_NOT_FOUND', 'gone', 'POST', '/subscription/auto-renew/confirm', body, base);
  await refused(400, 'PAYMENT_NOT_VERIFIED', 'on', 'POST', '/subscription/auto-renew/confirm', { ...body, razorpaySignature: '0'.repeat(64) }, base);
  await refused(400, 'PAYMENT_NOT_VERIFIED', 'on', 'POST', '/subscription/auto-renew/confirm', { mandateId: body.mandateId, outcome: 'paid' }, base);
  assert.equal((await ok('on', 'POST', '/subscription/auto-renew/confirm', body, base)).status, 'PAID');
  assert.equal(await paidOrders('on'), 0);
  assert.equal((await ok('on', 'GET', '/subscription', undefined, base)).mine.renewal.chargeOn, until.toISOString());

  // Razorpay can't be reached: it is still on, and says so. Then it works, and Razorpay is told.
  down = true;
  await refused(502, 'PAYMENT_GATEWAY_ERROR', 'on', 'POST', '/subscription/cancel', undefined, base);
  assert.equal((await mandates('on'))[0].status, 'ACTIVE');
  assert.equal((await sub('on')).cancelledAt, null);
  down = false;
  await ok('on', 'POST', '/subscription/cancel', undefined, base);
  assert.equal(asked.at(-1).path, `/v1/subscriptions/${c.razorpay.subscriptionId}/cancel`);
  assert.equal((await mandates('on'))[0].status, 'ENDED');
  // A charge that was under way all the same: the money was taken, so it counts.
  assert.equal(await hook('subscription.charged', { id: c.razorpay.subscriptionId }, payment()), 200);
  assert.equal(await paidOrders('on'), 1);
  assert.equal((await mandates('on'))[0].status, 'ENDED');

  // Suspended or deleted: the charges end too, and an account isn't deleted while they can't be.
  const again = await turnOn('on');
  await ok('on', 'POST', '/subscription/auto-renew/confirm', again.body, base);
  await ok('super', 'POST', `/admin/users/${people.on}/suspend`, { reason: 'A test of automatic renewal.' }, base);
  assert.equal((await mandates('on')).at(-1).endReason, 'account');
  assert.equal(asked.at(-1).path, `/v1/subscriptions/${again.c.razorpay.subscriptionId}/cancel`);
  const gone = await turnOn('gone');
  await ok('gone', 'POST', '/subscription/auto-renew/confirm', gone.body, base);
  down = true;
  assert.equal((await call('gone', 'POST', '/account/delete', { password: accounts.gone.password }, base)).status, 502);
  down = false;
  assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: people.gone } })).deletedAt, null);
  await ok('gone', 'POST', '/account/delete', { password: accounts.gone.password }, base);
  assert.equal(asked.at(-1).path, `/v1/subscriptions/${gone.c.razorpay.subscriptionId}/cancel`);
  assert.equal((await mandates('gone')).length, 0);
});

tc('UI-197', async (t) => {
  if (needsSandbox(t)) return;
  const j = await journey('UI-197', { session: s.view });
  const { page: p } = j;
  const checked = async () => {
    await settle(p);
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
  };
  try {
    await j.go('/subscribe');
    const box = p.getByRole('checkbox', { name: 'Renew automatically' });
    await box.waitFor();
    assert.equal(await box.isChecked(), false, 'only for those who choose it');
    await box.check();
    await checked();
    await j.step('Automatic renewal is chosen, not given', { fullPage: true });
    await p.getByRole('button', { name: 'Subscribe for a month' }).click();
    await p.getByRole('dialog').getByText('Renews automatically: ₹590 each month, until you cancel.').waitFor();
    await j.step('The checkout says what is charged each month');
    await p.getByRole('button', { name: 'Pay ₹590 (test)' }).click();
    await p.getByText(/It renews automatically: ₹590 is charged on/).waitFor();
    assert.equal(await p.getByRole('button', { name: /for a (month|year)$/ }).count(), 0, 'nothing to pay by hand');
    await checked();
    await j.step('When the next charge is, and how to stop it');

    await p.setViewportSize({ width: 320, height: 720 });
    await p.getByRole('button', { name: 'Cancel subscription' }).click();
    await p.getByRole('button', { name: 'Yes, cancel' }).click();
    await p.getByText(/Cancelled\. Nothing more is charged, and your courses stay open until/).waitFor();
    await p.getByRole('button', { name: 'Turn on automatic renewal' }).click();
    await p.getByRole('button', { name: 'Agree (test)' }).click();
    await p.getByText('Automatic renewal is on. Nothing was charged now.').waitFor();
    await p.getByText(/It renews automatically: ₹590/).waitFor();
    assert.ok((await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, 'fits a phone');
    await checked();
    await j.step('Cancelled, then turned on again without paying, on a phone');
    assert.equal(await paidOrders('view'), 1);
  } finally {
    await j.close();
  }
});
