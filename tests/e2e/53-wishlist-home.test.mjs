/**
 * The wishlist (FR-DSC-006) and the home page's rows of real courses (FR-DSC-007): adding and removing courses, which
 * leave it on enrolling or buying; Trending, Bestsellers, New courses and the skill tabs, and the Bestseller badge
 * (API-WSH-01 to API-WSH-03, API-HOM-01, API-HOM-02, UI-110, UI-111).
 *
 * Courses (tb-hom-*) in their own top-level category, an instructor and throwaway learners are made directly in the
 * database, with enrolments and paid orders as needed; everything is deleted afterwards.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, prisma } from './helpers.mjs';

const PAID = 'tb-hom-paid';
const FREE = 'tb-hom-free';
const OLD = 'tb-hom-old';
const DRAFT = 'tb-hom-draft';
const CAT = 'tb-hom-category';
const FILL = 'tb-hom-fill-';
const s = {};
const people = {};
const ids = {};

const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const daysAgo = (d) => new Date(Date.now() - d * 86_400_000);

const removeAll = async () => {
  const courses = await prisma.course.findMany({ where: { OR: [{ slug: { in: [PAID, FREE, OLD, DRAFT] } }, { slug: { startsWith: FILL } }] }, select: { id: true } });
  const cid = courses.map((c) => c.id);
  await prisma.order.deleteMany({ where: { items: { some: { courseId: { in: cid } } } } });
  await prisma.cartItem.deleteMany({ where: { courseId: { in: cid } } });
  await prisma.enrollment.deleteMany({ where: { courseId: { in: cid } } });
  await prisma.course.deleteMany({ where: { id: { in: cid } } });
  await prisma.category.deleteMany({ where: { slug: CAT } });
};

/** A paid (or refunded) order for one course, made directly. */
const order = (userId, courseId, status = 'PAID') =>
  prisma.order.create({
    data: {
      userId,
      status,
      gateway: 'SANDBOX',
      subtotalMinor: 49900,
      totalMinor: 49900,
      currency: 'INR',
      paidAt: new Date(),
      items: { create: [{ courseId, priceMinor: 49900, instructorShareMinor: 24950, platformShareMinor: 24950 }] },
    },
  });

before(async () => {
  await assertStackUp();
  await removeAll();
  for (const key of ['teacher', 'ann', 'bob', 'buyer', ...Array.from({ length: 5 }, (_, i) => `l${i}`)]) {
    const a = await createAccount(`hom-${key}`);
    s[key] = a.session;
    people[key] = { id: a.user.id, email: a.email };
  }
  await prisma.user.update({ where: { id: people.teacher.id }, data: { name: 'TB Home Teacher', roles: ['LEARNER', 'INSTRUCTOR'] } });
  const cat = await prisma.category.create({ data: { slug: CAT, name: 'TB Home Topics', position: 999 } });
  const course = (slug, title, priceMinor, status, publishedAt) =>
    prisma.course.create({ data: { slug, title, priceMinor, status, publishedAt, categoryId: cat.id, instructorId: people.teacher.id }, select: { id: true } });
  ids.paid = (await course(PAID, 'TB Home Paid Course', 49900, 'PUBLISHED', daysAgo(1))).id;
  ids.free = (await course(FREE, 'TB Home Free Course', 0, 'PUBLISHED', daysAgo(2))).id;
  ids.old = (await course(OLD, 'TB Home Old Course', 49900, 'PUBLISHED', daysAgo(200))).id;
  ids.draft = (await course(DRAFT, 'TB Home Draft Course', 49900, 'DRAFT', null)).id;
  // Learners lately: five on the paid course, one on the free one; the old one's were 40 days ago.
  for (let i = 0; i < 5; i++) await prisma.enrollment.create({ data: { userId: people[`l${i}`].id, courseId: ids.paid } });
  await prisma.enrollment.create({ data: { userId: people.l0.id, courseId: ids.free } });
  for (let i = 0; i < 3; i++) await prisma.enrollment.create({ data: { userId: people[`l${i}`].id, courseId: ids.old, createdAt: daysAgo(40) } });
  await prisma.course.update({ where: { id: ids.paid }, data: { enrollmentCount: 5 } });
  await prisma.course.update({ where: { id: ids.free }, data: { enrollmentCount: 1 } });
  await prisma.course.update({ where: { id: ids.old }, data: { enrollmentCount: 3 } });
  // Sales: three paid on the paid course (a bestseller); two paid and two refunded on the old one (not).
  for (let i = 0; i < 3; i++) await order(people[`l${i}`].id, ids.paid);
  for (let i = 0; i < 2; i++) await order(people[`l${i}`].id, ids.old);
  for (let i = 2; i < 4; i++) await order(people[`l${i}`].id, ids.old, 'REFUNDED');
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-WSH-01', async () => {
  assert.equal((await call(null, 'GET', '/wishlist')).status, 401);
  assert.equal((await call(null, 'PUT', `/wishlist/${PAID}`)).status, 401);
  assert.equal((await call('ann', 'PUT', '/wishlist/tb-hom-nothing')).body.code, 'COURSE_NOT_FOUND');
  assert.equal((await call('ann', 'PUT', `/wishlist/${DRAFT}`)).body.code, 'COURSE_NOT_FOUND', 'a draft');
  assert.equal((await call('l0', 'PUT', `/wishlist/${PAID}`)).body.code, 'ALREADY_ENROLLED');
  assert.deepEqual(await ok('ann', 'GET', '/wishlist/slugs'), { slugs: [] });

  // Added, newest first; adding again changes nothing.
  assert.deepEqual(await ok('ann', 'PUT', `/wishlist/${PAID}`), { slugs: [PAID] });
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(await ok('ann', 'PUT', `/wishlist/${FREE}`), { slugs: [FREE, PAID] });
  assert.deepEqual(await ok('ann', 'PUT', `/wishlist/${PAID}`), { slugs: [FREE, PAID] });
  const list = await ok('ann', 'GET', '/wishlist');
  assert.deepEqual(list.courses.map((c) => [c.slug, c.inCart, c.bestseller]), [[FREE, false, false], [PAID, false, true]]);
  assert.equal(list.courses[1].title, 'TB Home Paid Course');
  assert.equal(list.courses[1].instructor, 'TB Home Teacher');
  assert.ok(Date.parse(list.courses[1].addedAt));
  // In the cart, it says so.
  await ok('ann', 'POST', '/cart', { slug: PAID });
  assert.equal((await ok('ann', 'GET', '/wishlist')).courses.find((c) => c.slug === PAID).inCart, true);
  // Unpublished, it drops out of sight, and comes back with the course.
  await prisma.course.update({ where: { id: ids.paid }, data: { status: 'UNPUBLISHED' } });
  assert.deepEqual(await ok('ann', 'GET', '/wishlist/slugs'), { slugs: [FREE] });
  await prisma.course.update({ where: { id: ids.paid }, data: { status: 'PUBLISHED' } });
  assert.deepEqual(await ok('ann', 'GET', '/wishlist/slugs'), { slugs: [FREE, PAID] });
  // Taken off; taking it off again changes nothing. Others' wishlists are their own.
  assert.deepEqual(await ok('ann', 'DELETE', `/wishlist/${FREE}`), { slugs: [PAID] });
  assert.deepEqual(await ok('ann', 'DELETE', `/wishlist/${FREE}`), { slugs: [PAID] });
  assert.deepEqual(await ok('bob', 'GET', '/wishlist'), { courses: [] });
  await ok('ann', 'DELETE', `/cart/${PAID}`);
});

tc('API-WSH-02', async () => {
  // Enrolling in a free course takes it off.
  await ok('bob', 'PUT', `/wishlist/${FREE}`);
  await ok('bob', 'PUT', `/wishlist/${PAID}`);
  await ok('bob', 'POST', '/learning/enrollments', { slug: FREE });
  assert.deepEqual(await ok('bob', 'GET', '/wishlist/slugs'), { slugs: [PAID] });
  // Buying a paid course takes it off too.
  await ok('buyer', 'PUT', `/wishlist/${PAID}`);
  const sandbox = (await api('GET', '/payments/config')).body.gateway === 'SANDBOX';
  if (sandbox) {
    const started = await ok('buyer', 'POST', '/payments/checkout', { slug: PAID });
    await ok('buyer', 'POST', '/payments/sandbox/complete', { orderId: started.orderId, outcome: 'paid', method: 'upi', upiApp: 'phonepe' });
    assert.deepEqual(await ok('buyer', 'GET', '/wishlist/slugs'), { slugs: [] });
    assert.equal((await call('buyer', 'PUT', `/wishlist/${PAID}`)).body.code, 'ALREADY_ENROLLED');
  }
});

tc('API-WSH-03', async () => {
  // At most 200 courses on a wishlist (drafts on it count, though they don't show).
  const teacher = people.teacher.id;
  await prisma.course.createMany({ data: Array.from({ length: 200 }, (_, i) => ({ slug: `${FILL}${i}`, title: `TB Fill ${i}`, instructorId: teacher })) });
  const fill = await prisma.course.findMany({ where: { slug: { startsWith: FILL } }, select: { id: true } });
  await prisma.wishlistItem.createMany({ data: fill.map((c) => ({ userId: people.l4.id, courseId: c.id })) });
  const full = await call('l4', 'PUT', `/wishlist/${FREE}`);
  assert.deepEqual([full.status, full.body.code], [409, 'WISHLIST_FULL']);
  assert.match(full.body.message, /200 courses/);
  await prisma.wishlistItem.deleteMany({ where: { userId: people.l4.id, courseId: fill[0].id } });
  await ok('l4', 'PUT', `/wishlist/${FREE}`);
  assert.deepEqual(await ok('l4', 'GET', '/wishlist/slugs'), { slugs: [FREE] });
  // A course deleted for good leaves every wishlist.
  await prisma.course.deleteMany({ where: { slug: { startsWith: FILL } } });
  assert.equal(await prisma.wishlistItem.count({ where: { userId: people.l4.id } }), 1);
});

tc('API-HOM-01', async () => {
  const home = await ok(null, 'GET', '/catalog/home');
  const slugs = (list) => list.map((c) => c.slug);
  for (const row of [home.trending, home.bestsellers, home.newest]) {
    assert.ok(row.length <= 10);
    assert.ok(!slugs(row).includes(DRAFT));
  }
  // Trending: enrolments in the last 30 days, most first.
  assert.ok(slugs(home.trending).includes(PAID) && slugs(home.trending).includes(FREE));
  assert.ok(slugs(home.trending).indexOf(PAID) < slugs(home.trending).indexOf(FREE));
  assert.ok(!slugs(home.trending).includes(OLD), 'its enrolments were 40 days ago');
  // Bestsellers: at least 3 paid purchases, refunds not counted.
  assert.ok(slugs(home.bestsellers).includes(PAID));
  assert.ok(!slugs(home.bestsellers).includes(OLD));
  assert.ok(home.bestsellers.every((c) => c.bestseller));
  // New: published in the last 90 days, newest first.
  assert.ok(slugs(home.newest).includes(PAID) || home.newest.length === 10);
  assert.ok(!slugs(home.newest).includes(OLD));
  const when = await prisma.course.findMany({ where: { slug: { in: slugs(home.newest) } }, select: { slug: true, publishedAt: true } });
  const at = new Map(when.map((c) => [c.slug, c.publishedAt.getTime()]));
  assert.deepEqual(slugs(home.newest), [...slugs(home.newest)].sort((a, b) => at.get(b) - at.get(a)));
  // Skill tabs: top-level categories with published courses, most courses first; each tab's courses, most learners first.
  assert.ok(home.categories.length <= 6);
  const counts = home.categories.map((c) => c.courses.length);
  for (const tab of home.categories) assert.deepEqual(tab.courses.map((c) => c.enrollmentCount), [...tab.courses.map((c) => c.enrollmentCount)].sort((a, b) => b - a));
  assert.ok(counts.length > 0);
  const ours = home.categories.find((c) => c.slug === CAT);
  if (ours) assert.deepEqual(slugs(ours.courses), [PAID, OLD, FREE]);
});

tc('API-HOM-02', async () => {
  // The Bestseller badge shows in the catalog and on the course page.
  const list = await ok(null, 'GET', `/catalog/courses?category=${CAT}`);
  assert.deepEqual(list.courses.map((c) => [c.slug, c.bestseller]).sort(), [[FREE, false], [OLD, false], [PAID, true]]);
  assert.equal((await ok(null, 'GET', `/catalog/courses/${PAID}`)).bestseller, true);
  assert.equal((await ok(null, 'GET', `/catalog/courses/${OLD}`)).bestseller, false);
  // A third paid sale of the old course makes it one; refunds still don't count.
  await order(people.l2.id, ids.old);
  assert.equal((await ok(null, 'GET', `/catalog/courses/${OLD}`)).bestseller, true);
  await prisma.order.deleteMany({ where: { userId: people.l2.id, items: { some: { courseId: ids.old } }, status: 'PAID' } });
  assert.equal((await ok(null, 'GET', `/catalog/courses/${OLD}`)).bestseller, false);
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

tc('UI-110', async () => {
  await run('UI-110', { session: s.bob }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await prisma.wishlistItem.deleteMany({ where: { userId: people.bob.id } });
    await j.go(`/courses?category=${CAT}`);
    const card = main.getByRole('article').filter({ hasText: 'TB Home Old Course' });
    await card.getByRole('button', { name: 'Wishlist TB Home Old Course' }).click();
    await card.getByRole('button', { name: 'Wishlist TB Home Old Course', pressed: true }).waitFor();
    await p.getByRole('status').filter({ hasText: 'Added TB Home Old Course to your wishlist.' }).waitFor();
    await settle(p);
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('The heart on a course card adds it to the wishlist');

    await j.go(`/courses/${PAID}`);
    await main.getByText('Bestseller', { exact: true }).first().waitFor();
    await main.getByRole('button', { name: 'Add to wishlist' }).click();
    await main.getByRole('button', { name: 'On your wishlist', pressed: true }).waitFor();
    await settle(p);
    await j.step('On the course page: Add to wishlist, with the Bestseller badge');

    await p.getByRole('banner').getByRole('link', { name: 'Wishlist' }).click();
    await main.getByRole('heading', { name: 'Wishlist', level: 1 }).waitFor();
    const list = main.getByRole('list', { name: 'Courses on your wishlist' });
    await list.getByRole('listitem').nth(1).waitFor();
    assert.deepEqual(await list.getByRole('heading', { level: 2 }).allInnerTexts(), ['TB Home Paid Course', 'TB Home Old Course']);
    await settle(p);
    const onPage = await axeViolations(p);
    assert.deepEqual(onPage, [], describeViolations(onPage));
    await j.step('The Wishlist page from the header: newest first');

    await main.getByRole('button', { name: 'Add to cart: TB Home Paid Course' }).click();
    await main.getByRole('link', { name: 'In your cart' }).waitFor();
    await main.getByRole('button', { name: 'Remove TB Home Old Course from your wishlist' }).click();
    await list.getByRole('heading', { name: 'TB Home Old Course' }).waitFor({ state: 'detached' });
    await settle(p);
    await j.step('Add to cart, then remove a course from the wishlist');
    await ok('bob', 'DELETE', `/cart/${PAID}`);
  });
});

tc('UI-111', async () => {
  await run('UI-111', {}, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/');
    for (const name of ['Trending courses', 'Bestsellers', 'New courses']) await main.getByRole('heading', { name, level: 2 }).waitFor();
    const trending = main.getByRole('list', { name: 'Trending courses' });
    await trending.getByRole('link', { name: 'TB Home Paid Course', exact: true }).waitFor();
    await main.getByRole('tablist', { name: 'Course categories' }).waitFor();
    await settle(p);
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('The home page’s rows of real courses: Trending, Bestsellers and New', { fullPage: true });

    const heart = trending.getByRole('article').filter({ hasText: 'TB Home Paid Course' }).getByRole('link', { name: 'Log in to add TB Home Paid Course to your wishlist' });
    await heart.click();
    await p.waitForURL(/\/login\?next=%2F$/);
    await settle(p);
    await j.step('A guest’s heart goes to Log in first');
  });
});
