import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { SESSION_COOKIE } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { WEB, api, assertStackUp, cleanUp, createAccount, inbox, makeFree, page, prisma, waitForMail } from './helpers.mjs';

/**
 * Checkout through the local test checkout (sandbox), which the API uses when no Razorpay keys are set.
 * With Razorpay keys in .env the sandbox is off, and the cases that need it are skipped.
 */
const PAID = 'python-essentials-1'; // ₹750
const FREE = 'c-essentials-1'; // made free while this file runs
let restorePrices;
const PRICE = 75000;

let buyer;
let other;
let sandbox = false;
let paidOrder; // the order API-PAY-04 pays
let failedOrderId;

before(async () => {
  await assertStackUp();
  sandbox = (await api('GET', '/payments/config')).body.gateway === 'SANDBOX';
  restorePrices = await makeFree([FREE]);
  buyer = await createAccount('pay');
  other = await createAccount('pay2');
});
after(async () => {
  await restorePrices?.();
  await cleanUp(); // deletes the test accounts' orders and enrolments, and fixes the learner counts
  await prisma.$disconnect();
});

const needsSandbox = (t) => {
  if (!sandbox) t.skip('Razorpay keys are set, so the test checkout is off');
  return !sandbox;
};
const checkout = (slug, session = buyer.session) => api('POST', '/payments/checkout', { session, body: { slug } });
const complete = (orderId, outcome, session = buyer.session) => api('POST', '/payments/sandbox/complete', { session, body: { orderId, outcome, method: 'upi', upiApp: 'phonepe' } });
const userId = (acct) => prisma.user.findUniqueOrThrow({ where: { email: acct.email } }).then((u) => u.id);
const course = (slug) => prisma.course.findUniqueOrThrow({ where: { slug } });
const enrolled = async (acct, slug) => (await prisma.enrollment.count({ where: { userId: await userId(acct), course: { slug } } })) > 0;
const orderCount = async (acct) => prisma.order.count({ where: { userId: await userId(acct) } });
const textOf = (html) => html.replace(/<!--[\s\S]*?-->/g, '').replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');

tc('API-PAY-01', async () => {
  const cases = [
    [{ slug: PAID }, undefined, 401, 'NOT_SIGNED_IN'],
    [{ slug: 'no-such-course' }, buyer.session, 404, 'COURSE_NOT_FOUND'],
    [{ slug: FREE }, buyer.session, 400, 'FREE_COURSE'],
    [{ slug: '../Bad Slug' }, buyer.session, 400, undefined],
  ];
  for (const [body, session, status, code] of cases) {
    const res = await api('POST', '/payments/checkout', { session, body });
    assert.equal(res.status, status, JSON.stringify(body));
    if (code) assert.equal(res.body.code, code);
  }
  assert.equal(await orderCount(buyer), 0);
});

tc('API-PAY-02', async (t) => {
  if (needsSandbox(t)) return;
  const first = await checkout(PAID);
  assert.equal(first.status, 200);
  assert.equal(first.body.gateway, 'SANDBOX');
  assert.equal(first.body.amountMinor, PRICE);
  assert.equal(first.body.currency, 'INR');
  assert.deepEqual(first.body.courses, [{ slug: PAID, title: 'Python Essentials 1', priceMinor: PRICE, discountMinor: 0, by: null, seats: null }]);
  assert.equal(first.body.coupon, null);
  assert.equal(first.body.prefill.email, buyer.email);
  const again = await checkout(PAID);
  assert.equal(again.body.orderId, first.body.orderId, 'the open order is reused');

  const order = await prisma.order.findUniqueOrThrow({ where: { id: first.body.orderId }, include: { items: true } });
  assert.equal(order.status, 'PENDING');
  assert.equal(order.totalMinor, PRICE);
  assert.equal(order.subtotalMinor, PRICE);
  assert.equal(order.items.length, 1);
  assert.equal(order.items[0].courseId, (await course(PAID)).id);
  assert.equal(order.items[0].priceMinor, PRICE);
  assert.equal(await orderCount(buyer), 1);
  assert.equal(await enrolled(buyer, PAID), false);
  failedOrderId = order.id;
});

tc('API-PAY-03', async (t) => {
  if (needsSandbox(t)) return;
  const res = await complete(failedOrderId, 'failed');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'FAILED');
  assert.equal(res.body.invoiceNumber, null);
  assert.equal(await enrolled(buyer, PAID), false);
  const next = await checkout(PAID);
  assert.notEqual(next.body.orderId, failedOrderId, 'a new order after a failed payment');
  paidOrder = next.body;
});

tc('API-PAY-04', async (t) => {
  if (needsSandbox(t)) return;
  const countBefore = (await course(PAID)).enrollmentCount;
  const res = await complete(paidOrder.orderId, 'paid');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'PAID');
  assert.deepEqual(res.body.courses, [{ slug: PAID, title: 'Python Essentials 1' }]);
  assert.match(res.body.invoiceNumber, /^QAD-\d{8}-[A-Z0-9]{8}$/);
  paidOrder.invoiceNumber = res.body.invoiceNumber;

  const order = await prisma.order.findUniqueOrThrow({ where: { id: paidOrder.orderId } });
  assert.ok(order.paidAt);
  assert.match(order.gatewayPaymentRef, /^sandbox_pay_/);
  assert.equal(order.paymentMethod, 'upi');
  assert.equal(order.paymentDetail, 'UPI (PhonePe)');
  assert.equal((await course(PAID)).enrollmentCount, countBefore + 1);
  const state = await api('GET', `/learning/courses/${PAID}/state`, { session: buyer.session });
  assert.equal(state.body.enrolled, true);

  const content = await fetch(`${WEB}/learn-player/${PAID}/content.js`, { headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(buyer.session)}` } }).then((r) => r.text());
  const site = {};
  new Function('window', content)(site);
  assert.deepEqual(site.QADEMY_SITE.locked, [], 'the whole course is open');

  const [mail] = await waitForMail(buyer.email, { subject: 'receipt' });
  assert.match(mail.subject, /Your Qademy receipt for Python Essentials 1/);
  assert.ok(mail.text.includes(paidOrder.invoiceNumber), 'the receipt number');
  assert.ok(mail.text.includes('₹750'), 'the amount');
  assert.ok(mail.text.includes(`/learn/${PAID}`), 'a link to the course');
  assert.ok(mail.text.includes('Paid with: UPI (PhonePe)'), 'how it was paid');
});

tc('API-PAY-05', async (t) => {
  if (needsSandbox(t)) return;
  const countBefore = (await course(PAID)).enrollmentCount;
  const again = await complete(paidOrder.orderId, 'paid');
  assert.equal(again.body.status, 'PAID');
  assert.equal(again.body.invoiceNumber, paidOrder.invoiceNumber);
  const failedAfter = await complete(paidOrder.orderId, 'failed');
  assert.equal(failedAfter.body.status, 'PAID', 'a paid order cannot be marked failed');
  assert.equal((await course(PAID)).enrollmentCount, countBefore);
  assert.equal(await prisma.enrollment.count({ where: { userId: await userId(buyer), course: { slug: PAID } } }), 1);
  await new Promise((r) => setTimeout(r, 1500)); // give a second receipt time to arrive, if one was wrongly sent
  assert.equal((await inbox(buyer.email, 'receipt')).length, 1, 'one receipt');
  const twice = await checkout(PAID);
  assert.equal(twice.status, 409);
  assert.equal(twice.body.code, 'ALREADY_ENROLLED');
});

tc('API-PAY-06', async (t) => {
  if (needsSandbox(t)) return;
  const pending = (await checkout(PAID, other.session)).body; // the other learner's own open order
  const mine = await complete(pending.orderId, 'paid', buyer.session);
  assert.equal(mine.status, 404, 'someone else’s order');
  assert.equal(mine.body.code, 'ORDER_NOT_FOUND');

  const verify = (body) => api('POST', '/payments/verify', { session: other.session, body });
  const sig = 'a'.repeat(64);
  const forged = await verify({ orderId: pending.orderId, razorpayOrderId: 'order_Fake123', razorpayPaymentId: 'pay_Fake456', razorpaySignature: sig });
  assert.equal(forged.status, 400);
  assert.equal(forged.body.code, 'PAYMENT_NOT_VERIFIED');
  assert.equal((await verify({ orderId: pending.orderId, razorpayOrderId: 'x', razorpayPaymentId: 'y', razorpaySignature: 'z' })).status, 400);

  for (const headers of [{}, { 'x-razorpay-signature': sig }]) {
    const res = await fetch(`${process.env.TEST_API_URL ?? 'http://localhost:4000/api'}/payments/webhooks/razorpay`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_Fake456', order_id: `sandbox_${pending.orderId}`, amount: PRICE } } } }),
    });
    assert.ok([400, 503].includes(res.status), `webhook refused (${res.status})`);
  }
  assert.equal((await prisma.order.findUniqueOrThrow({ where: { id: pending.orderId } })).status, 'PENDING');
  assert.equal(await enrolled(other, PAID), false);
});

tc('API-PAY-07', async (t) => {
  if (needsSandbox(t)) return;
  const { status, body } = await api('GET', '/payments/orders', { session: buyer.session });
  assert.equal(status, 200);
  assert.deepEqual(body.map((o) => o.status), ['PAID', 'FAILED'], 'newest first');
  assert.equal(body[0].id, paidOrder.orderId);
  assert.equal(body[0].invoiceNumber, paidOrder.invoiceNumber);
  assert.equal(body[0].totalMinor, PRICE);
  assert.deepEqual(body[0].items, [{ slug: PAID, title: 'Python Essentials 1', priceMinor: PRICE, discountMinor: 0, by: null, seats: null }]);
  assert.equal(body[0].coupon, null);
  const others = (await api('GET', '/payments/orders', { session: other.session })).body;
  assert.ok(others.every((o) => o.id !== paidOrder.orderId && o.id !== failedOrderId), 'not another learner’s orders');
  assert.equal((await api('GET', '/payments/orders')).status, 401);
});

tc('API-PAY-08', async () => {
  const res = await api('POST', '/learning/enrollments', { session: other.session, body: { slug: PAID } });
  assert.equal(res.status, 402);
  assert.equal(res.body.code, 'PAYMENT_REQUIRED');
  assert.equal(await enrolled(other, PAID), false);
});

tc('API-PAY-09', async (t) => {
  if (needsSandbox(t)) return;
  const courses = await prisma.course.findMany({
    where: { status: 'PUBLISHED', priceMinor: { gt: 0 }, slug: { not: PAID } },
    orderBy: { slug: 'asc' },
    take: 3,
    select: { slug: true },
  });
  assert.equal(courses.length, 3, 'three more paid courses');
  const ways = [
    [{ method: 'upi', upiApp: 'google_pay' }, 'upi', 'UPI (Google Pay)'],
    [{ method: 'card', cardType: 'debit' }, 'card', 'Debit card'],
    [{ method: 'netbanking', bank: 'HDFC' }, 'netbanking', 'Net banking (HDFC Bank)'],
  ];
  const bad = [{}, { method: 'cash' }, { method: 'upi', upiApp: 'not-an-app' }, { method: 'card' }, { method: 'netbanking', bank: 'NOPE' }];
  for (const [i, [how, method, detail]] of ways.entries()) {
    const { orderId } = (await checkout(courses[i].slug, other.session)).body;
    if (i === 0) {
      for (const body of bad) {
        const res = await api('POST', '/payments/sandbox/complete', { session: other.session, body: { orderId, outcome: 'paid', ...body } });
        assert.equal(res.status, 400, JSON.stringify(body));
      }
      assert.equal((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status, 'PENDING', 'a refused payment changes nothing');
    }
    const res = await api('POST', '/payments/sandbox/complete', { session: other.session, body: { orderId, outcome: 'paid', ...how } });
    assert.equal(res.body.status, 'PAID', JSON.stringify(how));
    const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    assert.equal(order.paymentMethod, method);
    assert.equal(order.paymentDetail, detail);
  }
  const listed = (await api('GET', '/payments/orders', { session: other.session })).body.filter((o) => o.status === 'PAID').map((o) => o.paymentDetail);
  assert.deepEqual(listed.sort(), ways.map((w) => w[2]).sort(), 'the purchase history shows how each was paid');
});

tc('WEB-17', async () => {
  const guest = textOf((await page(`/courses/${PAID}`)).html);
  const learner = await page(`/courses/${PAID}`, { session: other.session });
  const gateway = (await api('GET', '/payments/config')).body.gateway;
  if (gateway) {
    assert.ok(guest.includes('Log in to buy for ₹750') && guest.includes('Add to cart'));
    assert.ok((await page(`/courses/${PAID}`)).html.includes(`href="/login?next=${encodeURIComponent(`/courses/${PAID}`)}"`));
    assert.match(learner.html, /<button type="button"(?![^>]* disabled="")[^>]*>Buy for (?:<!-- -->)?₹750<\/button>/, 'an enabled Buy button');
    assert.match(learner.html, /<button type="button"[^>]*>Add to cart<\/button>/);
    assert.ok(textOf(learner.html).includes(gateway === 'SANDBOX' ? 'Test mode: no real payment is taken' : 'through Razorpay'));
  } else {
    assert.ok(textOf(learner.html).includes('Payments are not available right now'));
  }
});

tc('WEB-18', async (t) => {
  if (needsSandbox(t)) return;
  const mine = await page('/purchases', { session: buyer.session });
  assert.equal(mine.status, 200);
  const text = textOf(mine.html);
  for (const s of ['Python Essentials 1', '₹750', paidOrder.invoiceNumber, 'Paid', 'Payment failed', 'Paid with', 'UPI (PhonePe)']) assert.ok(text.includes(s), s);
  const guest = await page('/purchases');
  assert.ok([307, 308].includes(guest.status));
  assert.equal(guest.location, '/login?next=/purchases');
});
