/**
 * The affiliate program (FR-PAY-011): API-AFF-01 to API-AFF-07, UI-145.
 *
 * Pays through the local test checkout (those cases skip when Razorpay keys are set). The courses TB Aff … (tb-aff-…)
 * and everyone here are made for the tests and removed afterwards. The payout run is for May 2018, with sales written
 * to the database in that month, so nobody else is paid. The program's rules are put back as they were.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { AFFILIATE_TERMS_VERSION } from '@qademy/shared';
import { TEST_FINANCE, TEST_MODERATOR, TEST_SUPER_ADMIN, TEST_SUPPORT } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { cleanUpAffiliateClicks } from '../../apps/worker/dist/jobs/housekeeping.js';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { API, api, assertStackUp, cleanUp, createAccount, login, prisma, waitForMail, WEB } from './helpers.mjs';

const MONTH = '2018-05';
const DAY = 86_400_000;
const BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0';
const started = new Date();
const slug = (n) => `tb-aff-${n}`;
const s = {};
const people = {};
const course = {};
let sandbox = false;
let rulesBefore = null;

const call = (who, method, path, body, ref) => api(method, path, { session: who ? s[who] : undefined, body, cookies: ref ? { qademy_ref: ref } : {} });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const refused = async (status, code, ...args) => {
  const res = await call(...args);
  assert.deepEqual([res.status, res.body.code], [status, code], `${args[0]} ${args[1]} ${args[2]}`);
  return res.body;
};
const TERMS = { acceptTerms: true, termsVersion: AFFILIATE_TERMS_VERSION };
const RULES = { commissionPct: 10, windowDays: 30, tdsBasisPoints: 200 };
const setRules = (more = {}) => ok('finance', 'PUT', '/admin/affiliates/settings', { ...RULES, ...more });
const suspend = (who, suspended, reason) => ok('finance', 'PUT', `/admin/affiliates/${people[who].id}/suspended`, { suspended, ...(reason ? { reason } : {}) });
/** Open a link on the site as a browser does: where it leads, and the cookie it leaves. */
const visit = async (path, headers = {}, consent = 'v1.partners') => {
  const res = await fetch(`${WEB}/r/${path}`, { redirect: 'manual', headers: { 'user-agent': BROWSER, ...(consent ? { cookie: `qademy_consent=${consent}` } : {}), ...headers } });
  const cookie = res.headers.getSetCookie().find((c) => c.startsWith('qademy_ref='));
  return { status: res.status, to: res.headers.get('location'), headers: res.headers, cookie, ref: cookie && /^qademy_ref=([^;]+)/.exec(cookie)[1] };
};
const follow = async (who) => (await visit(`${people[who].code}/courses/${slug('ann')}`)).ref;
const newBuyer = async () => {
  const a = await createAccount('aff-buyer');
  s.buyer = a.session;
  return a;
};
const buy = (who, n, ref, coupon) => ok(who, 'POST', '/payments/checkout', { slug: slug(n), ...(coupon ? { coupon } : {}) }, ref);
const pay = async (who, { orderId }) => {
  assert.equal((await ok(who, 'POST', '/payments/sandbox/complete', { orderId, outcome: 'paid', method: 'upi', upiApp: 'phonepe' })).status, 'PAID');
  return prisma.orderItem.findMany({ where: { orderId }, orderBy: { course: { slug: 'asc' } } });
};
/** [affiliate, kind of sale, instructor's %, commission %], with the four parts checked against the price. */
const split = (i) => {
  assert.equal(i.taxMinor + i.instructorShareMinor + i.commissionMinor + i.platformShareMinor, i.priceMinor, 'the parts add up to the price');
  assert.equal(i.commissionMinor, Math.round(((i.priceMinor - i.taxMinor) * (i.commissionPct ?? 0)) / 100));
  return [Object.keys(people).find((k) => people[k].id === i.affiliateId) ?? null, i.saleKind, i.sharePct, i.commissionPct];
};
const NONE = [null, 'STANDARD', 33, null];
const needsSandbox = (t) => {
  if (!sandbox) t.skip('Razorpay keys are set, so the test checkout is off');
  return !sandbox;
};

const removeAll = async () => {
  await prisma.order.deleteMany({ where: { items: { some: { course: { slug: { startsWith: 'tb-aff-' } } } } } });
  await prisma.payout.deleteMany({ where: { OR: [{ runMonth: MONTH }, { instructorId: { in: Object.values(people).map((p) => p.id) } }] } });
  await prisma.payoutRun.deleteMany({ where: { month: MONTH } });
  await prisma.enrollment.deleteMany({ where: { course: { slug: { startsWith: 'tb-aff-' } } } });
  await prisma.course.deleteMany({ where: { slug: { startsWith: 'tb-aff-' } } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  rulesBefore = await prisma.affiliateSettings.findUnique({ where: { id: 'affiliates' } });
  await prisma.affiliateSettings.deleteMany();
  sandbox = (await api('GET', '/payments/config')).body.gateway === 'SANDBOX';
  for (const [key, who] of [['finance', TEST_FINANCE], ['admin', TEST_SUPER_ADMIN], ['mod', TEST_MODERATOR], ['support', TEST_SUPPORT]]) s[key] = (await login(who.email, who.password)).session.value;
  for (const [key, name] of [['ann', 'TB Aff Ann Teacher'], ['ravi', 'TB Aff Ravi'], ['sara', 'TB Aff Sara'], ['lee', 'TB Aff Lee']]) {
    const a = await createAccount(`aff-${key}`);
    s[key] = a.session;
    people[key] = { id: a.user.id, email: a.email, password: a.password };
    await prisma.user.update({ where: { id: a.user.id }, data: { name, ...(key === 'ann' ? { roles: ['LEARNER', 'INSTRUCTOR'], instructorProfile: { create: { termsAcceptedAt: new Date(), termsVersion: 'test' } } } : {}) } });
  }
  for (const [n, priceMinor, title] of [['ann', 118000, 'TB Aff Course'], ['two', 50000, 'TB Aff Second Course']]) {
    course[n] = (await prisma.course.create({ data: { slug: slug(n), title, priceMinor, status: 'PUBLISHED', publishedAt: new Date(), instructorId: people.ann.id } })).id;
  }
  // API-AFF-01 joins Lee; these two are used by the rest, and Ann, who teaches the courses.
  for (const key of ['ravi', 'sara', 'ann']) people[key].code = (await ok(key, 'POST', '/affiliate/join', TERMS)).affiliate.code;
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeAll();
  await prisma.affiliateSettings.deleteMany();
  if (rulesBefore) await prisma.affiliateSettings.create({ data: rulesBefore });
  await prisma.auditLog.deleteMany({ where: { createdAt: { gte: started }, OR: [{ targetType: 'AffiliateSettings' }, { targetType: 'PayoutRun', targetId: MONTH }, { targetId: { in: Object.values(people).map((p) => p.id) } }] } });
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-AFF-01', async () => {
  assert.equal((await call(null, 'GET', '/affiliate')).status, 401);
  assert.equal((await call(null, 'POST', '/affiliate/join', TERMS)).status, 401);
  const home = await ok('lee', 'GET', '/affiliate');
  assert.deepEqual([home.program, home.canJoin, home.why, home.affiliate], [RULES, true, null, null]);
  assert.equal((await ok('lee', 'GET', '/affiliate/link')).code, null);
  for (const body of [{}, { ...TERMS, acceptTerms: false }, { ...TERMS, termsVersion: '2020-01-01' }]) await refused(400, 'AFFILIATE_TERMS_NOT_ACCEPTED', 'lee', 'POST', '/affiliate/join', body);
  await prisma.user.update({ where: { id: people.lee.id }, data: { emailVerifiedAt: null } });
  await refused(403, 'AFFILIATE_CANNOT_JOIN', 'lee', 'POST', '/affiliate/join', TERMS);
  await prisma.user.update({ where: { id: people.lee.id }, data: { emailVerifiedAt: new Date() } });
  for (const who of ['admin', 'finance', 'mod', 'support']) await refused(403, 'AFFILIATE_CANNOT_JOIN', who, 'POST', '/affiliate/join', TERMS);

  const joined = await Promise.all([1, 2, 3].map(() => ok('lee', 'POST', '/affiliate/join', TERMS)));
  const codes = new Set(joined.map((j) => j.affiliate.code));
  assert.equal(codes.size, 1, 'one code, however often they click');
  people.lee.code = [...codes][0];
  assert.match(people.lee.code, /^[a-z0-9]{8}$/);
  assert.equal((await ok('lee', 'GET', '/affiliate/link')).code, people.lee.code);

  // New terms are accepted again; the code stays.
  await prisma.affiliate.update({ where: { userId: people.lee.id }, data: { termsVersion: '2020-01-01' } });
  const old = await ok('lee', 'GET', '/affiliate');
  assert.deepEqual([old.canJoin, old.affiliate.termsCurrent], [true, false]);
  const again = await ok('lee', 'POST', '/affiliate/join', TERMS);
  assert.deepEqual([again.canJoin, again.affiliate.code, again.affiliate.termsCurrent], [false, people.lee.code, true]);
});

tc('API-AFF-02', async () => {
  const { code } = people.ravi;
  const clicks = () => prisma.affiliateClick.count({ where: { affiliateId: people.ravi.id } });
  const before = await clicks();
  const course1 = await visit(`${code}/courses/${slug('ann')}`);
  assert.deepEqual([course1.status, course1.to], [302, `${WEB}/courses/${slug('ann')}`]);
  assert.match(course1.cookie, /HttpOnly/i);
  assert.match(course1.cookie, /SameSite=Lax/i);
  assert.match(course1.cookie, new RegExp(`Max-Age=${30 * 86400}\\b`));
  assert.equal(course1.headers.get('cache-control'), 'no-store');
  assert.match(course1.headers.get('x-robots-tag'), /noindex/);
  const row = await prisma.affiliateClick.findUniqueOrThrow({ where: { id: course1.ref } });
  assert.deepEqual([row.affiliateId, row.path], [people.ravi.id, `/courses/${slug('ann')}`]);
  assert.equal((await visit(code)).to, `${WEB}/`);
  assert.equal((await visit(`${code}/courses`)).to, `${WEB}/courses`);
  assert.equal(await clicks(), before + 3);

  // These open the page and count for nobody.
  for (const [what, path, headers] of [
    ['a code nobody has', 'zzzzzzzz', {}],
    ['not a code', 'NOT-A-CODE', {}],
    ['a preview in a chat app', code, { 'user-agent': 'WhatsApp/2.24 A' }],
    ['a search engine', code, { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' }],
    ['a picture on another site', code, { 'sec-fetch-dest': 'image' }],
  ]) {
    const res = await visit(path, headers);
    assert.deepEqual([res.status, res.to, res.ref], [302, `${WEB}/`, undefined], what);
  }
  for (const path of [`${code}/courses/..%2F..%2Fevil`, `${code}/courses/%2F%2Fevil.example`]) {
    const res = await fetch(`${API}/affiliate/go/${path}`, { redirect: 'manual', headers: { 'user-agent': BROWSER, cookie: 'qademy_consent=v1.partners' } });
    assert.equal(res.headers.get('location'), `${WEB}/`, 'never to another site');
  }
  await setRules({ windowDays: 7 });
  assert.match((await visit(`${people.sara.code}/courses`)).cookie, new RegExp(`Max-Age=${7 * 86400}\\b`));
  await setRules();
});

tc('API-AFF-03', async (t) => {
  if (needsSandbox(t)) return;
  const [ravi, sara] = [await follow('ravi'), await follow('sara')];
  const got = async (who) => (await ok(who, 'GET', '/affiliate')).affiliate;
  const was = await got('ravi');

  // One course: the instructor gets the affiliate share, and the commission comes out of Qademy's part.
  await newBuyer();
  const plain = await buy('buyer', 'ann');
  const linked = await buy('buyer', 'ann', ravi);
  assert.equal(linked.orderId, plain.orderId, 'the open checkout is used again');
  assert.equal(linked.amountMinor, plain.amountMinor, 'the buyer pays the same');
  await buy('buyer', 'ann', sara);
  await buy('buyer', 'ann', ravi);
  assert.equal((await got('ravi')).sales, was.sales, 'nothing is earned before the payment');
  const [one] = await pay('buyer', linked);
  assert.deepEqual(split(one), ['ravi', 'AFFILIATE', 50, 10], 'the last link followed counts');
  const now = await got('ravi');
  assert.deepEqual([now.sales, now.commissionMinor], [was.sales + 1, was.commissionMinor + one.commissionMinor]);

  // The whole cart, a gift and seats for a team.
  await newBuyer();
  for (const n of ['ann', 'two']) await ok('buyer', 'POST', '/cart', { slug: slug(n) });
  const { totalMinor } = await ok('buyer', 'GET', '/cart');
  const cart = await pay('buyer', await ok('buyer', 'POST', '/cart/checkout', { slugs: ['ann', 'two'].map(slug), totalMinor }, sara));
  assert.deepEqual(cart.map(split), [['sara', 'AFFILIATE', 50, 10], ['sara', 'AFFILIATE', 50, 10]]);
  const gift = await ok('buyer', 'POST', '/gifts/checkout', { slug: slug('two'), priceMinor: 50000, email: 'tb-aff-gift@qademy.test' }, sara);
  assert.deepEqual(split((await pay('buyer', gift))[0]), ['sara', 'AFFILIATE', 50, 10]);
  await ok('buyer', 'PUT', '/business/company', { name: 'TB Aff Ltd' });
  const items = [{ slug: slug('two'), seats: 3 }];
  const seats = await ok('buyer', 'POST', '/business/checkout', { items, totalMinor: (await ok('buyer', 'POST', '/business/quote', { items })).totalMinor }, sara);
  const [team] = await pay('buyer', seats);
  assert.deepEqual([split(team), team.priceMinor], [['sara', 'AFFILIATE', 50, 10], 150000], 'on all the seats');

  // The affiliate sees the sales, never who bought; finance sees the affiliate.
  const e = await ok('sara', 'GET', '/instructor/earnings');
  assert.equal(e.commissions.total, 4);
  assert.equal(e.commissions.totalMinor, e.totalMinor);
  assert.ok(e.commissions.items.some((c) => c.course === 'TB Aff Second Course (3 seats)'));
  assert.deepEqual(Object.keys(e.commissions.items[0]).sort(), ['course', 'earnedMinor', 'id', 'paidAt', 'pct', 'priceMinor', 'taxMinor']);
  const seen = (await ok('finance', 'GET', `/admin/transactions?q=${seats.orderId}`)).items[0];
  assert.deepEqual([seen.affiliatesMinor, seen.items[0].affiliate, seen.items[0].commissionPct], [team.commissionMinor, 'TB Aff Sara', 10]);
  assert.equal(seen.instructorsMinor + seen.affiliatesMinor + seen.platformMinor + seen.taxMinor, seen.totalMinor);
  const csv = (await call('finance', 'GET', `/admin/transactions/export?q=${seats.orderId}`)).body;
  assert.match(csv, /"To Qademy","Affiliate","To affiliate"/);
  assert.match(csv, /"TB Aff Sara",150\.00|"TB Aff Sara",127\.12/);
});

tc('API-AFF-04', async (t) => {
  if (needsSandbox(t)) return;
  const ravi = await follow('ravi');
  assert.deepEqual(split((await pay('ravi', await buy('ravi', 'two', ravi)))[0]), NONE, 'their own purchase');
  await newBuyer();
  assert.deepEqual(split((await pay('buyer', await buy('buyer', 'two', await follow('ann'))))[0]), NONE, 'a course they teach');
  const lastDay = new Date(Date.now() + 10 * DAY).toISOString().slice(0, 10);
  const code = `TBAFF${Date.now().toString(36).toUpperCase()}`;
  await ok('ann', 'POST', '/studio/coupons', { courseSlug: slug('ann'), code, percentOff: 10, lastDay, maxUses: 5 });
  assert.deepEqual(split((await pay('buyer', await buy('buyer', 'ann', ravi, code)))[0]), [null, 'INSTRUCTOR_COUPON', 70, null], 'the instructor’s own coupon');

  // Thirty days, and what isn't a click.
  const late = await follow('ravi');
  await prisma.affiliateClick.update({ where: { id: late }, data: { createdAt: new Date(Date.now() - 30 * DAY - 60_000) } });
  await newBuyer();
  assert.deepEqual(split((await pay('buyer', await buy('buyer', 'two', late)))[0]), NONE, 'after 30 days');
  await newBuyer();
  assert.deepEqual(split((await pay('buyer', await buy('buyer', 'two', "x' OR 1=1")))[0]), NONE, 'a made-up cookie');
  const inTime = await follow('ravi');
  await prisma.affiliateClick.update({ where: { id: inTime }, data: { createdAt: new Date(Date.now() - 30 * DAY + 60_000) } });
  await newBuyer();
  assert.deepEqual(split((await pay('buyer', await buy('buyer', 'two', inTime)))[0]), ['ravi', 'AFFILIATE', 50, 10], 'on the last day');

  // The rate in force when it is paid; earlier sales keep theirs.
  await newBuyer();
  const open = await buy('buyer', 'two', ravi);
  await setRules({ commissionPct: 20 });
  assert.equal((await pay('buyer', open))[0].commissionPct, 20);
  await setRules();
  assert.equal(await prisma.orderItem.count({ where: { affiliateId: people.ravi.id, commissionPct: 20 } }), 1);

  // Suspended between the checkout and the payment, and before the checkout.
  await newBuyer();
  const waiting = await buy('buyer', 'two', ravi);
  await suspend('ravi', true, 'Sends spam emails with the links');
  assert.deepEqual(split((await pay('buyer', waiting))[0]), NONE);
  assert.deepEqual(split((await pay('buyer', await buy('buyer', 'ann', ravi)))[0]), NONE);
  assert.equal((await visit(people.ravi.code)).ref, undefined, 'a suspended link still opens Qademy');
  await suspend('ravi', false);
});

tc('API-AFF-05', async () => {
  // Lee doesn't teach: they give payout details and are verified without the Instructor Terms.
  await refused(403, 'NOT_INSTRUCTOR', 'support', 'PUT', '/instructor/payout', { method: 'UPI', upiId: 'lee@okhdfcbank' });
  const status = await ok('lee', 'PUT', '/instructor/payout', { method: 'UPI', upiId: 'lee.affiliate@okhdfcbank' });
  assert.deepEqual([status.instructor, status.affiliate, status.profile.payoutLabel, status.profile.termsAcceptedAt], [false, true, 'UPI ID le•••@okhdfcbank', null]);
  assert.equal((await call('lee', 'GET', '/studio/drafts')).status, 403, 'they still can’t build courses');
  assert.ok((await ok('finance', 'GET', '/admin/revenue-share')).instructors.every((i) => i.id !== people.lee.id));
  const form = new FormData();
  for (const [k, v] of Object.entries({ legalName: 'TB Aff Lee', pan: `TBAPL${Math.floor(1000 + Math.random() * 9000)}F`, gstin: '' })) form.set(k, v);
  form.set('document', new Blob([Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4a30000000049454e44ae426082', 'hex')], { type: 'image/png' }), 'pan.png');
  const sent = await fetch(`${API}/instructor/verification`, { method: 'POST', headers: { cookie: `qademy_session=${encodeURIComponent(s.lee)}` }, body: form });
  assert.equal(sent.status, 200, await sent.clone().text());
  await ok('finance', 'POST', `/admin/verifications/${people.lee.id}/approve`, {});

  // Two sales at ₹11,800 through Lee's link in May 2018, and Ann's own link and course sales in the same month.
  const sell = (affiliate, courseKey, instructorId) => prisma.order.create({
    data: {
      userId: people.sara.id, status: 'PAID', gateway: 'SANDBOX', subtotalMinor: 1180000, totalMinor: 1180000, taxMinor: 180000, currency: 'INR', createdAt: new Date('2018-05-10T06:00:00Z'), paidAt: new Date('2018-05-10T06:00:00Z'),
      items: { create: { courseId: course[courseKey], priceMinor: 1180000, taxMinor: 180000, saleKind: 'AFFILIATE', sharePct: 50, instructorId, instructorShareMinor: 500000, affiliateId: people[affiliate].id, commissionPct: 10, commissionMinor: 100000, platformShareMinor: 400000 } },
    },
  });
  await sell('lee', 'ann', people.ann.id);
  await sell('lee', 'two', people.ann.id);
  await sell('ann', 'two', null);
  await prisma.instructorProfile.update({ where: { userId: people.ann.id }, data: { payoutAccountRef: 'sandbox:fa_affann', payoutMethod: 'BANK', payoutLabel: 'Bank account ••••6789 (HDFC0001234)', verifiedAt: new Date('2018-01-01') } });
  await setRules();
  await ok('finance', 'POST', '/admin/payouts/runs', { month: MONTH });
  const paid = async (who) => (await prisma.payout.findMany({ where: { instructorId: people[who].id, runMonth: MONTH } })).map((p) => [p.amountMinor, p.commissionMinor, p.commissionTdsBasisPoints, p.tdsMinor, p.status]);
  assert.deepEqual(await paid('lee'), [[200000, 200000, 200, 4000, 'PAID']], '2% TDS on ₹2,000 of commission');
  assert.deepEqual(await paid('ann'), [[1100000, 100000, 200, 1000 + 2000, 'PAID']], '0.1% on ₹10,000 of course earnings, 2% on ₹1,000 of commission');
  assert.match((await waitForMail(people.lee.email, { subject: 'Qademy sent you ₹1,960' }))[0].text, /TDS withheld \(2%\): ₹40/);
  assert.match((await waitForMail(people.ann.email, { subject: 'Qademy sent you ₹10,970' }))[0].text, /TDS withheld \(0\.1% on course earnings, 2% on commission\): ₹30/);

  const e = await ok('lee', 'GET', '/instructor/earnings');
  assert.deepEqual([e.totalMinor, e.paidMinor, e.pendingMinor, e.schedule.commissionTdsBasisPoints], [200000, 200000, 0, 200]);
  const may = e.months.find((m) => m.month === MONTH);
  assert.deepEqual([may.sales, may.earnedMinor, may.balanceMinor], [2, 200000, 200000]);
  const statement = (await call('lee', 'GET', `/instructor/earnings/statements/${MONTH}/csv`)).body;
  assert.equal(statement.match(/"Commission","TB Aff/g).length, 2);
  assert.match(statement, /"Closing balance","May 2018","",,,,,,2000\.00/);
  assert.equal((await call('buyer', 'GET', '/instructor/earnings')).status, 403, 'others have no earnings');
});

tc('API-AFF-06', async () => {
  for (const who of [null, 'lee', 'mod', 'support']) {
    const status = who ? 403 : 401;
    assert.equal((await call(who, 'GET', '/admin/affiliates')).status, status);
    assert.equal((await call(who, 'PUT', '/admin/affiliates/settings', RULES)).status, status);
    assert.equal((await call(who, 'PUT', `/admin/affiliates/${people.sara.id}/suspended`, { suspended: true, reason: 'Because I say so' })).status, status);
  }
  await refused(400, 'AFFILIATE_INVALID', 'finance', 'PUT', '/admin/affiliates/settings', { ...RULES, commissionPct: 60 });
  await refused(400, 'AFFILIATE_INVALID', 'finance', 'PUT', '/admin/affiliates/settings', { ...RULES, windowDays: 0 });
  assert.deepEqual((await ok('admin', 'PUT', '/admin/affiliates/settings', { commissionPct: 12, windowDays: 45, tdsBasisPoints: 500 })).program, { commissionPct: 12, windowDays: 45, tdsBasisPoints: 500 });
  assert.equal((await ok('sara', 'GET', '/affiliate')).program.commissionPct, 12);
  await setRules();
  const log = await prisma.auditLog.findMany({ where: { action: 'affiliate-settings.update', createdAt: { gte: started } }, orderBy: { createdAt: 'desc' }, take: 2 });
  assert.deepEqual([log[1].before, log[1].after.windowDays], [RULES, 45]);

  await refused(400, 'AFFILIATE_INVALID', 'finance', 'PUT', `/admin/affiliates/${people.sara.id}/suspended`, { suspended: true, reason: 'short' });
  await refused(404, 'AFFILIATE_NOT_FOUND', 'finance', 'PUT', '/admin/affiliates/nobody/suspended', { suspended: false });
  await refused(409, 'AFFILIATE_INVALID', 'finance', 'PUT', `/admin/affiliates/${people.sara.id}/suspended`, { suspended: false });
  const why = 'Buys ads on the Qademy name';
  const earned = (await ok('sara', 'GET', '/affiliate')).affiliate.commissionMinor;
  const row = (await suspend('sara', true, why)).affiliates.find((a) => a.id === people.sara.id);
  assert.equal(row.suspended.reason, why);
  await refused(409, 'AFFILIATE_INVALID', 'finance', 'PUT', `/admin/affiliates/${people.sara.id}/suspended`, { suspended: true, reason: why });
  const mine = (await ok('sara', 'GET', '/affiliate')).affiliate;
  assert.deepEqual([mine.suspended.reason, mine.commissionMinor], [why, earned], 'what they earned stays theirs');
  assert.equal((await ok('sara', 'GET', '/affiliate/link')).code, null);
  assert.match((await waitForMail(people.sara.email, { subject: 'Your affiliate links are suspended' }))[0].text, new RegExp(why));
  await suspend('sara', false);
  await waitForMail(people.sara.email, { subject: 'Your affiliate links count again' });
  assert.deepEqual((await prisma.notification.findMany({ where: { userId: people.sara.id, type: { startsWith: 'affiliate.' } }, orderBy: { createdAt: 'asc' } })).map((n) => n.type), ['affiliate.suspended', 'affiliate.reinstated']);
  const shown = (await ok('admin', 'GET', `/admin/audit?target=${people.sara.id}`)).entries.map((x) => x.label);
  for (const l of ['Affiliate links suspended', 'Affiliate links allowed again', 'Joined the affiliate program']) assert.ok(shown.includes(l), l);

  // Nobody decides on their own links.
  const { id } = await prisma.user.findUniqueOrThrow({ where: { email: TEST_FINANCE.email } });
  await refused(403, 'OWN_AFFILIATE', 'finance', 'PUT', `/admin/affiliates/${id}/suspended`, { suspended: false });
});

tc('API-AFF-07', async () => {
  await follow('lee');
  const old = await follow('lee');
  await prisma.affiliateClick.update({ where: { id: old }, data: { createdAt: new Date(Date.now() - 91 * DAY) } });
  assert.ok((await cleanUpAffiliateClicks()) >= 1);
  assert.equal(await prisma.affiliateClick.findUnique({ where: { id: old } }), null, 'clicks are deleted after 90 days');

  const data = await ok('lee', 'GET', '/account/export');
  assert.deepEqual([data.affiliate.code, data.affiliate.clicksOnYourLinks.length, data.affiliateCommissions.length], [people.lee.code, 1, 2]);
  assert.deepEqual([data.affiliateCommissions[0].commissionPct, data.affiliateCommissions[0].earned, data.teaching.instructorTerms], [10, 1000, null]);
  assert.ok(!JSON.stringify(data.affiliateCommissions).includes(people.sara.email));

  await ok('lee', 'POST', '/account/delete', { password: people.lee.password });
  assert.equal(await prisma.affiliate.findUnique({ where: { userId: people.lee.id } }), null);
  assert.equal(await prisma.affiliateClick.count({ where: { affiliateId: people.lee.id } }), 0);
  assert.equal(await prisma.orderItem.count({ where: { affiliateId: people.lee.id, commissionMinor: 100000 } }), 2, 'the records of the sales are kept');
  assert.equal((await visit(people.lee.code)).ref, undefined);
});

tc('UI-145', async (t) => {
  if (needsSandbox(t)) return;
  const a = await createAccount('aff-ui');
  await prisma.user.update({ where: { id: a.user.id }, data: { name: 'TB Aff Uma' } });
  people.uma = { id: a.user.id };
  const b = await newBuyer();
  const j = await journey('UI-145', { session: a.session });
  const k = await journey('UI-145', { session: b.session, joins: j });
  const f = await journey('UI-145', { session: s.finance, joins: j });
  const accessible = async (page) => {
    await settle(page);
    await page.waitForFunction(() => document.title !== '');
    const found = await axeViolations(page);
    assert.deepEqual(found, [], describeViolations(found));
  };
  const main = j.page.getByRole('main');
  try {
    await j.context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: WEB });
    await j.go('/');
    await j.page.getByRole('contentinfo').getByRole('link', { name: 'Affiliate program' }).click();
    await main.getByRole('heading', { name: 'Join the affiliate program' }).waitFor();
    await main.getByRole('button', { name: 'Join' }).click();
    await main.getByRole('alert').filter({ hasText: 'Accept the Affiliate Terms' }).waitFor();
    await accessible(j.page);
    await j.step('The affiliate program, with its terms', { fullPage: true });
    await main.getByLabel('I have read and accept the Qademy Affiliate Terms.').check();
    await main.getByRole('button', { name: 'Join' }).click();
    await main.getByRole('heading', { name: 'Your link' }).waitFor();
    const { code } = await prisma.affiliate.findUniqueOrThrow({ where: { userId: a.user.id } });
    await main.getByLabel('Course to share').fill('https://example.com/courses/x');
    await main.getByText('That isn’t the address of a course on Qademy.').waitFor();
    await main.getByLabel('Course to share').fill(`${WEB}/courses/${slug('ann')}`);
    await main.getByText(`${WEB}/r/${code}/courses/${slug('ann')}`).waitFor();
    await main.getByRole('button', { name: 'Copy the link' }).click();
    await main.getByText('Copied.').waitFor();
    await accessible(j.page);
    await j.step('Joined: a link to a course is made from its address', { fullPage: true });
    await j.page.setViewportSize({ width: 320, height: 720 });
    await accessible(j.page);
    assert.ok((await j.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, 'no sideways scroll at 320 px');
    await j.step('The same on a small phone');
    await j.page.setViewportSize({ width: 1280, height: 800 });
    await j.go(`/courses/${slug('ann')}`);
    await main.getByRole('button', { name: 'Copy your affiliate link' }).click();
    await main.getByText('Copied.').waitFor();
    const link = await j.page.evaluate(() => navigator.clipboard.readText());
    assert.equal(link, `${WEB}/r/${code}/courses/${slug('ann')}`);
    await accessible(j.page);
    await j.step('Course pages have a button that copies the affiliate’s link');

    // Someone follows the link and buys the course.
    await k.go(link.slice(WEB.length));
    assert.equal(new URL(k.page.url()).pathname, `/courses/${slug('ann')}`);
    const { orderId } = await k.page.evaluate(
      async ([url, body]) => (await fetch(url, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body })).json(),
      [`${API}/payments/checkout`, JSON.stringify({ slug: slug('ann') })],
    );
    const [item] = await pay('buyer', { orderId });
    assert.deepEqual([item.affiliateId, item.commissionPct], [a.user.id, 10]);
    await k.step('A learner who followed the link is on the course page, and buys it');

    await j.go('/affiliate');
    await main.getByRole('link', { name: 'Your commissions, balance, payouts and statements' }).click();
    const table = main.getByRole('region', { name: 'Commissions' });
    await table.getByRole('row').filter({ hasText: 'TB Aff Course' }).getByText('10%').waitFor();
    await main.getByRole('link', { name: 'Add payout details' }).waitFor();
    assert.equal(await main.getByRole('heading', { name: 'Sales', exact: true }).count(), 0);
    await accessible(j.page);
    await j.step('The commission is in the affiliate’s earnings', { fullPage: true });
    await main.getByRole('link', { name: 'Add payout details' }).click();
    await main.getByLabel('UPI ID').first().waitFor();
    assert.equal(await main.getByText('Instructor Terms').count(), 0);
    await accessible(j.page);
    await j.step('They give payout details without the Instructor Terms');

    const admin = f.page.getByRole('main');
    await f.go('/admin');
    await admin.getByRole('link', { name: /^Affiliates/ }).click();
    const row = admin.getByRole('region', { name: 'Affiliates' }).getByRole('row').filter({ hasText: 'TB Aff Uma' });
    await row.getByText('₹118', { exact: false }).first().waitFor();
    await accessible(f.page);
    await f.step('Finance sees the program’s rules and what each affiliate sold', { fullPage: true });
    await admin.getByLabel('Commission (%)', { exact: true }).fill('80');
    await admin.getByRole('button', { name: 'Save rules' }).click();
    await admin.getByRole('alert').filter({ hasText: 'from 0 to 50' }).waitFor();
    await row.getByRole('button', { name: 'Suspend the links of TB Aff Uma' }).click();
    await row.getByLabel('Why suspend the links of TB Aff Uma?').fill('Doesn’t say that they earn from the link');
    await row.getByRole('button', { name: 'Suspend', exact: true }).click();
    await admin.getByRole('status').filter({ hasText: 'The links of TB Aff Uma are suspended.' }).waitFor();
    await accessible(f.page);
    await row.scrollIntoViewIfNeeded();
    await f.step('Finance suspends an affiliate’s links with a reason');
    await j.go('/affiliate');
    await main.getByText('Your links are suspended').waitFor();
    assert.equal(await main.getByRole('heading', { name: 'Your link', exact: true }).count(), 0);
    await accessible(j.page);
    await j.step('The affiliate sees why');
    for (const x of [j, k, f]) assert.deepEqual(x.evidence.consoleErrors, []);
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    await f.step('FAILED here, as finance').catch(() => {});
    throw err;
  } finally {
    await f.close();
    await k.close();
    await j.close();
  }
});
