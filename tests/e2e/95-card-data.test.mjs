/**
 * Card data stays with Razorpay (NFR-006): suite API-CRD and UI-186. A second API runs with a made-up Razorpay beside it,
 * so the real checkout's path is taken: an order made at Razorpay, its window opened, its signed message, what is kept.
 */
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import { after, before } from 'node:test';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, prisma, startApi, stopApis } from './helpers.mjs';

const PAID = 'python-essentials-1';
const PRICE = 75000;
const SECRET = 'made-up-webhook-secret';
let base, buyer, razorpay;
const asked = [];
let made = 0;

before(async () => {
  await assertStackUp();
  razorpay = createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d)).on('end', () => {
      asked.push({ path: req.url, body });
      const { amount, currency } = JSON.parse(body || '{}');
      res.setHeader('content-type', 'application/json').end(JSON.stringify({ id: `order_TbCard${Date.now()}${made++}`, amount, currency, status: 'created' }));
    });
  });
  await new Promise((done) => razorpay.listen(0, done));
  base = await startApi(4095, { PAYMENTS_GATEWAY: 'razorpay', RAZORPAY_KEY_ID: 'rzp_test_madeup', RAZORPAY_KEY_SECRET: 'madeup', RAZORPAY_WEBHOOK_SECRET: SECRET, RAZORPAY_API_URL: `http://localhost:${razorpay.address().port}` });
  buyer = await createAccount('card');
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await stopApis();
  razorpay?.close();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-CRD-01', async () => {
  const started = await api('POST', '/payments/checkout', { session: buyer.session, body: { slug: PAID }, base });
  assert.equal(started.status, 200, JSON.stringify(started.body));
  assert.equal(started.body.gateway, 'RAZORPAY');
  // A browser that sends a card anyway is refused, not listened to.
  const card = { number: '4111111111111111', cvv: '737', expiry: '12/29' };
  assert.equal((await api('POST', '/payments/verify', { session: buyer.session, base, body: { orderId: started.body.orderId, razorpayOrderId: 'order_x', razorpayPaymentId: 'pay_x', razorpaySignature: 'ab', card } })).status, 400);

  // Everything Razorpay tells about a card payment, and more than it does.
  const event = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: {
      id: `pay_TbCard${Date.now()}`, order_id: started.body.razorpay.orderId, amount: PRICE, currency: 'INR', status: 'captured', method: 'card', vpa: 'someone@okbank', contact: '+919999912345', token_id: 'token_TbSecret',
      card: { id: 'card_TbSecret', name: 'TB CARDHOLDER', network: 'Visa', type: 'credit', last4: '1111', issuer: 'HDFC', iin: '411111', number: card.number, cvv: card.cvv, expiry_month: 12, expiry_year: 2029 },
    } } },
  });
  const res = await fetch(`${base}/payments/webhooks/razorpay`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-razorpay-signature': createHmac('sha256', SECRET).update(event).digest('hex') }, body: event });
  assert.equal(res.status, 200);

  const order = await prisma.order.findUniqueOrThrow({ where: { id: started.body.orderId }, include: { items: true } });
  assert.deepEqual([order.status, order.paymentMethod, order.paymentDetail], ['PAID', 'card', 'Visa credit card ending 1111']);
  const kept = JSON.stringify([order, await prisma.notification.findMany({ where: { userId: order.userId } }), await prisma.auditLog.findMany({ where: { targetId: order.id } })]);
  for (const secret of ['411111', '737', 'CARDHOLDER', 'card_Tb', 'token_Tb', 'okbank', '99999', '2029']) assert.ok(!kept.includes(secret), secret);
  // Nor is anything about the card sent on: Razorpay is only asked for an order.
  assert.deepEqual(asked.map((a) => a.path), ['/v1/orders']);
});

tc('API-CRD-02', async () => {
  // No column of the database is for card details.
  const columns = await prisma.$queryRaw`SELECT table_name || '.' || column_name AS name FROM information_schema.columns WHERE table_schema = 'public'`;
  assert.ok(columns.length > 300);
  const bad = columns.map((c) => c.name).filter((n) => /cvv|cvc|card_?(number|no|holder|expir)|expiry_?(month|year)|cardnum|\bpan_?number\b.*card/i.test(n));
  assert.deepEqual(bad, []);
});

tc('UI-186', async () => {
  const other = await createAccount('card-ui');
  const j = await journey('UI-186', { session: other.session });
  const { page } = j;
  // The page's own address, answered by the API that has Razorpay on.
  await page.route('**/api/payments/checkout', async (r) => {
    const res = await api('POST', '/payments/checkout', { session: other.session, body: r.request().postDataJSON(), base });
    await r.fulfill({ status: res.status, json: res.body, headers: { 'access-control-allow-origin': new URL(page.url()).origin, 'access-control-allow-credentials': 'true' } });
  });
  const scripts = [];
  await page.route('https://checkout.razorpay.com/**', (r) => {
    scripts.push(r.request().url());
    // Stands in for Razorpay's script: keeps what it was given, and opens its frame.
    return r.fulfill({ contentType: 'text/javascript', body: `window.Razorpay = function (o) { window.__given = JSON.parse(JSON.stringify(o)); this.on = () => {}; this.open = () => { const f = document.createElement('iframe'); f.title = 'Razorpay Checkout'; f.src = 'https://api.razorpay.com/v1/checkout/public'; f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9999;background:#fff'; document.body.append(f); }; };` });
  });
  await page.route('https://api.razorpay.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Razorpay</title><h1>Razorpay takes the card here</h1><label>Card number <input autocomplete="cc-number"></label>' }));
  /** Fields for a card in Qademy's own page; the frame of another site isn't part of it. */
  const cardFields = () => page.evaluate(() => [...document.querySelectorAll('input, select, textarea')].filter((e) => /cc-|card.?(no|num)|cvv|cvc|expiry/i.test([e.autocomplete, e.name, e.id, e.placeholder, e.getAttribute('aria-label'), ...[...(e.labels ?? [])].map((l) => l.textContent)].join(' '))).length);
  try {
    for (const path of ['/cart', '/purchases', '/subscription', '/account']) {
      await j.go(path);
      assert.equal(await cardFields(), 0, path);
    }
    await j.go(`/courses/${PAID}`);
    await page.getByRole('button', { name: 'Buy for ₹750' }).click();
    const frame = page.frameLocator('iframe[title="Razorpay Checkout"]');
    await frame.getByRole('heading').waitFor();
    await settle(page);
    assert.equal(await cardFields(), 0);
    assert.deepEqual(scripts, ['https://checkout.razorpay.com/v1/checkout.js']);
    const given = await page.evaluate(() => window.__given);
    assert.deepEqual(Object.keys(given).sort(), ['amount', 'currency', 'description', 'key', 'modal', 'name', 'order_id', 'prefill', 'theme']);
    assert.ok(!/secret/i.test(JSON.stringify(given)));
    // Qademy's page can't look into the window where the card is typed.
    assert.equal(await page.evaluate(() => document.querySelector('iframe[title="Razorpay Checkout"]').contentDocument), null);
    await j.step('Buy: Razorpay’s own window takes the card; Qademy’s page has no field for it and can’t see in');
  } finally {
    await j.close();
  }
});
