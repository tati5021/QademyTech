/**
 * Coupons (FR-INS-011, FR-PAY-005): an instructor makes coupon codes for their courses, and a learner applies one at
 * checkout (API-CPN-01 to API-CPN-06, UI-98, UI-99).
 *
 * Pays through the local test checkout (those cases skip when Razorpay keys are set). The courses TB Coupon …
 * (tb-coupon-…), their instructors and coupons are made here and removed afterwards.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, prisma, waitForMail } from './helpers.mjs';

const slug = (n) => `tb-coupon-${n}`;
const s = {};
const people = {};
let sandbox = false;
let couponPct = 70;
const runTag = Date.now().toString(36).slice(-4).toUpperCase();
/** A code no other run uses: TB-<run>-<name>. */
const code = (name) => `TB${runTag}-${name}`.toUpperCase();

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
const make = (who, c) => call(who, 'POST', '/studio/coupons', { lastDay: day(30), maxUses: 10, ...c });
const pay = (who, orderId) => call(who, 'POST', '/payments/sandbox/complete', { orderId, outcome: 'paid', method: 'upi', upiApp: 'phonepe' });
const buyer = async (tag) => {
  const a = await createAccount(`coupon-${tag}`);
  s[tag] = a.session;
  return a;
};

const removeCourses = async () => {
  const where = { course: { slug: { startsWith: 'tb-coupon-' } } };
  await prisma.order.deleteMany({ where: { items: { some: where } } });
  await prisma.enrollment.deleteMany({ where });
  await prisma.course.deleteMany({ where: { slug: { startsWith: 'tb-coupon-' } } }); // their coupons go with them
};

before(async () => {
  await assertStackUp();
  await removeCourses();
  sandbox = (await api('GET', '/payments/config')).body.gateway === 'SANDBOX';
  couponPct = (await prisma.revenueShareRate.findUnique({ where: { kind: 'INSTRUCTOR_COUPON' } }))?.instructorPct ?? 70;
  for (const key of ['ann', 'bob']) {
    const a = await createAccount(`coupon-${key}`);
    s[key] = a.session;
    people[key] = { ...a, id: a.user.id };
    await prisma.user.update({
      where: { id: a.user.id },
      data: { name: `TB Coupon ${key === 'ann' ? 'Ann' : 'Bob'}`, roles: ['LEARNER', 'INSTRUCTOR'], instructorProfile: { create: { termsAcceptedAt: new Date(), termsVersion: 'test' } } },
    });
  }
  s.learner = (await createAccount('coupon-learner')).session;
  for (const [n, priceMinor, instructorId, status] of [
    ['ann', 100000, people.ann.id, 'PUBLISHED'],
    ['ann2', 49900, people.ann.id, 'PUBLISHED'],
    ['bob', 50000, people.bob.id, 'PUBLISHED'],
    ['free', 0, people.ann.id, 'PUBLISHED'],
    ['draft', 70000, people.ann.id, 'DRAFT'],
  ]) {
    await prisma.course.create({ data: { slug: slug(n), title: `TB Coupon ${n}`, priceMinor, status, instructorId } });
  }
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeCourses();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-CPN-01', async () => {
  // Only instructors, and only for their own published paid courses.
  assert.equal((await call('learner', 'GET', '/studio/coupons')).status, 403);
  assert.equal((await api('GET', '/studio/coupons')).status, 401);
  const before = await ok('ann', 'GET', '/studio/coupons');
  assert.deepEqual(before.coupons, []);
  assert.deepEqual(before.courses.map((c) => c.slug), [slug('ann'), slug('ann2')], 'published paid courses only');

  const made = await ok('ann', 'POST', '/studio/coupons', { courseSlug: slug('ann'), code: ` ${code('half').toLowerCase()} `, percentOff: 50, lastDay: day(10), maxUses: 3 });
  const c = made.coupons.find((x) => x.code === code('half'));
  assert.ok(c, 'kept in capitals');
  assert.deepEqual([c.course.slug, c.percentOff, c.amountOffMinor, c.lastDay, c.maxUses, c.usedCount, c.state], [slug('ann'), 50, null, day(10), 3, 0, 'running']);
  assert.match(c.link, new RegExp(`/courses/${slug('ann')}\\?coupon=${code('half')}$`));
  const row = await prisma.coupon.findUniqueOrThrow({ where: { code: code('half') } });
  assert.equal(row.createdById, people.ann.id);
  // The last day ends at midnight India time.
  assert.equal(row.expiresAt.toISOString(), new Date(Date.parse(`${day(11)}T00:00:00+05:30`)).toISOString());

  const refused = async (who, body, status, codeName, field) => {
    const res = await make(who, body);
    assert.equal(res.status, status, JSON.stringify(res.body));
    assert.equal(res.body.code, codeName);
    if (field) assert.ok(res.body.fields?.[field], `says what is wrong with ${field}: ${JSON.stringify(res.body)}`);
  };
  await refused('ann', { courseSlug: slug('ann'), code: code('half'), percentOff: 10 }, 409, 'COUPON_CODE_TAKEN', 'code');
  await refused('bob', { courseSlug: slug('bob'), code: code('half'), percentOff: 10 }, 409, 'COUPON_CODE_TAKEN', 'code');
  await refused('ann', { courseSlug: slug('bob'), code: code('x1'), percentOff: 10 }, 404, 'COUPON_COURSE_NOT_YOURS');
  await refused('ann', { courseSlug: slug('free'), code: code('x2'), percentOff: 10 }, 400, 'COUPON_INVALID', 'courseSlug');
  await refused('ann', { courseSlug: slug('draft'), code: code('x3'), percentOff: 10 }, 400, 'COUPON_INVALID', 'courseSlug');
  await refused('ann', { courseSlug: slug('ann'), code: 'A B', percentOff: 10 }, 400, 'COUPON_INVALID', 'code');
  await refused('ann', { courseSlug: slug('ann'), code: code('x4'), percentOff: 95 }, 400, 'COUPON_INVALID', 'discount');
  await refused('ann', { courseSlug: slug('ann'), code: code('x5'), percentOff: 10, amountOffMinor: 10000 }, 400, 'COUPON_INVALID', 'discount');
  await refused('ann', { courseSlug: slug('ann'), code: code('x6'), amountOffMinor: 100000 }, 400, 'COUPON_INVALID', 'discount');
  await refused('ann', { courseSlug: slug('ann'), code: code('x7'), percentOff: 10, lastDay: day(-1) }, 400, 'COUPON_INVALID', 'lastDay');
  await refused('ann', { courseSlug: slug('ann'), code: code('x8'), percentOff: 10, lastDay: day(400) }, 400, 'COUPON_INVALID', 'lastDay');
  await refused('ann', { courseSlug: slug('ann'), code: code('x9'), percentOff: 10, maxUses: 0 }, 400, 'COUPON_INVALID', 'maxUses');
  assert.equal(await prisma.coupon.count({ where: { code: { startsWith: `TB${runTag}-X` } } }), 0, 'nothing refused was kept');

  // Bob doesn't see Ann's coupons, and can't end them.
  assert.equal((await ok('bob', 'GET', '/studio/coupons')).coupons.length, 0);
  assert.equal((await call('bob', 'POST', `/studio/coupons/${row.id}/end`)).status, 404);
});

tc('API-CPN-02', async (t) => {
  if (needsSandbox(t)) return;
  await ok('ann', 'POST', '/studio/coupons', { courseSlug: slug('ann'), code: code('save20'), percentOff: 20, lastDay: day(5), maxUses: 5 });
  const a = await buyer('buyer2');

  const check = await ok('buyer2', 'POST', '/payments/coupon', { code: code('save20').toLowerCase(), slugs: [slug('ann')] });
  assert.deepEqual([check.code, check.label, check.discountMinor, check.totalMinor], [code('save20'), '20% off', 20000, 80000]);

  const started = await ok('buyer2', 'POST', '/payments/checkout', { slug: slug('ann'), coupon: code('save20') });
  assert.equal(started.amountMinor, 80000, 'the payment is for the price after the coupon');
  assert.deepEqual(started.coupon, { code: code('save20'), discountMinor: 20000 });
  assert.deepEqual(started.courses, [{ slug: slug('ann'), title: 'TB Coupon ann', priceMinor: 80000, discountMinor: 20000, by: 'coupon', seats: null }]);
  // The same checkout again reuses the open order; without the coupon it is another order.
  assert.equal((await ok('buyer2', 'POST', '/payments/checkout', { slug: slug('ann'), coupon: code('save20') })).orderId, started.orderId);
  const plain = await ok('buyer2', 'POST', '/payments/checkout', { slug: slug('ann') });
  assert.notEqual(plain.orderId, started.orderId);
  assert.equal(plain.amountMinor, 100000);
  assert.equal((await prisma.coupon.findUniqueOrThrow({ where: { code: code('save20') } })).usedCount, 0, 'not used until paid');

  assert.equal((await pay('buyer2', started.orderId)).body.status, 'PAID');
  const order = await prisma.order.findUniqueOrThrow({ where: { id: started.orderId }, include: { items: true, coupon: true } });
  assert.deepEqual([order.subtotalMinor, order.discountMinor, order.totalMinor, order.coupon.code], [100000, 20000, 80000, code('save20')]);
  const [item] = order.items;
  assert.deepEqual([item.priceMinor, item.discountMinor, item.saleKind, item.sharePct, item.instructorId], [80000, 20000, 'INSTRUCTOR_COUPON', couponPct, people.ann.id]);
  assert.equal(item.taxMinor + item.instructorShareMinor + item.platformShareMinor, 80000, 'split of the price paid');
  assert.equal(order.coupon.usedCount, 1);
  const line = order.invoice.lines[0];
  assert.deepEqual([line.amountMinor, line.discountMinor, line.description], [80000, 20000, `TB Coupon ann (with coupon ${code('save20')})`]);

  const history = (await ok('buyer2', 'GET', '/payments/orders')).find((o) => o.id === started.orderId);
  assert.deepEqual(history.coupon, { code: code('save20'), discountMinor: 20000 });
  assert.deepEqual(history.items[0], { slug: slug('ann'), title: 'TB Coupon ann', priceMinor: 80000, discountMinor: 20000, by: 'coupon', seats: null });
  const [mail] = await waitForMail(a.email, { subject: 'Your Qademy receipt' });
  const { text } = mail;
  assert.match(text, new RegExp(`Coupon ${code('save20')} \\(included above\\): −₹200`));
  assert.match(text, /Total paid: ₹800/);
  const mine = (await ok('ann', 'GET', '/studio/coupons')).coupons.find((c) => c.code === code('save20'));
  assert.equal(mine.usedCount, 1, 'the instructor sees the use');
});

tc('API-CPN-03', async (t) => {
  if (needsSandbox(t)) return;
  const learner = await buyer('buyer3');
  const course = await prisma.course.findUniqueOrThrow({ where: { slug: slug('ann') } });
  const add = (name, data) => prisma.coupon.create({ data: { code: code(name), courseId: course.id, createdById: people.ann.id, percentOff: 10, maxUses: 5, expiresAt: new Date(Date.now() + 86_400_000), ...data } });
  await add('old', { expiresAt: new Date(Date.now() - 1000) });
  await add('stop', { endedAt: new Date() });
  await add('gone', { maxUses: 1, usedCount: 1 });
  await ok('bob', 'POST', '/studio/coupons', { courseSlug: slug('bob'), code: code('bob'), amountOffMinor: 10000, lastDay: day(5), maxUses: 5 });

  const refused = async (who, c, slugs, status, codeName, message) => {
    const res = await call(who, 'POST', '/payments/coupon', { code: c, slugs });
    assert.equal(res.status, status, `${c}: ${JSON.stringify(res.body)}`);
    assert.equal(res.body.code, codeName);
    if (message) assert.match(res.body.message, message);
    // Checkout refuses it too, and starts nothing.
    if (slugs.length === 1 && status !== 400) {
      const buy = await call(who, 'POST', '/payments/checkout', { slug: slugs[0], coupon: c });
      assert.equal(buy.body.code, codeName, `checkout with ${c}`);
    }
  };
  await refused('buyer3', 'NOPE-NOPE', [slug('ann')], 404, 'COUPON_NOT_FOUND', /There is no coupon NOPE-NOPE/);
  await refused('buyer3', 'AB', [slug('ann')], 400, 'COUPON_BAD_CODE');
  await refused('buyer3', code('old'), [slug('ann')], 409, 'COUPON_EXPIRED', /expired on/);
  await refused('buyer3', code('stop'), [slug('ann')], 409, 'COUPON_ENDED');
  await refused('buyer3', code('gone'), [slug('ann')], 409, 'COUPON_USED_UP', /used up/);
  await refused('buyer3', code('bob'), [slug('ann')], 409, 'COUPON_NOT_FOR_COURSES', /for “TB Coupon bob”/);
  await refused('bob', code('bob'), [slug('bob')], 403, 'COUPON_OWN_COURSE');
  assert.equal(await prisma.order.count({ where: { userId: learner.user.id } }), 0, 'no order was started');

  // One use per learner.
  const first = await ok('buyer3', 'POST', '/payments/checkout', { slug: slug('bob'), coupon: code('bob') });
  assert.equal(first.amountMinor, 40000);
  assert.equal((await pay('buyer3', first.orderId)).body.status, 'PAID');
  await prisma.enrollment.deleteMany({ where: { userId: learner.user.id } }); // so the course can be bought again
  await refused('buyer3', code('bob'), [slug('bob')], 409, 'COUPON_ALREADY_USED');
  assert.equal((await call(null, 'POST', '/payments/coupon', { code: code('bob'), slugs: [slug('bob')] })).status, 401);
});

tc('API-CPN-04', async (t) => {
  if (needsSandbox(t)) return;
  await ok('ann', 'POST', '/studio/coupons', { courseSlug: slug('ann2'), code: code('cart'), amountOffMinor: 15000, lastDay: day(5), maxUses: 5 });
  await buyer('buyer4');
  for (const n of ['ann', 'ann2', 'bob']) await ok('buyer4', 'POST', '/cart', { slug: slug(n) });
  const slugs = ['ann', 'ann2', 'bob'].map(slug);
  const { totalMinor } = await ok('buyer4', 'GET', '/cart');
  assert.equal(totalMinor, 199900);

  const check = await ok('buyer4', 'POST', '/payments/coupon', { code: code('cart'), slugs });
  assert.deepEqual(check.courses.map((c) => c.discountMinor), [0, 15000, 0], 'only the course it is for');
  assert.equal(check.totalMinor, 184900);
  // The cart's total without the coupon is no longer what is paid with it.
  const stale = await call('buyer4', 'POST', '/cart/checkout', { slugs, totalMinor, coupon: code('cart') });
  assert.equal(stale.body.code, 'CART_CHANGED');
  const started = await ok('buyer4', 'POST', '/cart/checkout', { slugs, totalMinor: 184900, coupon: code('cart') });
  assert.equal(started.amountMinor, 184900);
  assert.equal((await pay('buyer4', started.orderId)).body.status, 'PAID');
  const items = await prisma.orderItem.findMany({ where: { orderId: started.orderId }, include: { course: { select: { slug: true } } } });
  const by = Object.fromEntries(items.map((i) => [i.course.slug, i]));
  assert.deepEqual([by[slug('ann2')].priceMinor, by[slug('ann2')].saleKind, by[slug('ann2')].sharePct], [34900, 'INSTRUCTOR_COUPON', couponPct]);
  assert.deepEqual([by[slug('ann')].priceMinor, by[slug('ann')].saleKind, by[slug('bob')].saleKind], [100000, 'STANDARD', 'STANDARD']);
  assert.deepEqual((await ok('buyer4', 'GET', '/cart')).items, [], 'the cart is empty');
});

tc('API-CPN-05', async (t) => {
  if (needsSandbox(t)) return;
  await ok('ann', 'POST', '/studio/coupons', { courseSlug: slug('ann'), code: code('last'), percentOff: 30, lastDay: day(5), maxUses: 1 });
  await buyer('buyer5');
  await buyer('buyer6');
  // The last use is held while one learner's checkout is open, and freed if it isn't paid in 30 minutes.
  const held = await ok('buyer5', 'POST', '/payments/checkout', { slug: slug('ann'), coupon: code('last') });
  const other = await call('buyer6', 'POST', '/payments/coupon', { code: code('last'), slugs: [slug('ann')] });
  assert.equal(other.body.code, 'COUPON_USED_UP');
  await prisma.order.update({ where: { id: held.orderId }, data: { createdAt: new Date(Date.now() - 31 * 60_000) } });
  assert.equal((await call('buyer6', 'POST', '/payments/coupon', { code: code('last'), slugs: [slug('ann')] })).status, 200);

  // Ending a coupon stops it at once.
  const coupon = await prisma.coupon.findUniqueOrThrow({ where: { code: code('last') } });
  const ended = await ok('ann', 'POST', `/studio/coupons/${coupon.id}/end`);
  assert.equal(ended.coupons.find((c) => c.code === code('last')).state, 'ended');
  assert.equal((await call('buyer6', 'POST', '/payments/coupon', { code: code('last'), slugs: [slug('ann')] })).body.code, 'COUPON_ENDED');
  // A payment already started with it is still taken, and counts.
  const late = await ok('buyer6', 'POST', '/payments/checkout', { slug: slug('ann') });
  assert.equal(late.coupon, null);
  assert.equal((await pay('buyer5', held.orderId)).body.status, 'PAID');
  assert.equal((await prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } })).usedCount, 1);
});

tc('API-CPN-06', async (t) => {
  if (needsSandbox(t)) return;
  // Admin › Transactions shows the coupon and its discount, in the list and the CSV.
  const { TEST_FINANCE } = await import('@qademy/db/dist/test-fixtures.js');
  const { login } = await import('./helpers.mjs');
  s.finance = (await login(TEST_FINANCE.email, TEST_FINANCE.password)).session.value;
  const order = await prisma.order.findFirstOrThrow({ where: { coupon: { code: code('save20') }, status: 'PAID' } });
  const page = await ok('finance', 'GET', `/admin/transactions?q=${encodeURIComponent(order.invoiceNumber)}`);
  const row = page.items.find((o) => o.id === order.id);
  assert.deepEqual([row.coupon, row.discountMinor, row.items[0].discountMinor, row.items[0].priceMinor], [code('save20'), 20000, 20000, 80000]);
  const csv = await api('GET', `/admin/transactions/export?q=${encodeURIComponent(order.invoiceNumber)}`, { session: s.finance });
  assert.equal(csv.status, 200);
  const text = String(csv.body);
  assert.match(text, /Coupon/);
  assert.match(text, new RegExp(`"${code('save20')}","TB Coupon ann","TB Coupon Ann",800\\.00,200\\.00,`));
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

tc('UI-98', async () => {
  await run('UI-98', { session: s.ann }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/instructor');
    await main.getByRole('link', { name: 'Coupons', exact: true }).click();
    await main.getByRole('heading', { name: 'Coupons', level: 1 }).waitFor();
    await settle(p);
    await j.step('An instructor opens Coupons from My courses');

    await main.getByLabel('Course').selectOption(slug('ann2'));
    await main.getByLabel('Code').fill(code('ui').toLowerCase());
    await main.getByRole('radio', { name: 'Percentage off' }).check();
    await main.getByRole('spinbutton', { name: 'Percentage off' }).fill('95');
    await main.getByLabel('Last day it can be used').fill(day(14));
    await main.getByRole('button', { name: 'Make coupon' }).click();
    await main.getByText('A percentage from 1 to 90.').waitFor();
    await j.step('95% is refused, with the reason by the field');

    await main.getByRole('spinbutton', { name: 'Percentage off' }).fill('25');
    await main.getByText('Learners pay ₹375 instead of ₹499.').waitFor();
    await main.getByRole('button', { name: 'Make coupon' }).click();
    await main.getByText(`Coupon ${code('ui')} is ready: 25% off “TB Coupon ann2”.`).waitFor();
    const row = main.getByRole('region', { name: 'Your coupons' }).getByRole('row').filter({ hasText: code('ui') });
    await row.waitFor();
    assert.match(await row.innerText(), /25% off[\s\S]*Pays ₹375 of ₹499[\s\S]*0 of 100[\s\S]*Running/);
    await row.scrollIntoViewIfNeeded();
    await j.step('25% is saved: the coupon is listed as running, with what learners pay');

    const violations = await axeViolations(p);
    assert.deepEqual(violations, [], describeViolations(violations));
  });
});

tc('UI-99', async (t) => {
  if (needsSandbox(t)) return;
  const a = await buyer('buyer9');
  await run('UI-99', { session: a.session }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    // The shared link applies the coupon on the course page.
    await j.go(`/courses/${slug('ann2')}?coupon=${code('ui')}`);
    await main.getByText(`${code('ui')} applied: 25% off, you save ₹124.`).waitFor();
    const buy = main.getByRole('button', { name: /^Buy for ₹375/ });
    await buy.waitFor();
    await settle(p);
    await j.step('A learner opens the shared link: the coupon is applied and the price is ₹375');

    let violations = await axeViolations(p);
    assert.deepEqual(violations, [], describeViolations(violations));

    // Removing it, then a code that isn't for this course.
    await main.getByRole('button', { name: `Remove coupon ${code('ui')}` }).click();
    await main.getByRole('button', { name: 'Buy for ₹499' }).waitFor();
    await main.getByLabel('Coupon code').fill(code('bob'));
    await main.getByRole('button', { name: 'Apply' }).click();
    await main.getByText(`Coupon ${code('bob')} is for “TB Coupon bob”, which you aren’t buying.`).waitFor();
    await j.step('Another course’s coupon is refused, with the reason');

    await main.getByLabel('Coupon code').fill(code('ui').toLowerCase());
    await main.getByRole('button', { name: 'Apply' }).click();
    await buy.click();
    const dialog = p.getByRole('dialog');
    await dialog.getByText('₹375').first().waitFor();
    await j.step('The test checkout asks for ₹375');
    await dialog.getByRole('button', { name: /^Pay ₹375/ }).click();
    await p.waitForURL(`**/learn/${slug('ann2')}`);
    await j.step('Paid: the course opens');

    await j.go('/purchases');
    const row = main.getByRole('row').filter({ hasText: 'TB Coupon ann2' });
    await row.waitFor();
    assert.match(await row.innerText(), new RegExp(`₹375[\\s\\S]*₹124 off with ${code('ui')}`));
    await settle(p);
    await j.step('Purchases shows the coupon and what it took off');
    violations = await axeViolations(p);
    assert.deepEqual(violations, [], describeViolations(violations));
  });
});
