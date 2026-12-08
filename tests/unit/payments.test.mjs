import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
// The API's compiled payment helpers (built by npm run build, which CI runs before the tests).
import { checkoutGateway, isValidPaymentSignature, isValidWebhookSignature } from '../../apps/api/dist/modules/commerce/razorpay.js';
import { tc } from '../scripts/tc.mjs';

// Made-up values for these tests; they are not real Razorpay keys.
const SECRET = 'test_secret_for_unit_tests';
const sign = (data, secret = SECRET) => createHmac('sha256', secret).update(data).digest('hex');
const flip = (s, i = s.length - 1) => s.slice(0, i) + (s[i] === 'a' ? 'b' : 'a') + s.slice(i + 1);

tc('UT-PAY-01', () => {
  const order = 'order_TestOrder123';
  const payment = 'pay_TestPayment456';
  const good = sign(`${order}|${payment}`);
  assert.equal(isValidPaymentSignature(order, payment, good, SECRET), true);
  assert.equal(isValidPaymentSignature(order, payment, good.toUpperCase(), SECRET), true, 'hex in either case');
  assert.equal(isValidPaymentSignature(flip(order), payment, good, SECRET), false, 'another order');
  assert.equal(isValidPaymentSignature(order, flip(payment), good, SECRET), false, 'another payment');
  assert.equal(isValidPaymentSignature(order, payment, flip(good), SECRET), false, 'a changed signature');
  assert.equal(isValidPaymentSignature(order, payment, good, flip(SECRET)), false, 'another secret');
  assert.equal(isValidPaymentSignature(order, payment, good.slice(2), SECRET), false, 'too short');
  assert.equal(isValidPaymentSignature(order, payment, 'z'.repeat(64), SECRET), false, 'not hex');
  assert.equal(isValidPaymentSignature(order, payment, '', SECRET), false, 'empty');

  const body = Buffer.from(JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: payment, order_id: order, amount: 75000 } } } }));
  const hook = sign(body);
  assert.equal(isValidWebhookSignature(body, hook, SECRET), true);
  assert.equal(isValidWebhookSignature(body.toString('utf8'), hook, SECRET), true, 'string body');
  assert.equal(isValidWebhookSignature(Buffer.from(body.toString('utf8').replace('75000', '75001')), hook, SECRET), false, 'a changed body');
  assert.equal(isValidWebhookSignature(body, flip(hook), SECRET), false, 'a changed signature');
  assert.equal(isValidWebhookSignature(body, hook, flip(SECRET)), false, 'another secret');
});

tc('UT-PAY-02', () => {
  const keys = { RAZORPAY_KEY_ID: 'rzp_test_x', RAZORPAY_KEY_SECRET: 'y' };
  const cases = [
    [{ ...keys }, 'RAZORPAY'],
    [{ ...keys, NODE_ENV: 'production' }, 'RAZORPAY'],
    [{}, 'SANDBOX'],
    [{ NODE_ENV: 'development' }, 'SANDBOX'],
    [{ NODE_ENV: 'production' }, null],
    [{ NODE_ENV: 'production', PAYMENTS_GATEWAY: 'sandbox' }, null],
    [{ ...keys, PAYMENTS_GATEWAY: 'sandbox' }, 'SANDBOX'],
    [{ PAYMENTS_GATEWAY: 'razorpay' }, null],
    [{ RAZORPAY_KEY_ID: 'rzp_test_x' }, 'SANDBOX'],
    [{ ...keys, PAYMENTS_GATEWAY: 'off' }, null],
    [{ PAYMENTS_GATEWAY: ' Razorpay ', ...keys }, 'RAZORPAY'],
  ];
  for (const [env, expected] of cases) assert.equal(checkoutGateway(env), expected, JSON.stringify(env));
});
