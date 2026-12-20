/**
 * Price tiers (FR-INS-010): Admin › Price tiers for finance, and choosing a price in the course builder: API-TIER-01 to
 * API-TIER-04, UI-89 and UI-90.
 *
 * Uses the seeded test instructor, finance admin, super admin, moderator and support admin. The tier ₹3,500 is added
 * here and taken away again; the starting tiers are put back as they were. Drafts and courses are named tb-tier-… and
 * removed afterwards.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { DEFAULT_PRICE_TIERS_MINOR } from '@qademy/shared';
import { TEST_FINANCE, TEST_INSTRUCTOR, TEST_MODERATOR, TEST_SUPER_ADMIN, TEST_SUPPORT } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, MOBILE, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, login, prisma } from './helpers.mjs';

const EXTRA = 350000; // ₹3,500: not a starting tier
const started = new Date();
const s = {};
let tiersBefore = [];
let teacherId;

const call = (who, method, path, body) => api(method, path, { session: s[who], body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const rid = () => Math.random().toString(36).slice(2, 10);
const details = (over = {}) => ({
  slug: `tb-tier-${rid()}`, title: 'TB Tier course', subtitle: '', description: '', level: 'BEGINNER', outcomes: [], requirements: [],
  priceMinor: 0, codeLanguage: 'NONE', previewPages: 0, categoryId: null, ...over,
});
const content = { modules: [] };
async function newDraft() {
  const d = await ok('teacher', 'POST', '/studio/drafts', { title: 'TB Tier course' });
  const slug = `tb-tier-${rid()}`;
  await prisma.courseDraft.update({ where: { id: d.id }, data: { slug } });
  return { id: d.id, slug };
}
const saveAt = (draft, priceMinor) => call('teacher', 'PUT', `/studio/drafts/${draft.id}`, { details: details({ slug: draft.slug, priceMinor }), content });
const tiers = async () => (await prisma.priceTier.findMany({ orderBy: { amountMinor: 'asc' } })).map((t) => t.amountMinor);

before(async () => {
  await assertStackUp();
  tiersBefore = await tiers();
  await prisma.priceTier.deleteMany({ where: { amountMinor: EXTRA } });
  for (const [key, who] of [['finance', TEST_FINANCE], ['admin', TEST_SUPER_ADMIN], ['mod', TEST_MODERATOR], ['support', TEST_SUPPORT], ['teacher', TEST_INSTRUCTOR]]) s[key] = (await login(who.email, who.password)).session.value;
  teacherId = (await prisma.user.findUniqueOrThrow({ where: { email: TEST_INSTRUCTOR.email } })).id;
  s.learner = (await createAccount('tier-learner')).session;
});

after(async () => {
  saveEvidence();
  await closeBrowser();
  await prisma.courseDraft.deleteMany({ where: { slug: { startsWith: 'tb-tier-' } } });
  await prisma.course.deleteMany({ where: { slug: { startsWith: 'tb-tier-' } } });
  await prisma.priceTier.deleteMany({ where: { amountMinor: { notIn: tiersBefore } } });
  await prisma.priceTier.createMany({ data: tiersBefore.map((amountMinor) => ({ amountMinor })), skipDuplicates: true });
  await prisma.auditLog.deleteMany({ where: { createdAt: { gte: started }, targetType: 'PriceTier' } });
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-TIER-01', async () => {
  assert.deepEqual(tiersBefore, [...DEFAULT_PRICE_TIERS_MINOR], 'the tiers start at ₹250, 500, 600, 750, 1,000, 1,250, 1,500, 2,000, 2,500, 3,000, 4,000 and 5,000');
  const off = await prisma.course.create({ data: { slug: `tb-tier-off-${rid()}`, title: 'TB Tier off-tier course', priceMinor: 55000, status: 'PUBLISHED', instructorId: teacherId } });
  try {
    for (const who of ['finance', 'admin']) {
      const b = await ok(who, 'GET', '/admin/price-tiers');
      assert.deepEqual(b.tiers.map((t) => t.amountMinor), tiersBefore);
      assert.ok(b.tiers.every((t) => Number.isInteger(t.courses) && Number.isInteger(t.drafts)));
      const listed = b.offTier.find((c) => c.slug === off.slug);
      assert.equal(listed?.priceMinor, 55000, 'a published course at ₹550 is listed as not on a tier');
      assert.equal(listed?.title, 'TB Tier off-tier course');
      assert.equal(typeof listed?.instructor, 'string');
      assert.ok(!b.offTier.some((c) => tiersBefore.includes(c.priceMinor)));
    }
    const published = await prisma.course.count({ where: { status: 'PUBLISHED', priceMinor: 50000 } });
    assert.equal((await ok('finance', 'GET', '/admin/price-tiers')).tiers.find((t) => t.amountMinor === 50000).courses, published);
  } finally {
    await prisma.course.delete({ where: { id: off.id } });
  }
  for (const who of ['mod', 'support', 'learner', 'teacher']) {
    for (const [method, path, body] of [['GET', '/admin/price-tiers'], ['POST', '/admin/price-tiers', { amountMinor: EXTRA }], ['DELETE', '/admin/price-tiers/50000']]) {
      assert.equal((await call(who, method, path, body)).status, 403, `${who}: ${method} ${path}`);
    }
  }
  assert.equal((await api('GET', '/admin/price-tiers')).status, 401);
  assert.deepEqual(await tiers(), tiersBefore, 'nobody else changed anything');
});

tc('API-TIER-02', async () => {
  for (const [amountMinor, why] of [[9900, 'under ₹100'], [123450, 'not whole rupees'], [10_000_100, 'over ₹1,00,000'], ['5000', 'not a number'], [-50000, 'negative']]) {
    const res = await call('finance', 'POST', '/admin/price-tiers', { amountMinor });
    assert.equal(res.status, 400, why);
  }
  const bad = await call('finance', 'POST', '/admin/price-tiers', { amountMinor: 9900 });
  assert.equal(bad.body.code, 'PRICE_TIER_INVALID');
  assert.match(bad.body.message, /from ₹100 to ₹1,00,000/);

  const added = await call('finance', 'POST', '/admin/price-tiers', { amountMinor: EXTRA });
  assert.equal(added.status, 201, JSON.stringify(added.body));
  assert.ok(added.body.tiers.some((t) => t.amountMinor === EXTRA && t.courses === 0 && t.drafts === 0));
  assert.deepEqual(added.body.tiers.map((t) => t.amountMinor), [...tiersBefore, EXTRA].sort((a, b) => a - b), 'cheapest first');
  const again = await call('admin', 'POST', '/admin/price-tiers', { amountMinor: EXTRA });
  assert.equal(again.status, 409);
  assert.equal(again.body.code, 'PRICE_TIER_EXISTS');
  assert.equal(again.body.message, '₹3,500 is already a tier.');

  const removed = await call('admin', 'DELETE', `/admin/price-tiers/${EXTRA}`);
  assert.equal(removed.status, 200, JSON.stringify(removed.body));
  assert.deepEqual(removed.body.tiers.map((t) => t.amountMinor), tiersBefore);
  const gone = await call('admin', 'DELETE', `/admin/price-tiers/${EXTRA}`);
  assert.equal(gone.status, 404);
  assert.equal(gone.body.code, 'PRICE_TIER_NOT_FOUND');
  assert.equal((await call('admin', 'DELETE', '/admin/price-tiers/abc')).status, 400);

  const log = await prisma.auditLog.findMany({ where: { createdAt: { gte: started }, targetType: 'PriceTier', targetId: String(EXTRA) }, orderBy: { createdAt: 'asc' } });
  assert.deepEqual(log.map((l) => l.action), ['price-tier.add', 'price-tier.remove']);
  assert.equal(log[0].actorId, (await prisma.user.findUniqueOrThrow({ where: { email: TEST_FINANCE.email } })).id);
  const audit = await ok('admin', 'GET', '/admin/audit?action=price-tier.add');
  const entry = audit.entries.find((e) => e.action === 'price-tier.add');
  assert.equal(entry?.label, 'Price tier added');
  assert.deepEqual(entry?.target, { type: 'Price tier', id: String(EXTRA), label: 'Price tier ₹3,500', href: '/admin/price-tiers' });

  // The last tier can't go, or no course could be paid.
  await prisma.priceTier.deleteMany({ where: { amountMinor: { not: 25000 } } });
  try {
    const last = await call('finance', 'DELETE', '/admin/price-tiers/25000');
    assert.equal(last.status, 409);
    assert.equal(last.body.code, 'PRICE_TIER_LAST');
  } finally {
    await prisma.priceTier.createMany({ data: tiersBefore.map((amountMinor) => ({ amountMinor })), skipDuplicates: true });
  }
  assert.deepEqual(await tiers(), tiersBefore);
});

tc('API-TIER-03', async () => {
  assert.deepEqual(await ok('teacher', 'GET', '/studio/price-tiers'), tiersBefore, 'the builder gets the tiers, cheapest first');
  assert.equal((await api('GET', '/studio/price-tiers')).status, 401);

  const draft = await newDraft();
  for (const priceMinor of [49900, 55000, 1, 10_000_000]) {
    const res = await saveAt(draft, priceMinor);
    assert.equal(res.status, 400, `₹${priceMinor / 100} is not a tier`);
    assert.equal(res.body.code, 'PRICE_NOT_A_TIER');
    assert.equal(res.body.message, 'Choose Free or one of Qademy’s price tiers.');
  }
  for (const priceMinor of [50000, 500000, 25000, 0]) {
    const res = await saveAt(draft, priceMinor);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.priceMinor, priceMinor);
  }
  assert.equal((await prisma.courseDraft.findUniqueOrThrow({ where: { id: draft.id } })).priceMinor, 0);
});

tc('API-TIER-04', async () => {
  await ok('finance', 'POST', '/admin/price-tiers', { amountMinor: EXTRA });
  const draft = await newDraft();
  assert.equal((await saveAt(draft, EXTRA)).status, 200);
  assert.equal((await ok('finance', 'GET', '/admin/price-tiers')).tiers.find((t) => t.amountMinor === EXTRA).drafts, 1, 'the draft is counted at ₹3,500');
  await ok('finance', 'DELETE', `/admin/price-tiers/${EXTRA}`);

  const kept = await saveAt(draft, EXTRA);
  assert.equal(kept.status, 200, 'a draft keeps its price after the tier is removed');
  assert.equal(kept.body.priceMinor, EXTRA);
  assert.equal((await saveAt(draft, 50000)).status, 200, 'it can move to a tier');
  const back = await saveAt(draft, EXTRA);
  assert.equal(back.status, 400, 'but not back to a price that is no longer a tier');
  assert.equal(back.body.code, 'PRICE_NOT_A_TIER');

  // A change of a published course may keep the course's own price, though it is no longer a tier.
  const course = await prisma.course.create({ data: { slug: `tb-tier-pub-${rid()}`, title: 'TB Tier published', priceMinor: 55000, status: 'UNPUBLISHED', instructorId: teacherId } });
  const change = await newDraft();
  await prisma.courseDraft.update({ where: { id: change.id }, data: { courseId: course.id, slug: course.slug, priceMinor: 50000 } });
  const open = await ok('teacher', 'GET', `/studio/drafts/${change.id}`);
  assert.equal(open.coursePriceMinor, 55000);
  const same = await call('teacher', 'PUT', `/studio/drafts/${change.id}`, { details: details({ slug: course.slug, priceMinor: 55000 }), content });
  assert.equal(same.status, 200, JSON.stringify(same.body));
  assert.equal((await ok('teacher', 'GET', `/studio/drafts/${draft.id}`)).coursePriceMinor, null, 'a new course has no published price');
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

tc('UI-89', async () => {
  await run('UI-89', { session: s.finance }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/admin');
    await main.getByRole('link', { name: /^Price tiers/ }).click();
    await main.getByRole('heading', { name: 'Price tiers', level: 1 }).waitFor();
    const list = main.getByRole('list', { name: 'Price tiers' });
    assert.equal(await list.getByRole('listitem').count(), tiersBefore.length);
    await list.getByText('₹1,250', { exact: true }).waitFor();
    const found = await axeViolations(p);
    assert.equal(found.length, 0, describeViolations(found));
    await j.step('A finance admin opens Price tiers: each tier with its courses, and the courses not on a tier');

    await main.getByLabel('New tier (₹)').fill('99');
    await main.getByRole('button', { name: 'Add tier' }).click();
    await main.getByRole('alert').getByText('A tier has to be from ₹100 to ₹1,00,000.').waitFor();
    await main.getByLabel('New tier (₹)').fill('3,500');
    await main.getByRole('button', { name: 'Add tier' }).click();
    await main.getByText('₹3,500 is a tier now. Instructors can choose it at once.').waitFor();
    await list.getByText('₹3,500', { exact: true }).waitFor();
    await j.step('₹99 is refused; ₹3,500 is added and instructors can choose it at once');

    await list.getByRole('button', { name: 'Remove ₹3,500' }).click();
    await main.getByText('₹3,500 is no longer a tier.').waitFor();
    assert.equal(await list.getByRole('listitem').count(), tiersBefore.length);
    await j.step('₹3,500 is removed again');

    await p.setViewportSize(MOBILE);
    await p.evaluate(() => window.scrollTo(0, 0));
    const width = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(width <= 1, `nothing runs off a phone screen (${width}px)`);
    await j.step('On a phone the tiers fit the screen');
    assert.equal(j.evidence.consoleErrors.length, 0, j.evidence.consoleErrors.join('\n'));
  });
  assert.deepEqual(await tiers(), tiersBefore);
});

tc('UI-90', async () => {
  // A draft at ₹3,500, a tier that has since been removed.
  await prisma.priceTier.create({ data: { amountMinor: EXTRA } });
  const draft = await newDraft();
  assert.equal((await saveAt(draft, EXTRA)).status, 200);
  await prisma.priceTier.delete({ where: { amountMinor: EXTRA } });

  await run('UI-90', { session: s.teacher }, async (j) => {
    const { page: p } = j;
    await j.go(`/instructor/courses/${draft.id}`);
    await settle(p);
    if (!(await p.locator('#d-price').isVisible())) await p.getByRole('button', { name: /Course details/ }).first().click();
    const price = p.locator('#d-price');
    await price.waitFor();
    const options = await price.locator('option').allTextContents();
    assert.deepEqual(options, ['Free', '₹250', '₹500', '₹600', '₹750', '₹1,000', '₹1,250', '₹1,500', '₹2,000', '₹2,500', '₹3,000', '₹3,500 (its price now; no longer a tier)', '₹4,000', '₹5,000']);
    assert.equal(await price.inputValue(), String(EXTRA));
    await price.scrollIntoViewIfNeeded();
    await j.step('The price is a list: Free, each tier, and the course’s own ₹3,500, which is no longer a tier');

    await price.selectOption({ label: '₹750' });
    await p.getByText('All changes saved').first().waitFor({ timeout: 15_000 });
    await p.reload();
    await settle(p);
    if (!(await p.locator('#d-price').isVisible())) await p.getByRole('button', { name: /Course details/ }).first().click();
    assert.equal(await p.locator('#d-price').inputValue(), '75000');
    assert.ok(!(await p.locator('#d-price').locator('option').allTextContents()).some((o) => o.startsWith('₹3,500')), 'once changed, ₹3,500 is no longer offered');
    await p.locator('#d-price').scrollIntoViewIfNeeded();
    await j.step('The instructor chooses ₹750; it is saved, and ₹3,500 is no longer offered');
    assert.equal(j.evidence.consoleErrors.length, 0, j.evidence.consoleErrors.join('\n'));
  });
  assert.equal((await prisma.courseDraft.findUniqueOrThrow({ where: { id: draft.id } })).priceMinor, 75000);
});
