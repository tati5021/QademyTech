/**
 * The cart (FR-PAY-001): adding and removing courses, one payment for all of them, and what happens when the courses
 * change meanwhile (API-PAY-10 to API-PAY-13, UI-79, UI-80).
 *
 * Pays through the local test checkout, which the API uses when no Razorpay keys are set (otherwise those cases skip).
 * The courses TB Cart … (tb-cart-…) are made here and removed afterwards; the browser cases buy real catalog courses
 * with test accounts.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { CART_LIMIT } from '@qademy/shared';
import { pdfText } from '../scripts/pdf-text.mjs';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, MOBILE, playerFrame, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, inbox, prisma, waitForMail, WEB } from './helpers.mjs';

const slug = (n) => `tb-cart-${n}`;
const price = (n) => 10000 + n * 100;
const ids = {};
let sandbox = false;

const call = (who, method, path, body) => api(method, path, { session: who?.session, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const add = (who, n) => ok(who, 'POST', '/cart', { slug: slug(n) });
const cart = (who) => ok(who, 'GET', '/cart');
const slugs = (c) => c.items.map((i) => i.slug);
const checkout = (who, ns, totalMinor) => call(who, 'POST', '/cart/checkout', { slugs: ns.map(slug), totalMinor: totalMinor ?? ns.reduce((t, n) => t + price(n), 0) });
const complete = (who, orderId, outcome = 'paid') => ok(who, 'POST', '/payments/sandbox/complete', { orderId, outcome, method: 'upi', upiApp: 'phonepe' });
const setCourse = (n, data) => prisma.course.update({ where: { slug: slug(n) }, data });
const userId = (who) => prisma.user.findUniqueOrThrow({ where: { email: who.email } }).then((u) => u.id);
const has = async (who, n) => (await prisma.enrollment.count({ where: { userId: await userId(who), course: { slug: slug(n) } } })) === 1;
const needsSandbox = (t) => {
  if (!sandbox) t.skip('Razorpay keys are set, so the test checkout is off');
  return !sandbox;
};
const removeCourses = async () => {
  const where = { course: { slug: { startsWith: 'tb-cart-' } } };
  await prisma.order.deleteMany({ where: { items: { some: where } } });
  await prisma.enrollment.deleteMany({ where });
  await prisma.course.deleteMany({ where: { slug: { startsWith: 'tb-cart-' } } });
};

before(async () => {
  await assertStackUp();
  await removeCourses();
  sandbox = (await api('GET', '/payments/config')).body.gateway === 'SANDBOX';
  const teacher = await prisma.user.findUniqueOrThrow({ where: { email: 'instructor@qademy.test' } });
  for (let n = 1; n <= CART_LIMIT + 1; n++) {
    const c = await prisma.course.create({ data: { slug: slug(n), title: `TB Cart ${n}`, priceMinor: price(n), status: 'PUBLISHED', instructorId: teacher.id } });
    ids[n] = c.id;
  }
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await cleanUp();
  await removeCourses();
  await prisma.$disconnect();
});

tc('API-PAY-10', async () => {
  const [a, b] = [await createAccount('cart-a'), await createAccount('cart-b')];
  assert.deepEqual(await cart(a), { items: [], count: 0, totalMinor: 0, currency: 'INR' });
  await add(a, 1);
  const two = await add(a, 2);
  assert.deepEqual([slugs(two), two.count, two.totalMinor], [[slug(1), slug(2)], 2, price(1) + price(2)]);
  assert.deepEqual({ ...two.items[0], level: null }, {
    slug: slug(1), title: 'TB Cart 1', instructor: 'Test Instructor', level: null, subcategory: null, thumbnailUrl: null, state: 'buy', priceMinor: price(1), currency: 'INR', previousPriceMinor: null, sale: null,
  });
  assert.deepEqual(await add(a, 1), two, 'adding it again changes nothing');
  assert.equal((await cart(b)).count, 0, 'each learner has their own');
  await ok(b, 'DELETE', `/cart/${slug(1)}`);
  assert.equal((await cart(a)).count, 2, 'and only changes their own');
  assert.deepEqual(slugs(await ok(a, 'DELETE', `/cart/${slug(1)}`)), [slug(2)]);
  assert.deepEqual(slugs(await ok(a, 'DELETE', `/cart/${slug(1)}`)), [slug(2)], 'removing it again changes nothing');

  for (const [method, path, body] of [['GET', '/cart'], ['POST', '/cart', { slug: slug(1) }], ['DELETE', `/cart/${slug(1)}`], ['POST', '/cart/checkout', { slugs: [], totalMinor: 0 }]]) {
    const res = await call(null, method, path, body);
    assert.deepEqual([res.status, res.body.code], [401, 'NOT_SIGNED_IN'], `${method} ${path}`);
  }
  await setCourse(3, { priceMinor: 0 });
  await setCourse(4, { status: 'UNPUBLISHED' });
  await prisma.enrollment.create({ data: { userId: await userId(a), courseId: ids[5] } });
  for (const [what, status, code] of [['no-such-course', 404, 'COURSE_NOT_FOUND'], [slug(4), 404, 'COURSE_NOT_FOUND'], [slug(3), 400, 'FREE_COURSE'], [slug(5), 409, 'ALREADY_ENROLLED'], ['../Bad', 400, undefined]]) {
    const res = await call(a, 'POST', '/cart', { slug: what });
    assert.equal(res.status, status, what);
    if (code) assert.equal(res.body.code, code);
  }
  await setCourse(3, { priceMinor: price(3) });
  await setCourse(4, { status: 'PUBLISHED' });

  for (let n = 1; n <= CART_LIMIT; n++) await add(b, n);
  const full = await call(b, 'POST', '/cart', { slug: slug(CART_LIMIT + 1) });
  assert.deepEqual([full.status, full.body.code], [409, 'CART_FULL']);
  assert.equal((await add(b, 1)).count, CART_LIMIT, 'one already there is fine');
});

tc('API-PAY-11', async (t) => {
  if (needsSandbox(t)) return;
  const a = await createAccount('cart-buy');
  for (const n of [1, 2, 3]) await add(a, n);
  const started = await checkout(a, [3, 1, 2]);
  assert.equal(started.status, 200, JSON.stringify(started.body));
  const total = price(1) + price(2) + price(3);
  assert.deepEqual([started.body.amountMinor, started.body.courses.map((c) => c.slug)], [total, [slug(1), slug(2), slug(3)]]);
  assert.equal((await checkout(a, [1, 2, 3])).body.orderId, started.body.orderId, 'the open order is reused');
  assert.equal((await cart(a)).count, 3, 'still there until paid');

  const failed = await complete(a, started.body.orderId, 'failed');
  assert.deepEqual([failed.status, (await cart(a)).count, await has(a, 1)], ['FAILED', 3, false]);
  const before = (await prisma.course.findUniqueOrThrow({ where: { slug: slug(2) } })).enrollmentCount;
  const { orderId } = (await checkout(a, [1, 2, 3])).body;
  assert.notEqual(orderId, started.body.orderId);
  const paid = await complete(a, orderId);
  assert.deepEqual([paid.status, paid.courses.map((c) => c.slug).sort()], ['PAID', [slug(1), slug(2), slug(3)]]);
  for (const n of [1, 2, 3]) assert.ok(await has(a, n), `enrolled in ${slug(n)}`);
  assert.equal((await prisma.course.findUniqueOrThrow({ where: { slug: slug(2) } })).enrollmentCount, before + 1);
  assert.equal((await cart(a)).count, 0, 'bought courses leave the cart');

  // One order, one receipt and one invoice for all three.
  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
  assert.deepEqual([order.totalMinor, order.subtotalMinor, order.items.map((i) => i.priceMinor).sort()], [total, total, [price(1), price(2), price(3)]]);
  assert.equal(order.invoice.lines.length, 3);
  assert.equal(order.invoice.totals.amountMinor, total);
  const listed = (await ok(a, 'GET', '/payments/orders')).find((o) => o.id === orderId);
  assert.equal(listed.items.length, 3);
  const [mail] = await waitForMail(a.email, { subject: 'receipt' });
  assert.match(mail.subject, /Your Qademy receipt for 3 courses/);
  for (const text of ['TB Cart 1: ₹101', 'TB Cart 2: ₹102', 'TB Cart 3: ₹103', 'Total paid: ₹306', '/my-learning']) assert.ok(mail.text.includes(text), text);
  const pdf = pdfText(Buffer.from(await (await fetch(mail.attachments[0].url)).arrayBuffer()));
  for (const n of [1, 2, 3]) assert.ok(pdf.includes(`TB Cart ${n}`), `the invoice lists TB Cart ${n}`);

  await complete(a, orderId);
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal((await inbox(a.email, 'receipt')).length, 1, 'confirming twice sends one receipt');
});

tc('API-PAY-12', async (t) => {
  if (needsSandbox(t)) return;
  const a = await createAccount('cart-change');
  for (const n of [6, 7, 8]) await add(a, n);
  const orders = async () => prisma.order.count({ where: { userId: await userId(a) } });
  const refused = async (ns, total, what) => {
    const res = await checkout(a, ns, total);
    assert.deepEqual([res.status, res.body.code], [409, 'CART_CHANGED'], what);
  };
  await refused([6, 7], undefined, 'a course added in another window');
  await refused([6, 7, 8], 100, 'a total that was never shown');
  await setCourse(6, { priceMinor: 20000 });
  await refused([6, 7, 8], undefined, 'a new price');
  let now = await cart(a);
  assert.deepEqual([now.items[0].priceMinor, now.items[0].previousPriceMinor, now.totalMinor], [20000, price(6), 20000 + price(7) + price(8)]);

  // Free or unpublished since: shown, but not paid for.
  await setCourse(7, { status: 'UNPUBLISHED' });
  await setCourse(8, { priceMinor: 0 });
  now = await cart(a);
  assert.deepEqual([now.items.map((i) => i.state), now.count, now.totalMinor], [['buy', 'unavailable', 'free'], 3, 20000]);
  await refused([6, 7, 8], 20000, 'courses that cannot be bought');
  assert.equal(await orders(), 0, 'nothing was started');
  const { orderId, amountMinor } = (await checkout(a, [6], 20000)).body;
  assert.equal(amountMinor, 20000);
  await complete(a, orderId);
  assert.deepEqual(slugs(await cart(a)), [slug(7), slug(8)], 'the others stay');
  const empty = await checkout(a, [], 0);
  assert.deepEqual([empty.status, empty.body.code], [400, 'CART_EMPTY']);
  assert.deepEqual(slugs(await ok(a, 'DELETE', `/cart/${slug(7)}`)), [slug(8)], 'an unpublished course can be removed');
  for (const body of [{}, { slugs: 'x', totalMinor: 1 }, { slugs: ['../x'], totalMinor: 1 }, { slugs: [slug(6)], totalMinor: -1 }, { slugs: [slug(6)], totalMinor: 1.5 }]) {
    assert.equal((await call(a, 'POST', '/cart/checkout', body)).status, 400, JSON.stringify(body));
  }
  await setCourse(6, { priceMinor: price(6) });
  await setCourse(7, { status: 'PUBLISHED' });
  await setCourse(8, { priceMinor: price(8) });
});

tc('API-PAY-13', async (t) => {
  if (needsSandbox(t)) return;
  const a = await createAccount('cart-out');
  for (const n of [9, 10, 11]) await add(a, n);
  // Bought from its own page: out of the cart, the rest stays.
  const single = await ok(a, 'POST', '/payments/checkout', { slug: slug(9) });
  await complete(a, single.orderId);
  assert.deepEqual(slugs(await cart(a)), [slug(10), slug(11)]);
  // Free since, and enrolled in.
  await setCourse(10, { priceMinor: 0 });
  await ok(a, 'POST', '/learning/enrollments', { slug: slug(10) });
  assert.deepEqual(slugs(await cart(a)), [slug(11)]);
  assert.equal(await prisma.cartItem.count({ where: { userId: await userId(a) } }), 1, 'really gone, not just hidden');
  await setCourse(10, { priceMinor: price(10) });

  // Open orders with the same total are told apart by their courses.
  const b = await createAccount('cart-same');
  await setCourse(12, { priceMinor: price(11) });
  const one = await ok(b, 'POST', '/payments/checkout', { slug: slug(11) });
  const other = await ok(b, 'POST', '/payments/checkout', { slug: slug(12) });
  assert.notEqual(one.orderId, other.orderId);
  assert.deepEqual(other.courses.map((c) => c.slug), [slug(12)]);
  await setCourse(12, { priceMinor: price(12) });

  // Another learner can't pay or see the order of this cart.
  const { orderId } = (await checkout(a, [11])).body;
  assert.equal((await call(b, 'POST', '/payments/sandbox/complete', { orderId, outcome: 'paid', method: 'upi', upiApp: 'phonepe' })).status, 404);
  assert.equal(await has(a, 11), false);
});

/** Run a browser journey and always close it, also when a check fails. */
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
const noAxe = async (j, what) => {
  for (const colorScheme of ['dark', 'light']) {
    await j.page.emulateMedia({ colorScheme });
    await j.page.waitForTimeout(300);
    const found = await axeViolations(j.page);
    assert.equal(found.length, 0, `${what}, ${colorScheme}: ${describeViolations(found)}`);
  }
};

const A = ['python-essentials-1', 'Python Essentials 1'];
const B = ['cpp-essentials-1', 'C++ Essentials 1'];

tc('UI-79', async (t) => {
  if (needsSandbox(t)) return;
  const C = await prisma.course.findFirstOrThrow({ where: { status: 'PUBLISHED', priceMinor: { gt: 0 }, slug: { notIn: [A[0], B[0]], not: { startsWith: 'tb-' } } }, orderBy: { slug: 'asc' } });
  const a = await createAccount('cart-ui');
  await run('UI-79', { session: a.session }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    const header = p.getByRole('navigation', { name: 'Main' });
    await j.go(`/courses/${A[0]}`);
    await main.getByRole('button', { name: 'Add to cart' }).click();
    await main.getByRole('link', { name: 'Go to cart' }).waitFor();
    await header.getByRole('link', { name: 'Cart, 1 course', exact: true }).waitFor();
    await j.step('Add to cart on a course page: the header counts it, and the button leads to the cart');
    for (const s of [B[0], C.slug]) {
      await j.go(`/courses/${s}`);
      await main.getByRole('button', { name: 'Add to cart' }).click();
      await main.getByRole('link', { name: 'Go to cart' }).waitFor();
    }
    await header.getByRole('link', { name: 'Cart, 3 courses' }).hover();
    await header.getByRole('link', { name: 'Go to cart' }).waitFor();
    await j.step('Three courses: the cart menu in the header lists them with the total');
    await header.getByRole('link', { name: 'Go to cart' }).click();
    await p.waitForURL('**/cart');
    await p.mouse.move(300, 700);
    await settle(p);
    assert.equal(await main.getByRole('list', { name: 'Courses in your cart' }).getByRole('heading').count(), 3);
    await noAxe(j, 'cart');

    await main.getByRole('button', { name: `Remove ${C.title}` }).click();
    await main.getByText(`Removed “${C.title}” from your cart.`).waitFor();
    await header.getByRole('link', { name: 'Cart, 2 courses' }).waitFor();
    await main.getByText('₹1,250', { exact: true }).waitFor();
    await j.step('Remove one: the total is now ₹1,250 for two courses');

    const buy = main.getByRole('button', { name: 'Buy 2 courses' });
    const dialog = p.getByRole('dialog');
    await buy.click();
    await dialog.getByText(A[1]).waitFor();
    await dialog.getByText(B[1]).waitFor();
    await j.step('One checkout for both courses');
    await dialog.getByRole('button', { name: 'Simulate a failed payment' }).click();
    await main.getByText('you have not been charged').waitFor();
    assert.equal(await main.getByRole('list', { name: 'Courses in your cart' }).getByRole('heading').count(), 2, 'the cart is kept');
    await buy.click();
    await dialog.getByRole('button', { name: 'Pay ₹1,250 (test)' }).click();
    await main.getByRole('heading', { name: 'Thank you for your purchase' }).waitFor();
    await header.getByRole('link', { name: 'Cart', exact: true }).waitFor();
    await j.step('After a failed try, paid: enrolled in both, and the cart is empty');
    await main.getByRole('link', { name: `Start learning: ${B[1]}` }).click();
    await p.waitForURL(`**/learn/${B[0]}**`);
    await playerFrame(p);
    await j.go('/purchases');
    const row = main.getByRole('row').filter({ hasText: A[1] }).filter({ hasText: 'Paid' }).first();
    assert.match(await row.innerText(), /C\+\+ Essentials 1[\s\S]*₹1,250/);
    await j.step('Purchases: one order with both courses and one invoice');
  });
});

tc('UI-80', async (t) => {
  if (needsSandbox(t)) return;
  const a = await createAccount('cart-guest');
  await run('UI-80', { viewport: MOBILE }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go(`/courses/${A[0]}`);
    await main.getByRole('link', { name: 'Add to cart' }).click();
    await p.waitForURL('**/login?next=*');
    await p.getByLabel('Email', { exact: true }).fill(a.email);
    await p.getByRole('button', { name: 'Continue', exact: true }).click();
    await p.getByLabel('Password', { exact: true }).fill(a.password);
    await p.getByRole('button', { name: /^Log in/ }).click();
    await main.getByText(`Added “${A[1]}” to your cart.`).waitFor();
    await p.waitForURL((url) => url.pathname === '/cart' && !url.search);
    const extra = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(extra <= 0, `fits a phone (${extra} px over)`);
    await j.step('A visitor adds a course, logs in, and finds it in the cart (phone)');

    // The price changes while the page is open: the learner sees it before paying.
    await add(a, 13);
    await p.reload();
    await settle(p);
    await setCourse(13, { priceMinor: 5000 });
    await main.getByRole('button', { name: 'Buy 2 courses' }).click();
    await main.getByText('Your cart has changed. Check the courses and the total').waitFor();
    await main.getByText('The price has gone down from ₹113 since you added it.').waitFor();
    await main.getByText('₹800', { exact: true }).waitFor();
    await main.getByText('Your cart has changed').scrollIntoViewIfNeeded();
    await j.step('A price changed meanwhile: nothing is charged, and the new total is shown');
    await setCourse(13, { status: 'UNPUBLISHED' });
    await p.reload();
    await main.getByText('No longer available. It is not part of your total.').waitFor();
    await main.getByRole('button', { name: 'Buy 1 course' }).waitFor();
    await j.step('A course taken down is marked, and left out of the total');
    for (const name of ['TB Cart 13', A[1]]) {
      await main.getByRole('button', { name: `Remove ${name}` }).click();
      await main.getByText(`Removed “${name}” from your cart.`).waitFor();
    }
    await main.getByText('Your cart is empty').waitFor();
    await j.step('With both removed, the cart is empty');
    assert.equal((await fetch(`${WEB}/cart`, { redirect: 'manual' })).status, 200);
  });
});
