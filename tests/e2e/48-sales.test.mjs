/**
 * Platform coupons and timed sales (FR-ADM-007): finance and super admins set them up; Qademy pays for the discount;
 * a course gets the lower of its sale price and its coupon price (API-SAL-01 to API-SAL-05, UI-100, UI-101).
 *
 * Pays through the local test checkout (those cases skip when Razorpay keys are set). The categories, courses
 * (tb-sal-…), instructors, coupons and sales are made here and removed afterwards; every sale this file makes is
 * limited to its own categories, but one, which never starts.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { TEST_FINANCE, TEST_MODERATOR, TEST_SUPPORT } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, login, prisma, waitForMail } from './helpers.mjs';

const started = new Date();
const slug = (n) => `tb-sal-${n}`;
const s = {};
const people = {};
let sandbox = false;
let standardPct = 33;
const runTag = Date.now().toString(36).slice(-4).toUpperCase();
const code = (name) => `TS${runTag}-${name}`.toUpperCase();
const saleName = (n) => `TB sale ${runTag} ${n}`;

const call = (who, method, path, body) => api(method, path, { session: s[who], body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const needsSandbox = (t) => {
  if (!sandbox) t.skip('Razorpay keys are set, so the test checkout is off');
  return !sandbox;
};
/** India's date `days` from now, YYYY-MM-DD. */
const day = (days) => new Date(Date.now() + 5.5 * 3600_000 + days * 86_400_000).toISOString().slice(0, 10);
const pay = (who, orderId) => call(who, 'POST', '/payments/sandbox/complete', { orderId, outcome: 'paid', method: 'upi', upiApp: 'phonepe' });
const buyer = async (tag) => {
  const a = await createAccount(`sal-${tag}`);
  s[tag] = a.session;
  return a;
};
const saleOf = async (n) => (await api('GET', `/catalog/courses/${slug(n)}`)).body.sale;

const removeAll = async () => {
  const where = { course: { slug: { startsWith: 'tb-sal-' } } };
  await prisma.order.deleteMany({ where: { items: { some: where } } });
  await prisma.enrollment.deleteMany({ where });
  await prisma.course.deleteMany({ where: { slug: { startsWith: 'tb-sal-' } } });
  await prisma.coupon.deleteMany({ where: { code: { startsWith: 'TS' }, courseId: null, createdBy: { email: TEST_FINANCE.email } } });
  await prisma.sale.deleteMany({ where: { name: { startsWith: 'TB sale ' } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-sal-' } } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  sandbox = (await api('GET', '/payments/config')).body.gateway === 'SANDBOX';
  standardPct = (await prisma.revenueShareRate.findUnique({ where: { kind: 'STANDARD' } }))?.instructorPct ?? 33;
  for (const [key, who] of [['finance', TEST_FINANCE], ['mod', TEST_MODERATOR], ['support', TEST_SUPPORT]]) s[key] = (await login(who.email, who.password)).session.value;
  for (const key of ['ann', 'bob']) {
    const a = await createAccount(`sal-${key}`);
    s[key] = a.session;
    people[key] = { ...a, id: a.user.id };
    await prisma.user.update({
      where: { id: a.user.id },
      data: { name: `TB Sale ${key === 'ann' ? 'Ann' : 'Bob'}`, roles: ['LEARNER', 'INSTRUCTOR'], instructorProfile: { create: { termsAcceptedAt: new Date(), termsVersion: 'test' } } },
    });
  }
  s.learner = (await createAccount('sal-learner')).session;
  const top = await prisma.category.create({ data: { name: 'TB Sale Topic', slug: 'tb-sal-topic', position: 999 } });
  const sub = await prisma.category.create({ data: { name: 'TB Sale Sub', slug: 'tb-sal-sub', parentId: top.id } });
  const other = await prisma.category.create({ data: { name: 'TB Sale Other', slug: 'tb-sal-other', position: 1000 } });
  for (const [n, priceMinor, who, categoryId] of [
    ['a', 100000, 'ann', sub.id], // in the sale's category (through its subcategory)
    ['b', 50000, 'bob', other.id],
    ['c', 60000, 'bob', top.id],
    ['ui', 80000, 'ann', top.id],
  ]) {
    await prisma.course.create({ data: { slug: slug(n), title: `TB Sale ${n}`, priceMinor, status: 'PUBLISHED', instructorId: people[who].id, categoryId, inSales: true } });
  }
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await prisma.auditLog.deleteMany({ where: { createdAt: { gte: started }, targetType: { in: ['Coupon', 'Sale'] } } });
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-SAL-01', async () => {
  for (const who of ['learner', 'mod', 'support']) assert.equal((await call(who, 'GET', '/admin/coupons')).status, 403, who);
  assert.equal((await call('learner', 'POST', '/admin/sales', {})).status, 403);
  const board = await ok('finance', 'GET', '/admin/coupons');
  assert.ok(board.categories.some((c) => c.slug === 'tb-sal-topic'), 'top-level categories only');
  assert.ok(!board.categories.some((c) => c.slug === 'tb-sal-sub'));

  const made = await ok('finance', 'POST', '/admin/coupons', { code: code('ten').toLowerCase(), percentOff: 10, lastDay: day(10), maxUses: 50 });
  const c = made.coupons.find((x) => x.code === code('ten'));
  assert.deepEqual([c.percentOff, c.lastDay, c.maxUses, c.usedCount, c.state], [10, day(10), 50, 0, 'running']);
  const withSale = await ok('finance', 'POST', '/admin/sales', { name: `  ${saleName('topic')}  `, percentOff: 40, firstDay: day(0), lastDay: day(6), categories: ['tb-sal-topic'] });
  const sale = withSale.sales.find((x) => x.name === saleName('topic'));
  assert.deepEqual([sale.percentOff, sale.firstDay, sale.lastDay, sale.categories, sale.state, sale.sold], [40, day(0), day(6), [{ slug: 'tb-sal-topic', name: 'TB Sale Topic' }], 'running', 0]);
  // One for every course, starting tomorrow: it changes nothing today.
  await ok('finance', 'POST', '/admin/sales', { name: saleName('later'), percentOff: 90, firstDay: day(1), lastDay: day(2), categories: [] });

  const refused = async (path, body, codeName, field) => {
    const res = await call('finance', 'POST', path, body);
    assert.equal(res.body.code, codeName, JSON.stringify(res.body));
    if (field) assert.ok(res.body.fields?.[field], `${field}: ${JSON.stringify(res.body)}`);
  };
  await refused('/admin/coupons', { code: code('ten'), percentOff: 5, lastDay: day(3), maxUses: 5 }, 'COUPON_CODE_TAKEN', 'code');
  await refused('/admin/coupons', { code: code('x1'), percentOff: 95, lastDay: day(3), maxUses: 5 }, 'COUPON_INVALID', 'discount');
  const base = { name: saleName('bad'), percentOff: 10, firstDay: day(0), lastDay: day(3), categories: [] };
  await refused('/admin/sales', { ...base, firstDay: day(-1) }, 'SALE_INVALID', 'firstDay');
  await refused('/admin/sales', { ...base, lastDay: day(-1) }, 'SALE_INVALID', 'lastDay');
  await refused('/admin/sales', { ...base, categories: ['tb-sal-sub'] }, 'SALE_INVALID', 'categories');
  await refused('/admin/sales', { ...base, percentOff: 0 }, 'SALE_INVALID', 'percentOff');
  assert.equal(await prisma.sale.count({ where: { name: saleName('bad') } }), 0);

  const log = await prisma.auditLog.findMany({ where: { createdAt: { gte: started }, targetType: { in: ['Coupon', 'Sale'] } } });
  assert.deepEqual(log.map((l) => l.action).sort(), ['coupon.create', 'sale.create', 'sale.create']);
});

tc('API-SAL-02', async (t) => {
  if (needsSandbox(t)) return;
  // The catalog: only the category's courses, through a subcategory too.
  const a = await saleOf('a');
  assert.deepEqual([a.name, a.percentOff, a.priceMinor], [saleName('topic'), 40, 60000]);
  assert.equal((await saleOf('c')).priceMinor, 36000);
  assert.equal(await saleOf('b'), null, 'another category, and the sale for all starts tomorrow');
  const list = (await api('GET', '/catalog/courses?category=tb-sal-topic')).body.courses;
  assert.equal(list.find((x) => x.slug === slug('a')).sale.priceMinor, 60000);

  const learner = await buyer('buyer2');
  for (const n of ['a', 'b']) await ok('buyer2', 'POST', '/cart', { slug: slug(n) });
  const cart = await ok('buyer2', 'GET', '/cart');
  assert.equal(cart.totalMinor, 110000, '₹600 on sale and ₹500');
  assert.equal(cart.items.find((i) => i.slug === slug('a')).sale.priceMinor, 60000);
  const started = await ok('buyer2', 'POST', '/cart/checkout', { slugs: [slug('a'), slug('b')], totalMinor: 110000 });
  assert.equal(started.amountMinor, 110000);
  assert.deepEqual(started.courses.find((c) => c.slug === slug('a')), { slug: slug('a'), title: 'TB Sale a', priceMinor: 60000, discountMinor: 40000, by: 'sale', seats: null });
  assert.equal(started.coupon, null);
  assert.equal((await pay('buyer2', started.orderId)).body.status, 'PAID');

  const items = await prisma.orderItem.findMany({ where: { orderId: started.orderId }, include: { course: { select: { slug: true } }, sale: true } });
  const onSale = items.find((i) => i.course.slug === slug('a'));
  const plain = items.find((i) => i.course.slug === slug('b'));
  assert.deepEqual([onSale.priceMinor, onSale.discountMinor, onSale.qademyFundedMinor, onSale.sale.name, onSale.saleKind], [60000, 40000, 40000, saleName('topic'), 'STANDARD']);
  // Qademy pays the discount: the instructor's share is of ₹1,000 (no GST here, as the API has no GSTIN).
  const share = Math.round(((100000 - (onSale.taxMinor ? Math.round((100000 * 18) / 118) : 0)) * standardPct) / 100);
  assert.equal(onSale.sharePct, standardPct);
  assert.equal(onSale.instructorShareMinor, share);
  assert.equal(onSale.taxMinor + onSale.instructorShareMinor + onSale.platformShareMinor, 60000, 'the parts add up to what was paid');
  assert.deepEqual([plain.discountMinor, plain.qademyFundedMinor, plain.saleId], [0, 0, null]);

  const order = await prisma.order.findUniqueOrThrow({ where: { id: started.orderId } });
  assert.deepEqual([order.subtotalMinor, order.discountMinor, order.totalMinor], [150000, 40000, 110000]);
  assert.equal(order.invoice.lines.find((l) => l.amountMinor === 60000).description, `TB Sale a (in the ${saleName('topic')})`);
  const [mail] = await waitForMail(learner.email, { subject: 'Your Qademy receipt' });
  assert.match(mail.text, new RegExp(`${saleName('topic')} \\(included above\\): −₹400`));
  const history = (await ok('buyer2', 'GET', '/payments/orders')).find((o) => o.id === started.orderId);
  assert.equal(history.items.find((i) => i.slug === slug('a')).by, 'sale');
  const tx = (await ok('finance', 'GET', `/admin/transactions?q=${encodeURIComponent(order.invoiceNumber)}`)).items[0];
  assert.equal(tx.items.find((i) => i.course === 'TB Sale a').sale, saleName('topic'));
});

tc('API-SAL-03', async (t) => {
  if (needsSandbox(t)) return;
  await ok('bob', 'POST', '/studio/coupons', { courseSlug: slug('c'), code: code('bob20'), percentOff: 20, lastDay: day(5), maxUses: 5 });
  await ok('bob', 'POST', '/studio/coupons', { courseSlug: slug('c'), code: code('bob60'), percentOff: 60, lastDay: day(5), maxUses: 5 });
  await ok('bob', 'POST', '/studio/coupons', { courseSlug: slug('b'), code: code('bobb'), percentOff: 30, lastDay: day(5), maxUses: 5 });
  await buyer('buyer3');
  // ₹600 with 40% off is ₹360; 20% off would be ₹480.
  const worse = await call('buyer3', 'POST', '/payments/coupon', { code: code('bob20'), slugs: [slug('c')] });
  assert.equal(worse.body.code, 'COUPON_NOT_BETTER');
  assert.match(worse.body.message, /sale price is already lower/);
  assert.equal((await call('buyer3', 'POST', '/payments/checkout', { slug: slug('c'), coupon: code('bob20') })).body.code, 'COUPON_NOT_BETTER');

  const better = await ok('buyer3', 'POST', '/payments/checkout', { slug: slug('c'), coupon: code('bob60') });
  assert.deepEqual([better.amountMinor, better.courses[0].by, better.coupon.discountMinor], [24000, 'coupon', 36000]);
  assert.equal((await pay('buyer3', better.orderId)).body.status, 'PAID');
  const [item] = await prisma.orderItem.findMany({ where: { orderId: better.orderId } });
  assert.deepEqual([item.saleKind, item.saleId, item.qademyFundedMinor], ['INSTRUCTOR_COUPON', null, 0], 'the instructor’s own coupon: theirs, not the sale');

  // A cart: the sale on one course, the coupon on the other.
  await buyer('buyer4');
  for (const n of ['a', 'b']) await ok('buyer4', 'POST', '/cart', { slug: slug(n) });
  const check = await ok('buyer4', 'POST', '/payments/coupon', { code: code('bobb'), slugs: [slug('a'), slug('b')] });
  assert.deepEqual(check.courses.map((c) => [c.slug, c.discountMinor, c.by]), [[slug('a'), 40000, 'sale'], [slug('b'), 15000, 'coupon']]);
  assert.equal(check.totalMinor, 95000);
  const started = await ok('buyer4', 'POST', '/cart/checkout', { slugs: [slug('a'), slug('b')], totalMinor: 95000, coupon: code('bobb') });
  assert.equal((await pay('buyer4', started.orderId)).body.status, 'PAID');
  const order = await prisma.order.findUniqueOrThrow({ where: { id: started.orderId }, include: { coupon: true } });
  assert.deepEqual([order.discountMinor, order.coupon.code, order.coupon.usedCount], [55000, code('bobb'), 1]);
  const history = (await ok('buyer4', 'GET', '/payments/orders')).find((o) => o.id === started.orderId);
  assert.deepEqual(history.coupon, { code: code('bobb'), discountMinor: 15000 }, 'what the coupon itself took off');
});

tc('API-SAL-04', async (t) => {
  if (needsSandbox(t)) return;
  // A platform coupon on two courses not on sale... course b, and course a whose 40% sale beats it.
  await buyer('buyer5');
  for (const n of ['a', 'b']) await ok('buyer5', 'POST', '/cart', { slug: slug(n) });
  const check = await ok('buyer5', 'POST', '/payments/coupon', { code: code('ten'), slugs: [slug('a'), slug('b')] });
  assert.deepEqual(check.courses.map((c) => [c.discountMinor, c.by]), [[40000, 'sale'], [5000, 'coupon']]);

  // Without the sale, on both: end it for this case by moving the course out of the category.
  const c = await prisma.course.findUniqueOrThrow({ where: { slug: slug('c') } });
  const other = await prisma.category.findUniqueOrThrow({ where: { slug: 'tb-sal-other' } });
  await prisma.course.update({ where: { id: c.id }, data: { categoryId: other.id } });
  await buyer('buyer6');
  for (const n of ['b', 'c']) await ok('buyer6', 'POST', '/cart', { slug: slug(n) });
  const started = await ok('buyer6', 'POST', '/cart/checkout', { slugs: [slug('b'), slug('c')], totalMinor: 99000, coupon: code('ten') });
  assert.deepEqual(started.courses.map((x) => [x.priceMinor, x.discountMinor, x.by]), [[45000, 5000, 'coupon'], [54000, 6000, 'coupon']]);
  assert.equal((await pay('buyer6', started.orderId)).body.status, 'PAID');
  const items = await prisma.orderItem.findMany({ where: { orderId: started.orderId }, orderBy: { priceMinor: 'asc' } });
  for (const [i, full] of [[items[0], 50000], [items[1], 60000]]) {
    assert.deepEqual([i.saleKind, i.qademyFundedMinor, i.sharePct], ['STANDARD', full - i.priceMinor, standardPct]);
    assert.equal(i.instructorShareMinor, Math.round((full - Math.round((full * (i.taxMinor ? 18 : 0)) / 118)) * standardPct / 100), 'a share of the full price');
  }
  assert.equal((await prisma.coupon.findUniqueOrThrow({ where: { code: code('ten') } })).usedCount, 1, 'one use for the order');
  await prisma.enrollment.deleteMany({ where: { course: { slug: slug('b') }, user: { email: { contains: 'sal-buyer6' } } } });
  assert.equal((await call('buyer6', 'POST', '/payments/coupon', { code: code('ten'), slugs: [slug('b')] })).body.code, 'COUPON_ALREADY_USED');
  // Bob gets no discount from it on his own course.
  const bobOwn = await call('bob', 'POST', '/payments/coupon', { code: code('ten'), slugs: [slug('c')] });
  assert.equal(bobOwn.body.code, 'COUPON_NOT_BETTER', 'his own course gets nothing from it');
  await prisma.course.update({ where: { id: c.id }, data: { categoryId: c.categoryId } });
});

tc('API-SAL-05', async () => {
  const board = await ok('finance', 'GET', '/admin/coupons');
  const sale = board.sales.find((x) => x.name === saleName('topic'));
  const coupon = board.coupons.find((x) => x.code === code('ten'));
  if (sandbox) assert.ok(sale.sold >= 2, `courses sold in the sale: ${sale.sold}`);
  const ended = await ok('finance', 'POST', `/admin/sales/${sale.id}/end`);
  assert.equal(ended.sales.find((x) => x.id === sale.id).state, 'ended');
  assert.equal(await saleOf('a'), null, 'back at the full price at once');
  await ok('finance', 'POST', `/admin/coupons/${coupon.id}/end`);
  await buyer('buyer7');
  assert.equal((await call('buyer7', 'POST', '/payments/coupon', { code: code('ten'), slugs: [slug('b')] })).body.code, 'COUPON_ENDED');
  const later = board.sales.find((x) => x.name === saleName('later'));
  assert.equal(later.state, 'upcoming');
  const calledOff = await ok('finance', 'POST', `/admin/sales/${later.id}/end`);
  assert.equal(calledOff.sales.find((x) => x.id === later.id).state, 'ended');
  const log = await prisma.auditLog.findMany({ where: { createdAt: { gte: started }, action: { in: ['sale.end', 'coupon.end'] } } });
  assert.deepEqual(log.map((l) => l.action).sort(), ['coupon.end', 'sale.end', 'sale.end']);
  assert.equal((await call('learner', 'POST', `/admin/sales/${sale.id}/end`)).status, 403);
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

tc('UI-100', async () => {
  await run('UI-100', { session: s.finance }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/admin');
    await main.getByRole('link', { name: /^Coupons and sales/ }).click();
    await main.getByRole('heading', { name: 'Coupons and sales', level: 1 }).waitFor();
    await settle(p);
    await j.step('A finance admin opens Coupons and sales');

    await main.getByLabel('Name').fill(saleName('ui'));
    await main.getByRole('spinbutton', { name: 'Percentage off', exact: true }).fill('25');
    await main.getByLabel('First day').fill(day(2));
    await main.getByLabel('Last day', { exact: true }).fill(day(1));
    await main.getByRole('radio', { name: 'Courses in sales in these categories:' }).check();
    await main.getByRole('checkbox', { name: 'TB Sale Topic' }).check();
    await main.getByRole('button', { name: 'Set up sale' }).click();
    await main.getByText('The last day can’t be before the first.').waitFor();
    await j.step('A last day before the first is refused, with the reason by the field');

    await main.getByLabel('First day').fill(day(0));
    await main.getByLabel('Last day', { exact: true }).fill(day(7));
    await main.getByRole('button', { name: 'Set up sale' }).click();
    await main.getByText(new RegExp(`^The ${saleName('ui')} is set up: 25% off from`)).waitFor();
    const row = main.getByRole('region', { name: 'Sales' }).getByRole('row').filter({ hasText: saleName('ui') });
    assert.match(await row.innerText(), /25% off[\s\S]*TB Sale Topic[\s\S]*Running/);
    await j.step('The sale is set up for one category and is running');

    await main.getByLabel('Code', { exact: true }).fill(code('ui15').toLowerCase());
    await main.getByRole('spinbutton', { name: 'Percentage off each course' }).fill('15');
    await main.getByLabel('Last day it can be used').fill(day(14));
    await main.getByRole('button', { name: 'Make coupon' }).click();
    await main.getByText(`Coupon ${code('ui15')} is ready: 15% off every paid course.`).waitFor();
    const coupon = main.getByRole('region', { name: 'Platform coupons' }).getByRole('row').filter({ hasText: code('ui15') });
    assert.match(await coupon.innerText(), /15% off each course[\s\S]*0 of 1000[\s\S]*Running/);
    await coupon.scrollIntoViewIfNeeded();
    await j.step('A 15% platform coupon is made and listed');

    const violations = await axeViolations(p);
    assert.deepEqual(violations, [], describeViolations(violations));
  });
});

tc('UI-101', async (t) => {
  if (needsSandbox(t)) return;
  const a = await buyer('buyer9');
  await run('UI-101', { session: a.session }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/courses?category=tb-sal-topic');
    // The card's title is its link, stretched over the card (FR-DSC-006 put a wishlist heart on it).
    const card = main.getByRole('article').filter({ has: p.getByRole('link', { name: 'TB Sale ui', exact: true }) });
    await card.waitFor();
    assert.match(await card.innerText(), new RegExp(`₹600[\\s\\S]*₹800[\\s\\S]*25% off[\\s\\S]*${saleName('ui')}, ends`));
    await settle(p);
    await j.step('The catalog card shows the sale price, the full price struck through and the sale');

    let violations = await axeViolations(p);
    assert.deepEqual(violations, [], describeViolations(violations));

    await card.getByRole('link', { name: 'TB Sale ui', exact: true }).click();
    await main.getByRole('heading', { name: 'TB Sale ui', level: 1 }).waitFor();
    await main.getByText(`${saleName('ui')}, ends`).first().waitFor();
    const buy = main.getByRole('button', { name: 'Buy for ₹600' });
    await buy.waitFor();
    await settle(p);
    await j.step('The course page shows the sale; Buy for ₹600');
    violations = await axeViolations(p);
    assert.deepEqual(violations, [], describeViolations(violations));

    await buy.click();
    const dialog = p.getByRole('dialog');
    await dialog.getByRole('button', { name: /^Pay ₹600/ }).click();
    await p.waitForURL(`**/learn/${slug('ui')}`);
    await j.step('Paid ₹600: the course opens');
  });
  const sale = await prisma.sale.findFirstOrThrow({ where: { name: saleName('ui') } });
  await prisma.sale.update({ where: { id: sale.id }, data: { endedAt: new Date() } });
});
