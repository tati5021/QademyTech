/**
 * Product statistics (NFR-015): suite API-STA. A second API sends to a made-up PostHog: only for people who allow
 * Statistics, only under a code, and everything that counts.
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before } from 'node:test';
import { SESSION_COOKIE } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { api, assertStackUp, cleanUp, getProof, makeFree, prisma, signupDetails, sleep, startApi, stopApis, uniqueEmail } from './helpers.mjs';

const FREE = 'c-essentials-1';
const PAID = 'python-essentials-1';
let base, posthog, restorePrices, sandbox;
const batches = [];

before(async () => {
  await assertStackUp();
  posthog = createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d)).on('end', () => {
      batches.push({ path: req.url, text: body, ...JSON.parse(body) });
      res.end('{}');
    });
  });
  await new Promise((done) => posthog.listen(0, done));
  base = await startApi(4096, { POSTHOG_KEY: 'phc_madeup', POSTHOG_HOST: `http://localhost:${posthog.address().port}` });
  sandbox = (await api('GET', '/payments/config', { base })).body.gateway === 'SANDBOX';
  restorePrices = await makeFree([FREE]);
});
after(async () => {
  await stopApis();
  posthog?.close();
  await restorePrices?.();
  await cleanUp();
  await prisma.$disconnect();
});

/** Signs up, enrols, finishes a page, and buys, having chosen these cookies. */
async function visit(tag, consent) {
  const email = uniqueEmail(tag);
  const cookies = consent ? { qademy_consent: consent } : {};
  const joined = await api('POST', '/auth/signup', { base, cookies, body: signupDetails(await getProof(email)) });
  assert.equal(joined.status, 201, JSON.stringify(joined.body));
  const send = (path, body) => api('POST', path, { base, body, cookies: { ...cookies, [SESSION_COOKIE]: joined.session.value } });
  assert.equal((await send('/learning/enrollments', { slug: FREE })).status, 200);
  assert.equal((await send('/learning/enrollments', { slug: FREE })).status, 200); // again: counted once
  const lecture = await prisma.lecture.findFirstOrThrow({ where: { sourceKey: { startsWith: `${FREE}/` }, quiz: null, assignment: null } });
  const pageId = lecture.sourceKey.split('/')[1];
  for (let i = 0; i < 2; i++) assert.equal((await send(`/learning/player/${FREE}/progress`, { pageId, complete: true })).status, 200);
  if (sandbox) {
    const { body } = await send('/payments/checkout', { slug: PAID });
    assert.equal((await send('/payments/sandbox/complete', { orderId: body.orderId, outcome: 'paid', method: 'upi', upiApp: 'phonepe' })).status, 200);
  }
  return { email, id: joined.body.user.id };
}

tc('API-STA-01', async () => {
  const yes = await visit('sta-yes', 'v2.statistics');
  const others = [await visit('sta-no', 'v2.partners.videos'), await visit('sta-none'), await visit('sta-old', 'v1.partners.videos')];
  await sleep(7000); // sent every 5 seconds
  const events = batches.flatMap((b) => b.batch);
  assert.deepEqual(events.map((e) => e.event), ['signed_up', 'enrolled', 'lecture_completed', ...(sandbox ? ['purchased', 'enrolled'] : [])]);
  assert.ok(batches.every((b) => b.path === '/batch/' && b.api_key === 'phc_madeup'));
  assert.equal(new Set(events.map((e) => e.distinct_id)).size, 1, 'one person');
  assert.match(events[0].distinct_id, /^[0-9a-f]{32}$/);
  assert.ok(events.every((e) => e.properties.$process_person_profile === false && e.properties.$geoip_disable === true));
  if (sandbox) {
    const { what, items, amount, currency } = events[3].properties;
    assert.deepEqual({ what, items, amount, currency }, { what: 'courses', items: 1, amount: 750, currency: 'INR' });
  }
  const sent = batches.map((b) => b.text).join();
  for (const who of [yes, ...others]) for (const secret of [who.id, who.email, 'Testbed']) assert.ok(!sent.includes(secret), secret);
});
