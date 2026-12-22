/**
 * Rate limits and the log-in lockout (NFR-003, NFR-009): suite API-LIM. This computer's own address has no limit, so the
 * tests send X-Forwarded-For, as a proxy would, with made-up addresses that are new in every run.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import IORedis from 'ioredis';
import { tc } from '../scripts/tc.mjs';
import { API, assertStackUp, cleanUp, createAccount, newPassword, prisma, resetTokenFrom, sha256, sleep, uniqueEmail, waitForMail, WEB } from './helpers.mjs';

const redis = new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379');
const started = [];
const networks = [];
const emails = [];

/** An IPv6 network nobody else uses: `ip` is one address in it, `key` how it is counted. */
function visitor() {
  const net = `2001:db8:${(randomBytes(2).readUInt16BE() | 0x1000).toString(16)}:${(randomBytes(2).readUInt16BE() | 0x1000).toString(16)}`;
  networks.push(net);
  return { ip: `${net}::1`, other: `${net}::2`, key: `${net}::/64` };
}
const lockEmail = (tag) => {
  const email = uniqueEmail(tag);
  emails.push(email);
  return email;
};

async function send(method, path, { ip, body, base = API } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(ip ? { 'x-forwarded-for': ip } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, headers: res.headers, body: await res.json().catch(() => null) };
}
const tryLogin = (email, password, options) => send('POST', '/auth/login', { ...options, body: { email, password } });

/** Another API process, on its own port. */
async function startApi(port, env = {}) {
  const cwd = fileURLToPath(new URL('../../apps/api/', import.meta.url));
  const child = spawn(process.execPath, ['dist/main.js'], { cwd, env: { ...process.env, ...env, API_PORT: String(port) }, stdio: 'ignore' });
  started.push(child);
  const base = `http://localhost:${port}/api`;
  for (const until = Date.now() + 60_000; ; await sleep(300)) {
    if (await fetch(`${base}/health`).then((r) => r.ok, () => false)) return { base, stop: () => stop(child) };
    if (child.exitCode !== null || Date.now() > until) throw new Error(`A second API did not start on port ${port}.`);
  }
}
const stop = (child) =>
  new Promise((done) => {
    if (child.exitCode !== null || child.signalCode) return done();
    child.once('exit', done);
    child.kill();
  });

before(assertStackUp);
after(async () => {
  await Promise.all(started.map(stop));
  const keys = [
    ...networks.flatMap((n) => ['email', 'auth', 'write', 'read', 'file', 'login:address'].map((k) => `qademy:limit:${k}:${n}::/64`)),
    ...emails.map((e) => `qademy:limit:login:email:${sha256(e)}`),
  ];
  if (keys.length) await redis.del(...keys);
  redis.disconnect();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-LIM-01', async () => {
  const me = visitor();
  // A form that isn't filled in right counts too, and sends no email.
  const ask = (ip) => send('POST', '/auth/password/forgot', { ip, body: { email: 'not-an-email' } });
  const first = await Promise.all(Array.from({ length: 100 }, (_, i) => ask(i % 2 ? me.ip : me.other)));
  assert.deepEqual([...new Set(first.map((r) => r.status))], [400], 'the first 100 are answered');
  const refused = await ask(me.ip);
  assert.equal(refused.status, 429);
  assert.equal(refused.body.code, 'RATE_LIMITED');
  assert.match(refused.body.message, /^Too many requests from your network\. Try again in 1[45] minutes\.$/);
  assert.equal(refused.headers.get('retry-after'), String(refused.body.retryAfterSeconds));
  assert.ok(refused.body.retryAfterSeconds > 0 && refused.body.retryAfterSeconds <= 900);

  // A visitor who writes other addresses in front of the one the proxy added is still the same visitor.
  assert.equal((await ask(`198.51.100.9, ${me.ip}`)).status, 429);
  // Others, and this visitor's other requests, go on.
  assert.equal((await ask(visitor().ip)).status, 400);
  assert.equal((await send('GET', '/catalog/currencies', { ip: me.ip })).status, 200);
});

tc('API-LIM-02', async () => {
  const me = visitor();
  // As if they had just reached every limit.
  for (const [kind, max] of Object.entries({ auth: 120, write: 600, read: 3000, file: 6000 })) await redis.set(`qademy:limit:${kind}:${me.key}`, max, 'PX', 60_000);
  assert.equal((await send('POST', '/auth/login', { ip: me.ip, body: {} })).status, 429);
  assert.equal((await send('POST', '/cart/items', { ip: me.ip, body: {} })).status, 429);
  assert.equal((await send('GET', '/media/avatars/none.webp', { ip: me.ip })).status, 429);
  const read = await fetch(`${API}/catalog/currencies`, { headers: { 'x-forwarded-for': me.ip, origin: WEB } });
  assert.equal(read.status, 429);
  assert.equal(read.headers.get('access-control-allow-origin'), WEB, 'the site’s pages can read why');
  // Never limited: health checks and payment events (this one is refused for its signature).
  assert.equal((await send('GET', '/health', { ip: me.ip })).status, 200);
  assert.notEqual((await send('POST', '/payments/webhooks/razorpay', { ip: me.ip, body: {} })).status, 429);
  // Nor is our own network, such as the web server.
  assert.equal((await send('GET', '/catalog/currencies')).status, 200);
});

tc('API-LIM-03', async () => {
  const me = visitor();
  // The web server asks for the page's data on the visitor's behalf.
  const res = await fetch(`${WEB}/courses`, { headers: { 'x-forwarded-for': me.ip } });
  assert.equal(res.status, 200);
  await res.text();
  assert.ok(Number(await redis.get(`qademy:limit:read:${me.key}`)) > 0, 'counted for the visitor');
});

tc('API-LIM-04', async () => {
  const email = lockEmail('lim-shared');
  const second = await startApi(4011);
  for (let i = 0; i < 5; i++) assert.equal((await tryLogin(email, 'Wrong#123', { base: i % 2 ? API : second.base })).status, 401, `failure ${i + 1}`);
  for (const base of [API, second.base]) assert.equal((await tryLogin(email, 'Wrong#123', { base })).status, 429);
  await second.stop();
  const again = await startApi(4011);
  const locked = await tryLogin(email, 'Wrong#123', { base: again.base });
  assert.equal(locked.status, 429, 'still locked after a restart');
  assert.equal(locked.body.code, 'TOO_MANY_ATTEMPTS');
  await again.stop();

  const key = `qademy:limit:login:email:${sha256(email)}`;
  assert.ok((await redis.pttl(key)) > 0, 'the count ends by itself');
  assert.deepEqual(await redis.keys(`*${email}*`), [], 'no email address is kept in Redis');
});

tc('API-LIM-05', async () => {
  const email = lockEmail('lim-burst');
  const burst = await Promise.all(Array.from({ length: 20 }, () => tryLogin(email, 'Wrong#123')));
  assert.equal(burst.filter((r) => r.status === 401).length, 5, 'five are checked');
  assert.equal(burst.filter((r) => r.status === 429).length, 15);

  // One address trying many emails: 100 failures, then it is refused, whichever email it tries.
  const me = visitor();
  const account = await createAccount('lim-address');
  await redis.set(`qademy:limit:login:address:${me.key}`, 98, 'PX', 900_000);
  assert.equal((await tryLogin(account.email, account.password, { ip: me.ip })).status, 200);
  assert.equal(await redis.get(`qademy:limit:login:address:${me.key}`), '98', 'a right password doesn’t count');
  for (let i = 0; i < 2; i++) assert.equal((await tryLogin(lockEmail('lim-spray'), 'Wrong#123', { ip: me.other })).status, 401);
  const refused = await tryLogin(account.email, account.password, { ip: me.ip });
  assert.equal(refused.status, 429);
  assert.equal(refused.body.code, 'TOO_MANY_ATTEMPTS');
  assert.match(refused.body.message, /^Too many failed attempts from your network\. Try again in 1[45] minutes\.$/);
  assert.equal((await tryLogin(account.email, account.password, { ip: visitor().ip })).status, 200, 'the owner still gets in from elsewhere');
});

tc('API-LIM-06', async () => {
  const account = await createAccount('lim-reset');
  emails.push(account.email);
  for (let i = 0; i < 5; i++) await tryLogin(account.email, 'Wrong#123');
  assert.equal((await tryLogin(account.email, account.password)).status, 429, 'locked, also for the right password');
  await send('POST', '/auth/password/forgot', { body: { email: account.email } });
  const [mail] = await waitForMail(account.email, { subject: 'Reset' });
  const password = newPassword();
  assert.equal((await send('POST', '/auth/password/reset', { body: { token: resetTokenFrom(mail), password } })).status, 200);
  assert.equal((await tryLogin(account.email, password)).status, 200, 'the new password works at once');
});

tc('API-LIM-07', async () => {
  const alone = await startApi(4012, { REDIS_URL: 'redis://127.0.0.1:1' });
  const email = uniqueEmail('lim-alone');
  const t0 = performance.now();
  assert.equal((await send('GET', '/catalog/currencies', { ip: visitor().ip, base: alone.base })).status, 200, 'pages still work');
  for (let i = 0; i < 5; i++) assert.equal((await tryLogin(email, 'Wrong#123', { base: alone.base })).status, 401);
  assert.equal((await tryLogin(email, 'Wrong#123', { base: alone.base })).status, 429, 'and the lockout is still on');
  assert.ok(performance.now() - t0 < 10_000, 'nothing waits for Redis');
  await alone.stop();
});
