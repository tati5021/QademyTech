/** Rate limits (NFR-003): suite UT-LIM. Which limit a request counts towards, who a visitor is, and counting without Redis. */
import assert from 'node:assert/strict';
import { tc } from '../scripts/tc.mjs';

const load = () => import('../../apps/api/dist/modules/limits/rate-limit.js');

tc('UT-LIM-01', async () => {
  const { rateLimitClass } = await load();
  const cases = {
    email: ['POST /api/auth/signup/code', 'POST /api/auth/password/forgot', 'POST /API/Auth/Password/Forgot/'],
    auth: ['POST /api/auth/login', 'POST /api/auth/LOGIN/', 'POST /api/auth/two-step', 'POST /api/auth/signup', 'POST /api/auth/password/reset'],
    write: ['POST /api/auth/logout', 'POST /api/cart/items', 'PUT /api/studio/drafts/1', 'DELETE /api/account', 'PATCH /api/account'],
    report: ['POST /api/client-errors'],
    read: ['GET /api/auth/me', 'GET /api/catalog/courses', 'GET /api/payments/orders', 'GET /api/studio/drafts/1', 'GET /api/nothing-here'],
    file: ['GET /api/media/videos/1/720p_001.ts', 'HEAD /api/media/avatars/a.webp', 'GET /api/learning/player/python/index.html', 'GET /api/studio/drafts/1/preview/index.html'],
    null: ['GET /api/health', 'POST /api/payments/webhooks/razorpay', 'POST /api/payouts/webhooks/razorpayx'],
  };
  for (const [want, requests] of Object.entries(cases)) for (const r of requests) assert.equal(String(rateLimitClass(...r.split(' '))), want, r);
});

tc('UT-LIM-02', async () => {
  const { visitorKey, trustedProxies, rateLimitsOn, waitText } = await load();
  assert.equal(visitorKey('203.0.113.7'), '203.0.113.7');
  assert.equal(visitorKey('::ffff:203.0.113.7'), '203.0.113.7', 'IPv4 written as IPv6');
  assert.equal(visitorKey('172.32.0.1'), '172.32.0.1', 'just outside the private range');
  // Every address of one IPv6 network is the same visitor, however it is written.
  for (const ip of ['2001:db8:1:2::1', '2001:DB8:1:2:ffff:1:2:3', '2001:0db8:0001:0002::']) assert.equal(visitorKey(ip), '2001:db8:1:2::/64', ip);
  assert.equal(visitorKey('2001:db8::1'), '2001:db8:0:0::/64');
  assert.notEqual(visitorKey('2001:db8:1:3::1'), visitorKey('2001:db8:1:2::1'));
  for (const ip of ['127.0.0.1', '::1', '::ffff:127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.9.9', '192.168.1.1', 'fd00::1', 'fe80::1%eth0', '', undefined, 'nonsense']) assert.equal(visitorKey(ip), null, String(ip));

  assert.equal(trustedProxies({}), 'loopback, linklocal, uniquelocal');
  assert.equal(trustedProxies({ TRUST_PROXY: ' 2 ' }), 2);
  assert.equal(trustedProxies({ TRUST_PROXY: 'loopback, 203.0.113.0/24' }), 'loopback, 203.0.113.0/24');
  assert.equal(rateLimitsOn({}), true);
  assert.equal(rateLimitsOn({ RATE_LIMIT: 'Off' }), false);
  assert.deepEqual([1, 60_000, 60_001, 900_000].map(waitText), ['1 minute', '1 minute', '2 minutes', '15 minutes']);
});

tc('UT-LIM-03', async () => {
  const { RATE_LIMITS, rateLimit } = await load();
  const { AttemptStore } = await import('../../apps/api/dist/modules/limits/attempt-store.js');
  const before = process.env.REDIS_URL;
  process.env.REDIS_URL = 'redis://127.0.0.1:1'; // nothing listens there
  const store = new AttemptStore();
  store.logger.warn = () => undefined;
  try {
    const first = await store.hit('a', 60);
    assert.equal(first.count, 1);
    assert.ok(first.resetMs > 0 && first.resetMs <= 60);
    assert.equal((await store.hit('a', 60)).count, 2);
    assert.equal((await store.hit('b', 60)).count, 1, 'each key has its own count');
    await store.undo('a');
    assert.equal((await store.hit('a', 60)).count, 2);
    await store.clear('a');
    assert.equal((await store.hit('a', 60)).count, 1);
    await new Promise((r) => setTimeout(r, 80));
    assert.equal((await store.hit('a', 60)).count, 1, 'a new window');

    // The limit itself: the last request allowed, then 429 with when to come back.
    const { max } = RATE_LIMITS.email;
    const middleware = rateLimit({ hit: async (key) => ({ count: key === 'email:203.0.113.7' ? max + 2 : max, resetMs: 90_000 }) });
    const send = async (ip) => {
      const out = { headers: {}, passed: false };
      const res = { setHeader: (k, v) => (out.headers[k] = v), status: (s) => ((out.status = s), { json: (b) => (out.body = b) }) };
      await middleware({ method: 'POST', path: '/api/auth/signup/code', ip }, res, () => (out.passed = true));
      return out;
    };
    assert.equal((await send('203.0.113.8')).passed, true);
    const refused = await send('203.0.113.7');
    assert.equal(refused.passed, false);
    assert.equal(refused.status, 429);
    assert.equal(refused.headers['Retry-After'], '90');
    assert.deepEqual(refused.body, { code: 'RATE_LIMITED', retryAfterSeconds: 90, message: 'Too many requests from your network. Try again in 2 minutes.' });
  } finally {
    store.onModuleDestroy();
    if (before === undefined) delete process.env.REDIS_URL;
    else process.env.REDIS_URL = before;
  }
});
