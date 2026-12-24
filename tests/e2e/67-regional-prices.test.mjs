/**
 * Regional prices (FR-PAY-013) (API-RGN-01 to API-RGN-04, UI-131, UI-132).
 *
 * Courses (tb-rgn-…), their instructor and throwaway learners. The regions are named "TB …" and use countries that no
 * region has; the cases that pay skip when Razorpay keys are set.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { TEST_FINANCE, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { COUNTRY_CODES, countryName } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, login, prisma } from './helpers.mjs';

const DAY = 86_400_000;
const slug = (n) => `tb-rgn-${n}`;
const title = (n) => `TB Rgn ${n}`;
const s = {};
const people = {};
const course = {};
const regionIds = new Set();
let free; // countries in no region: [the test region's, its second, one without a region]
let sandbox = false;
let categoryId;

const call = (who, method, path, body, headers) => api(method, path, { session: who ? s[who] : undefined, body, headers });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const refused = async (status, code, ...args) => {
  const res = await call(...args);
  assert.deepEqual([res.status, res.body.code], [status, code], `${args[1]} ${args[2]}: ${JSON.stringify(res.body)}`);
  return res.body;
};
const needsSandbox = (t) => {
  if (!sandbox) t.skip('Razorpay keys are set, so the test checkout is off');
  return !sandbox;
};
const from = (country) => ({ 'cf-ipcountry': country });
const region = (more = {}) => ({ name: 'TB Region', countries: [free[0], free[1]], prices: [{ standardMinor: 100000, priceMinor: 40000 }], ...more });
const save = async (body, id) => {
  const board = await ok('finance', id ? 'PUT' : 'POST', `/admin/regional-prices${id ? `/${id}` : ''}`, body);
  const saved = board.regions.find((r) => r.name === body.name.trim());
  regionIds.add(saved.id);
  return saved;
};
const seen = async (who, n, headers) => {
  const { priceMinor, priceCountry, sale } = await ok(who, 'GET', `/catalog/courses/${slug(n)}`, undefined, headers);
  return [priceMinor, priceCountry, sale?.priceMinor ?? null];
};
const pay = (who, orderId) => ok(who, 'POST', '/payments/sandbox/complete', { orderId, outcome: 'paid', method: 'upi', upiApp: 'phonepe' });

const removeRegions = async () => {
  const mine = await prisma.priceRegion.findMany({ where: { name: { startsWith: 'TB ' } }, select: { id: true } });
  for (const r of mine) regionIds.add(r.id);
  await prisma.priceRegion.deleteMany({ where: { id: { in: [...regionIds] } } });
  await prisma.auditLog.deleteMany({ where: { targetType: 'PriceRegion', targetId: { in: [...regionIds] } } });
};
const removeAll = async () => {
  await removeRegions();
  const where = { course: { slug: { startsWith: 'tb-rgn-' } } };
  await prisma.order.deleteMany({ where: { items: { some: where } } });
  await prisma.coupon.deleteMany({ where: { code: { startsWith: 'TBRGN' } } });
  await prisma.sale.deleteMany({ where: { name: 'TB rgn sale' } });
  await prisma.enrollment.deleteMany({ where });
  await prisma.course.deleteMany({ where: { slug: { startsWith: 'tb-rgn-' } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-rgn-' } } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  const taken = (await prisma.priceRegion.findMany({ select: { countries: true } })).flatMap((r) => r.countries);
  free = COUNTRY_CODES.filter((c) => c !== 'IN' && !taken.includes(c)).reverse();
  assert.ok(free.length >= 3, 'three countries in no region');
  sandbox = (await api('GET', '/payments/config')).body.gateway === 'SANDBOX';
  for (const [key, who] of [['finance', TEST_FINANCE], ['mod', TEST_MODERATOR]]) s[key] = (await login(who.email, who.password)).session.value;
  for (const [key, country] of [['ann', 'IN'], ['asha', 'IN'], ['ruwan', free[0]], ['mina', free[1]], ['far', free[2]], ['viewer', free[0]]]) {
    const a = await createAccount(`rgn-${key}`);
    s[key] = a.session;
    people[key] = { id: a.user.id, email: a.email };
    await prisma.user.update({ where: { id: a.user.id }, data: { name: `TB Rgn ${key}`, country, ...(key === 'ann' ? { roles: ['LEARNER', 'INSTRUCTOR'] } : {}) } });
  }
  categoryId = (await prisma.category.create({ data: { name: 'TB Rgn Topic', slug: `tb-rgn-topic-${Date.now()}`, position: 999 } })).id;
  for (const [n, priceMinor] of [['a', 100000], ['b', 100000], ['mid', 50000], ['free', 0]]) {
    const c = await prisma.course.create({
      data: {
        slug: slug(n), title: title(n), priceMinor, status: 'PUBLISHED', publishedAt: new Date(), instructorId: people.ann.id, categoryId, inSales: true,
        sections: { create: [{ title: 'Basics', position: 0, lectures: { create: [{ title: 'Page 1', type: 'ARTICLE', position: 1, sourceKey: `${slug(n)}/p1` }] } }] },
      },
      select: { id: true },
    });
    course[n] = c.id;
  }
});

after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-RGN-01', async () => {
  assert.equal((await call(null, 'GET', '/admin/regional-prices')).status, 401);
  for (const who of ['asha', 'ann', 'mod'])
    for (const [m, p] of [['GET', ''], ['POST', ''], ['PUT', '/x'], ['DELETE', '/x']]) assert.equal((await call(who, m, `/admin/regional-prices${p}`, m === 'POST' || m === 'PUT' ? region() : undefined)).status, 403, `${who} ${m}`);
  const bad = await refused(400, 'PRICE_REGION_INVALID', 'finance', 'POST', '/admin/regional-prices', region({ countries: ['IN'], prices: [{ standardMinor: 100000, priceMinor: 100000 }] }));
  assert.deepEqual(Object.keys(bad.fields), ['countries', 'prices']);

  const made = await save(region());
  assert.deepEqual([made.countries, made.prices, made.orders], [[free[0], free[1]].sort(), [{ standardMinor: 100000, priceMinor: 40000 }], 0]);
  // A country in one region only, also when two are saved at once.
  await refused(400, 'PRICE_REGION_INVALID', 'finance', 'POST', '/admin/regional-prices', region({ name: 'TB Other', countries: [free[1]] }));
  const both = await Promise.all(['TB One', 'TB Two'].map((name) => call('finance', 'POST', '/admin/regional-prices', region({ name, countries: [free[2]] }))));
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 400]);
  await prisma.priceRegion.deleteMany({ where: { name: { in: ['TB One', 'TB Two'] } } });

  const changed = await save(region({ prices: [{ standardMinor: 100000, priceMinor: 30000 }] }), made.id);
  assert.deepEqual([changed.id, changed.prices], [made.id, [{ standardMinor: 100000, priceMinor: 30000 }]]);
  await refused(404, 'PRICE_REGION_NOT_FOUND', 'finance', 'PUT', '/admin/regional-prices/none', region({ name: 'TB None', countries: [free[2]] }));
  const board = await ok('finance', 'DELETE', `/admin/regional-prices/${made.id}`);
  assert.ok(!board.regions.some((r) => r.id === made.id));
  await refused(404, 'PRICE_REGION_NOT_FOUND', 'finance', 'DELETE', `/admin/regional-prices/${made.id}`);
  const log = await prisma.auditLog.findMany({ where: { targetType: 'PriceRegion', targetId: made.id }, orderBy: { createdAt: 'asc' } });
  assert.deepEqual(log.map((l) => l.action), ['price-region.create', 'price-region.update', 'price-region.delete']);
  assert.deepEqual([log[1].before.prices[0].priceMinor, log[1].after.prices[0].priceMinor], [40000, 30000]);
});

tc('API-RGN-02', async () => {
  await save(region());
  // By the account's country, and by where a guest is; the usual price everywhere else.
  assert.deepEqual(await seen('ruwan', 'a'), [40000, free[0], null]);
  assert.deepEqual(await seen('mina', 'a'), [40000, free[1], null]);
  for (const who of ['asha', 'far', null]) assert.deepEqual(await seen(who, 'a'), [100000, null, null], String(who));
  assert.deepEqual(await seen(null, 'a', from(free[0])), [40000, free[0], null]);
  assert.deepEqual(await seen('ruwan', 'mid'), [50000, null, null], 'a tier without a regional price');
  assert.deepEqual(await seen('ruwan', 'free'), [0, null, null]);
  // Seen in another country, whichever way round, someone gets the usual price.
  assert.deepEqual(await seen('ruwan', 'a', from(free[0])), [40000, free[0], null]);
  assert.deepEqual(await seen('ruwan', 'a', from('IN')), [100000, null, null]);
  assert.deepEqual(await seen('asha', 'a', from(free[0])), [100000, null, null]);
  assert.deepEqual(await seen('ruwan', 'a', from('XX')), [40000, free[0], null], 'an unknown place says nothing');

  // The same price in lists, sorts, related courses, the wishlist, the cart and the player.
  const { slug: topic } = await prisma.category.findUnique({ where: { id: categoryId } });
  const list = async (who, q = '') => (await ok(who, 'GET', `/catalog/courses?category=${topic}${q}`)).courses.map((c) => [c.slug, c.priceMinor]);
  assert.deepEqual((await list('ruwan', '&sort=price-high'))[0], [slug('mid'), 50000]);
  assert.deepEqual((await list('asha', '&sort=price-low')).map(([, p]) => p), [0, 50000, 100000, 100000]);
  assert.equal((await ok('ruwan', 'GET', `/catalog/courses/${slug('mid')}`)).related.find((c) => c.slug === slug('a')).priceMinor, 40000);
  assert.equal((await ok('ruwan', 'GET', `/learning/courses/${slug('a')}/state`)).priceMinor, 40000);
  await ok('ruwan', 'PUT', `/wishlist/${slug('a')}`);
  assert.equal((await ok('ruwan', 'GET', '/wishlist')).courses[0].priceMinor, 40000);
  assert.equal((await ok('ruwan', 'GET', '/auth/me')).user.priceCountry, free[0]);
});

tc('API-RGN-03', async (t) => {
  if (needsSandbox(t)) return;
  await removeRegions();
  const { id } = await save(region());
  const cart = await ok('ruwan', 'POST', '/cart', { slug: slug('a') });
  assert.deepEqual([cart.totalMinor, cart.items[0].previousPriceMinor], [40000, null]);
  await ok('ruwan', 'POST', '/cart', { slug: slug('mid') });
  // The price changes between seeing the cart and paying: nothing starts.
  await save(region({ prices: [{ standardMinor: 100000, priceMinor: 45000 }] }), id);
  await refused(409, 'CART_CHANGED', 'ruwan', 'POST', '/cart/checkout', { slugs: [slug('a'), slug('mid')], totalMinor: 90000 });
  await save(region(), id);
  // Checking out from another country doesn't get the regional price either.
  await refused(409, 'CART_CHANGED', 'ruwan', 'POST', '/cart/checkout', { slugs: [slug('a'), slug('mid')], totalMinor: 90000 }, from('IN'));
  assert.equal((await ok('ruwan', 'POST', '/payments/checkout', { slug: slug('a') }, from('IN'))).amountMinor, 100000);

  const order = await ok('ruwan', 'POST', '/cart/checkout', { slugs: [slug('a'), slug('mid')], totalMinor: 90000 });
  await pay('ruwan', order.orderId);
  const row = await prisma.order.findUnique({ where: { id: order.orderId }, include: { items: { orderBy: { priceMinor: 'asc' } } } });
  assert.deepEqual([row.totalMinor, row.priceCountry, row.items.map((i) => [i.priceMinor, i.standardPriceMinor])], [90000, free[0], [[40000, 100000], [50000, null]]]);
  // The instructor's share is of what was paid, after GST.
  const sold = row.items[0];
  assert.equal(sold.taxMinor + sold.instructorShareMinor + sold.platformShareMinor, 40000);
  assert.ok(Math.abs(sold.instructorShareMinor - ((40000 - sold.taxMinor) * sold.sharePct) / 100) <= 1);
  assert.equal(row.invoice.lines.find((l) => l.description.startsWith(title('a'))).amountMinor, 40000);

  const q = `q=${encodeURIComponent(people.ruwan.email)}`;
  const tx = (await ok('finance', 'GET', `/admin/transactions?${q}&status=PAID`)).items[0];
  assert.deepEqual([tx.priceCountry, tx.items.map((i) => i.standardPriceMinor).sort()], [free[0], [100000, null]]);
  const csv = await ok('finance', 'GET', `/admin/transactions/export?${q}&status=PAID`);
  const lines = csv.trim().split('\r\n').map((l) => l.replaceAll('"', '').split(','));
  assert.deepEqual(lines[0].slice(-4, -2), ['Regional price for', 'Usual price']);
  assert.ok(lines.every((l) => l.length === lines[0].length));
  assert.deepEqual(lines.slice(1).map((l) => l.slice(-4, -2)).sort(), [['', ''], [free[0], '1000.00']]);
  assert.equal((await ok('finance', 'GET', '/admin/regional-prices')).regions.find((r) => r.id === id).orders, 1);

  // Removing the region changes nothing that was sold.
  await ok('finance', 'DELETE', `/admin/regional-prices/${id}`);
  assert.deepEqual(await seen('mina', 'a'), [100000, null, null]);
  assert.equal((await prisma.order.findUnique({ where: { id: order.orderId } })).totalMinor, 90000);
});

tc('API-RGN-04', async (t) => {
  if (needsSandbox(t)) return;
  await removeRegions();
  await save(region());
  const now = Date.now();
  const coupon = (code, off) => prisma.coupon.create({ data: { code, ...off, maxUses: 10, expiresAt: new Date(now + DAY), courseId: course.b, createdById: people.ann.id } });
  await coupon('TBRGN-50', { percentOff: 50 });
  await coupon('TBRGN-600', { amountOffMinor: 60000 });
  const check = async (who, code) => {
    const c = await ok(who, 'POST', '/payments/coupon', { code, slugs: [slug('b')] });
    return [c.totalMinor, c.label];
  };
  assert.deepEqual(await check('asha', 'TBRGN-600'), [40000, '₹600 off']);
  assert.deepEqual(await check('mina', 'TBRGN-600'), [16000, '₹240 off'], 'the same part of the price, not down to ₹1');
  assert.deepEqual(await check('mina', 'TBRGN-50'), [20000, '50% off']);

  await prisma.sale.create({ data: { name: 'TB rgn sale', percentOff: 25, startsAt: new Date(now - DAY), endsAt: new Date(now + DAY), categoryIds: [categoryId] } });
  assert.deepEqual(await seen('mina', 'b'), [40000, free[1], 30000]);
  const gift = await ok('mina', 'POST', '/gifts/checkout', { slug: slug('b'), priceMinor: 30000, email: people.asha.email });
  assert.equal(gift.amountMinor, 30000, 'a gift is at its buyer’s price');
  const own = await ok('mina', 'POST', '/payments/checkout', { slug: slug('b') });
  assert.equal(own.amountMinor, 30000);
  await pay('mina', own.orderId);
  const item = await prisma.orderItem.findFirst({ where: { orderId: own.orderId } });
  assert.deepEqual([item.standardPriceMinor, item.discountMinor, item.qademyFundedMinor], [100000, 10000, 10000], 'Qademy pays for the sale, off the regional price');
  await prisma.sale.deleteMany({ where: { name: 'TB rgn sale' } });
});

const checked = async (p) => {
  await settle(p);
  const found = await axeViolations(p);
  assert.deepEqual(found, [], describeViolations(found));
};
const noSideways = async (p) => assert.ok((await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, 'no sideways scroll');

tc('UI-131', async () => {
  await removeRegions();
  const j = await journey('UI-131', { session: s.finance });
  const { page: p } = j;
  try {
    await j.go('/admin');
    await p.locator('main').getByRole('link', { name: /^Regional prices/ }).click();
    await p.getByRole('heading', { name: 'Regional prices', level: 1 }).waitFor();
    await checked(p);
    await p.getByRole('button', { name: 'Add a region' }).click();
    await p.getByRole('button', { name: 'Save region' }).click();
    for (const text of ['A name of 3 to 60 characters', 'Choose at least one country.', 'Give a lower price for at least one tier.']) await p.getByText(text).waitFor();
    await checked(p);
    await p.getByLabel('Name', { exact: true }).fill('TB Region');
    await p.getByRole('checkbox', { name: countryName(free[0]) }).check();
    await p.getByLabel('Lower every price by').fill('60');
    await p.getByRole('button', { name: 'Fill in' }).click();
    const price = p.getByLabel(/^Instead of ₹1,000\b/);
    assert.equal(await price.inputValue(), '400');
    await j.step('A new region, with every price lowered by 60%', { fullPage: true });
    await price.fill('1000');
    await p.getByRole('button', { name: 'Save region' }).click();
    await p.getByText('The price instead of ₹1,000 has to be lower than ₹1,000.').waitFor();
    await price.fill('350');
    await p.getByRole('button', { name: 'Save region' }).click();
    await p.getByText('TB Region is saved. Its prices show at once.').waitFor();
    await p.getByText('₹350 instead of ₹1,000').waitFor();
    await p.setViewportSize({ width: 320, height: 720 });
    await checked(p);
    await noSideways(p);
    await j.step('The region is saved, on a small phone');
    await p.getByRole('button', { name: 'Change TB Region' }).click();
    await checked(p);
    await noSideways(p);
    await p.getByRole('button', { name: 'Cancel' }).click();
    await p.getByRole('button', { name: 'Remove TB Region' }).click();
    await p.getByRole('button', { name: 'Yes, remove' }).click();
    await p.getByText('TB Region is removed. Its countries pay the usual prices.').waitFor();
    await j.step('Removed after confirming');
  } finally {
    await j.close();
  }
});

tc('UI-132', async (t) => {
  if (needsSandbox(t)) return;
  await removeRegions();
  await save(region());
  const j = await journey('UI-132', { session: s.viewer });
  const { page: p } = j;
  try {
    await j.go(`/courses/${slug('a')}`);
    await p.getByText(`The price for learners in ${countryName(free[0])}`).waitFor();
    await p.getByRole('button', { name: /₹400/ }).first().waitFor();
    assert.equal(await p.getByText('₹1,000').count(), 0, 'only one price is shown');
    await checked(p);
    await j.step('A course at the price of the learner’s country');
    await p.setViewportSize({ width: 320, height: 720 });
    await checked(p);
    await noSideways(p);
    await p.setViewportSize({ width: 1366, height: 860 });
    await p.getByRole('button', { name: /₹400/ }).first().click();
    await p.getByRole('button', { name: /^Pay ₹400 \(test\)$/ }).click();
    await p.waitForURL(`**/learn/${slug('a')}**`);
    await j.go('/purchases');
    await p.getByText('₹400').first().waitFor();
    await j.step('Bought at that price');
  } finally {
    await j.close();
  }
  const f = await journey('UI-132', { session: s.finance, joins: j });
  try {
    await f.go(`/admin/transactions?q=${encodeURIComponent(people.viewer.email)}`);
    await f.page.getByText(`(price for ${countryName(free[0])}, usually ₹1,000)`).waitFor();
    await checked(f.page);
    await f.step('Admin › Transactions says which country’s price it was');
  } finally {
    await f.close();
  }
});
