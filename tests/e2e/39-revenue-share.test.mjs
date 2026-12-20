/**
 * The revenue share (FR-PAY-007): how sales are split between instructors and Qademy, and who sets the shares
 * (API-SHR-01 to API-SHR-07, UI-81, UI-82).
 *
 * Pays through the local test checkout (those cases skip when Razorpay keys are set). The courses TB Share …
 * (tb-share-…) and their instructors are made here and removed afterwards, and the shares are put back as they were.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { TEST_FINANCE, TEST_MODERATOR, TEST_SUPER_ADMIN, TEST_SUPPORT } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, inbox, login, prisma, sleep, waitForMail } from './helpers.mjs';

const started = new Date();
const slug = (n) => `tb-share-${n}`;
const s = {};
const people = {};
let sandbox = false;
let ratesBefore = [];
let house;

const call = (who, method, path, body) => api(method, path, { session: s[who], body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const PATH = '/admin/revenue-share';
const setRates = (STANDARD, INSTRUCTOR_COUPON, AFFILIATE) => ok('finance', 'PUT', PATH, { STANDARD, INSTRUCTOR_COUPON, AFFILIATE });
const setOwn = (who, pct) => ok('finance', 'PUT', `${PATH}/instructors/${people[who].id}`, { pct });
const needsSandbox = (t) => {
  if (!sandbox) t.skip('Razorpay keys are set, so the test checkout is off');
  return !sandbox;
};
/** Put the courses in a new learner's cart and start paying; `pay` finishes it and gives the split of each course. */
async function order(...ns) {
  const a = await createAccount('share-buyer');
  for (const n of ns) assert.equal((await api('POST', '/cart', { session: a.session, body: { slug: slug(n) } })).status, 200);
  const totalMinor = (await api('GET', '/cart', { session: a.session })).body.totalMinor;
  const { body } = await api('POST', '/cart/checkout', { session: a.session, body: { slugs: ns.map(slug), totalMinor } });
  const items = () => prisma.orderItem.findMany({ where: { orderId: body.orderId }, include: { course: { select: { slug: true } } } });
  return {
    id: body.orderId,
    items,
    pay: async () => {
      const paid = await api('POST', '/payments/sandbox/complete', { session: a.session, body: { orderId: body.orderId, outcome: 'paid', method: 'upi', upiApp: 'phonepe' } });
      assert.equal(paid.body.status, 'PAID', JSON.stringify(paid.body));
      return Object.fromEntries((await items()).map((i) => [i.course.slug.replace('tb-share-', ''), i]));
    },
  };
}
/** The split as [earner, percentage, instructor's part, Qademy's part], with the three parts checked against the price. */
const split = (i) => {
  assert.equal(i.taxMinor + i.instructorShareMinor + i.platformShareMinor, i.priceMinor, 'the parts add up to the price');
  return [i.instructorId, i.sharePct, i.instructorShareMinor, i.platformShareMinor];
};
/** Parts of a price at a percentage: without GST when the API has no SELLER_GSTIN, as here. */
const parts = (i, pct) => {
  const net = i.priceMinor - i.taxMinor;
  return [Math.round((net * pct) / 100), net - Math.round((net * pct) / 100)];
};

const removeCourses = async () => {
  const where = { course: { slug: { startsWith: 'tb-share-' } } };
  await prisma.order.deleteMany({ where: { items: { some: where } } });
  await prisma.enrollment.deleteMany({ where });
  await prisma.course.deleteMany({ where: { slug: { startsWith: 'tb-share-' } } });
};
const restoreRates = async () => {
  await prisma.revenueShareRate.deleteMany();
  if (ratesBefore.length) await prisma.revenueShareRate.createMany({ data: ratesBefore });
};

before(async () => {
  await assertStackUp();
  await removeCourses();
  ratesBefore = await prisma.revenueShareRate.findMany();
  sandbox = (await api('GET', '/payments/config')).body.gateway === 'SANDBOX';
  for (const [key, who] of [['finance', TEST_FINANCE], ['admin', TEST_SUPER_ADMIN], ['mod', TEST_MODERATOR], ['support', TEST_SUPPORT]]) s[key] = (await login(who.email, who.password)).session.value;
  for (const key of ['ann', 'bob', 'new']) {
    const a = await createAccount(`share-${key}`);
    s[key] = a.session;
    people[key] = { ...a, id: a.user.id, name: { ann: 'TB Share Ann', bob: 'TB Share Bob', new: 'TB Share New' }[key] };
    await prisma.user.update({
      where: { id: a.user.id },
      data: { name: people[key].name, roles: ['LEARNER', 'INSTRUCTOR'], ...(key === 'new' ? {} : { instructorProfile: { create: { termsAcceptedAt: new Date(), termsVersion: 'test' } } }) },
    });
  }
  s.learner = (await createAccount('share-learner')).session;
  house = await prisma.user.findUniqueOrThrow({ where: { email: 'courses@qademy.tech' } });
  for (const [n, priceMinor, instructorId] of [['ann', 100100, people.ann.id], ['bob', 50000, people.bob.id], ['qademy', 30000, house.id]]) {
    await prisma.course.create({ data: { slug: slug(n), title: `TB Share ${n}`, priceMinor, status: 'PUBLISHED', instructorId } });
  }
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await restoreRates();
  await prisma.auditLog.deleteMany({ where: { createdAt: { gte: started }, OR: [{ targetType: 'RevenueShare' }, { targetId: { in: Object.values(people).map((p) => p.id) } }] } });
  await removeCourses();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-SHR-01', async (t) => {
  if (needsSandbox(t)) return;
  await setRates(50, 97, 40);
  await setOwn('bob', 70);
  const o = await order('ann', 'bob', 'qademy');
  for (const i of await o.items()) assert.equal(i.sharePct, null, 'nothing is split before the payment');
  const sold = await o.pay();
  assert.deepEqual(split(sold.ann), [people.ann.id, 50, ...parts(sold.ann, 50)], 'the standard share');
  assert.deepEqual(split(sold.bob), [people.bob.id, 70, ...parts(sold.bob, 70)], 'the share agreed with Bob');
  assert.deepEqual(split(sold.qademy), [null, 0, 0, sold.qademy.priceMinor - sold.qademy.taxMinor], 'all Qademy’s');
  const paid = await prisma.order.findUniqueOrThrow({ where: { id: o.id } });
  assert.equal(Object.values(sold).reduce((n, i) => n + i.taxMinor, 0), paid.taxMinor, 'the GST is the invoice’s');

  const shown = (await ok('finance', 'GET', PATH)).sales.filter((x) => x.receiptNumber === paid.invoiceNumber);
  const ann = shown.find((x) => x.course === 'TB Share ann');
  assert.equal(shown.length, 3);
  assert.deepEqual([ann.instructor, ann.sharePct, ann.priceMinor, ann.instructorShareMinor, ann.kind], ['TB Share Ann', 50, 100100, sold.ann.instructorShareMinor, 'STANDARD']);
  assert.equal(shown.find((x) => x.course === 'TB Share qademy').instructor, null);
  await setOwn('bob', null);
});

tc('API-SHR-02', async (t) => {
  if (needsSandbox(t)) return;
  await setRates(50, 97, 40);
  await setOwn('bob', 70);
  // Coupons and affiliate links mark the sale at checkout once they are built (FR-INS-011, FR-PAY-011); marked here by hand.
  const o = await order('ann', 'bob');
  for (const i of await o.items()) await prisma.orderItem.update({ where: { id: i.id }, data: { saleKind: i.course.slug === slug('ann') ? 'INSTRUCTOR_COUPON' : 'AFFILIATE' } });
  const sold = await o.pay();
  assert.deepEqual(split(sold.ann), [people.ann.id, 97, ...parts(sold.ann, 97)]);
  assert.deepEqual(split(sold.bob), [people.bob.id, 40, ...parts(sold.bob, 40)], 'the agreed share is for standard sales only');
  await setOwn('bob', null);
});

tc('API-SHR-03', async (t) => {
  if (needsSandbox(t)) return;
  await setRates(50, 97, 40);
  const first = await order('ann');
  const open = await order('ann');
  const before = split((await first.pay()).ann);
  await setRates(60, 97, 40);
  assert.equal((await open.pay()).ann.sharePct, 60, 'the share in force when it is paid');
  // The course is handed to someone else: the earlier sale stays Ann's, the next one is Bob's.
  await prisma.course.update({ where: { slug: slug('ann') }, data: { instructorId: people.bob.id } });
  const next = (await (await order('ann')).pay()).ann;
  assert.deepEqual([next.instructorId, next.sharePct], [people.bob.id, 60]);
  const [kept] = await first.items();
  assert.deepEqual(split(kept), before, 'an earlier sale never changes');
  await prisma.course.update({ where: { slug: slug('ann') }, data: { instructorId: people.ann.id } });
});

tc('API-SHR-04', async () => {
  await setRates(50, 97, 40);
  const rates = { STANDARD: 55, INSTRUCTOR_COUPON: 90, AFFILIATE: 30 };
  const own = `${PATH}/instructors/${people.ann.id}`;
  for (const [who, status, code] of [[null, 401, 'NOT_SIGNED_IN'], ['learner', 403, 'NOT_FINANCE'], ['ann', 403, 'NOT_FINANCE'], ['mod', 403, 'NOT_FINANCE'], ['support', 403, 'NOT_FINANCE']]) {
    for (const [method, path, body] of [['GET', PATH], ['PUT', PATH, rates], ['PUT', own, { pct: 99 }]]) {
      const res = await call(who, method, path, body);
      assert.deepEqual([res.status, res.body.code], [status, code], `${who} ${method} ${path}`);
    }
  }
  for (const bad of [{ ...rates, STANDARD: 101 }, { ...rates, AFFILIATE: -1 }, { ...rates, INSTRUCTOR_COUPON: 50.5 }, { ...rates, STANDARD: '55' }, { STANDARD: 55 }]) {
    assert.equal((await call('finance', 'PUT', PATH, bad)).status, 400, JSON.stringify(bad));
  }
  for (const bad of [{ pct: 101 }, { pct: 12.5 }, { pct: '60' }, {}]) assert.equal((await call('finance', 'PUT', own, bad)).status, 400, JSON.stringify(bad));
  const now = await ok('finance', 'GET', PATH);
  assert.deepEqual([now.rates, now.instructors.find((i) => i.id === people.ann.id).ownPct], [{ STANDARD: 50, INSTRUCTOR_COUPON: 97, AFFILIATE: 40 }, null], 'nothing changed');
  assert.ok(!now.instructors.some((i) => i.id === house.id), 'Qademy’s own account is not listed');
  for (const [id, status, code] of [['nobody', 404, 'NOT_INSTRUCTOR'], [house.id, 404, 'NOT_INSTRUCTOR'], [people.new.id, 409, 'INSTRUCTOR_TERMS_NOT_ACCEPTED']]) {
    const res = await call('finance', 'PUT', `${PATH}/instructors/${id}`, { pct: 60 });
    assert.deepEqual([res.status, res.body.code], [status, code]);
  }

  // A finance admin who also teaches can't agree a share with themselves.
  const finance = await prisma.user.findUniqueOrThrow({ where: { email: TEST_FINANCE.email }, select: { id: true, roles: true } });
  await prisma.user.update({ where: { id: finance.id }, data: { roles: [...new Set([...finance.roles, 'INSTRUCTOR'])] } });
  try {
    const res = await call('finance', 'PUT', `${PATH}/instructors/${finance.id}`, { pct: 99 });
    assert.deepEqual([res.status, res.body.code], [403, 'OWN_REVENUE_SHARE']);
  } finally {
    await prisma.user.update({ where: { id: finance.id }, data: { roles: finance.roles } });
  }

  // A super admin and a finance admin change them; each change is in the audit log, once.
  assert.deepEqual((await ok('admin', 'PUT', PATH, rates)).rates, rates);
  await ok('admin', 'PUT', PATH, rates);
  assert.equal((await setOwn('ann', 65)).instructors.find((i) => i.id === people.ann.id).ownPct, 65);
  await setOwn('ann', 65);
  const log = (await ok('admin', 'GET', '/admin/audit?action=revenue-share.update')).entries.filter((e) => new Date(e.at) >= started);
  assert.equal(log.filter((e) => e.after.STANDARD === 55).length, 1);
  assert.deepEqual([log[0].label, log[0].before, log[0].after, log[0].target.href], ['Revenue share changed', { STANDARD: 50, INSTRUCTOR_COUPON: 97, AFFILIATE: 40 }, rates, '/admin/revenue-share']);
  const mine = (await ok('admin', 'GET', `/admin/audit?action=instructor.revenue-share&target=${people.ann.id}`)).entries;
  assert.deepEqual(mine.map((e) => [e.before, e.after]), [[{ sharePct: null }, { sharePct: 65 }]]);

  // The instructor is told, and sees it.
  const [mail] = await waitForMail(people.ann.email, { subject: 'revenue share' });
  assert.equal(mail.subject, 'Your revenue share on Qademy is now 65%');
  for (const text of ['Before: 55%', 'Now: 65%', '/instructor/payout']) assert.ok(mail.text.includes(text), text);
  assert.deepEqual((await ok('ann', 'GET', '/instructor/status')).revenueShare, { ...rates, STANDARD: 65 });
  assert.equal((await ok('learner', 'GET', '/instructor/status')).revenueShare, null);
  await sleep(1000);
  assert.equal((await inbox(people.ann.email, 'revenue share')).length, 1, 'told once');
  await setOwn('ann', null);
  await waitForMail(people.ann.email, { subject: 'now 55%' });
});

tc('API-SHR-05', async (t) => {
  if (needsSandbox(t)) return;
  // No shares saved by an admin: the launch shares apply.
  await prisma.revenueShareRate.deleteMany();
  await setOwn('ann', null);
  await setOwn('bob', null);
  const launch = { STANDARD: 33, INSTRUCTOR_COUPON: 70, AFFILIATE: 50 };
  assert.deepEqual((await ok('finance', 'GET', PATH)).rates, launch);
  assert.deepEqual((await ok('ann', 'GET', '/instructor/status')).revenueShare, launch);
  for (const [kind, pct] of Object.entries(launch)) {
    const o = await order('ann');
    await prisma.orderItem.updateMany({ where: { orderId: o.id }, data: { saleKind: kind } });
    const { ann } = await o.pay();
    assert.deepEqual(split(ann), [people.ann.id, pct, ...parts(ann, pct)], kind);
  }
});

tc('API-SHR-06', async (t) => {
  if (needsSandbox(t)) return;
  await setRates(33, 70, 50);
  await setOwn('bob', null);
  // Bought straight from the course page, without the cart.
  const a = await createAccount('share-direct');
  const start = async () => (await api('POST', '/payments/checkout', { session: a.session, body: { slug: slug('bob') } })).body.orderId;
  const finish = (orderId, outcome) => api('POST', '/payments/sandbox/complete', { session: a.session, body: { orderId, outcome, method: 'upi', upiApp: 'phonepe' } });
  const item = (orderId) => prisma.orderItem.findFirstOrThrow({ where: { orderId } });
  const listed = async (orderId) => {
    const { id } = await item(orderId);
    return (await ok('finance', 'GET', PATH)).sales.some((x) => x.id === id);
  };

  const failed = await start();
  await finish(failed, 'failed');
  const unsold = await item(failed);
  assert.deepEqual([unsold.sharePct, unsold.instructorId, unsold.instructorShareMinor], [null, null, 0], 'a failed payment earns nobody anything');
  assert.equal(await listed(failed), false);

  const orderId = await start();
  assert.equal((await finish(orderId, 'paid')).body.status, 'PAID');
  const sold = await item(orderId);
  assert.deepEqual(split(sold), [people.bob.id, 33, ...parts(sold, 33)]);
  assert.equal(await listed(orderId), true);
});

tc('API-SHR-07', async (t) => {
  if (needsSandbox(t)) return;
  await setRates(33, 70, 50);
  const a = await createAccount('share-twice');
  const { orderId } = (await api('POST', '/payments/checkout', { session: a.session, body: { slug: slug('ann') } })).body;
  const pay = () => api('POST', '/payments/sandbox/complete', { session: a.session, body: { orderId, outcome: 'paid', method: 'upi', upiApp: 'phonepe' } });
  await pay();
  const first = await prisma.orderItem.findMany({ where: { orderId } });
  assert.equal(first[0].sharePct, 33);
  // The share changes before the same payment is confirmed again (the browser's reply and the webhook can both arrive).
  await setRates(60, 70, 50);
  await pay();
  assert.deepEqual(await prisma.orderItem.findMany({ where: { orderId } }), first, 'one split, as it was');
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

tc('UI-81', async (t) => {
  if (needsSandbox(t)) return;
  await setRates(50, 97, 50);
  await setOwn('bob', null);
  await run('UI-81', { session: s.finance }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/admin');
    await main.getByRole('link', { name: /^Revenue share/ }).click();
    await main.getByRole('heading', { name: 'Revenue share', level: 1 }).waitFor();
    await settle(p);
    const field = main.getByLabel('Standard sale (%)');
    assert.equal(await field.inputValue(), '50');
    const found = await axeViolations(p);
    assert.equal(found.length, 0, describeViolations(found));
    await j.step('A finance admin opens Revenue share: the three shares and an example');

    await field.fill('150');
    await main.getByRole('button', { name: 'Save shares' }).click();
    await main.getByText('Give the share as a whole number from 0 to 100.').waitFor();
    await field.fill('60');
    await main.getByText('₹180 GST, ₹600 to the instructor and ₹400 to Qademy').waitFor();
    await main.getByRole('button', { name: 'Save shares' }).click();
    await main.getByText('Saved. The new shares apply to sales from now on.').waitFor();
    await j.step('150 is refused; 60 is saved, and the example follows');

    const bob = main.getByRole('list', { name: 'Instructors' }).getByRole('listitem').filter({ hasText: 'TB Share Bob' });
    await bob.getByText('60% (standard)').waitFor();
    await bob.getByRole('button', { name: 'Change the share of TB Share Bob' }).click();
    await bob.getByLabel('Share of TB Share Bob (%)').fill('75');
    await bob.getByRole('button', { name: 'Save', exact: true }).click();
    await main.getByText('TB Share Bob now gets 75% of standard sales.').waitFor();
    await bob.getByText('75% (agreed)').waitFor();
    await bob.scrollIntoViewIfNeeded();
    await j.step('A share of 75% agreed with one instructor');

    await (await order('ann', 'bob')).pay();
    await p.reload();
    const rows = main.getByRole('region', { name: 'Latest sales' }).getByRole('row');
    for (const [course, text] of [['TB Share bob', /75%[\s\S]*₹500[\s\S]*₹375[\s\S]*₹125/], ['TB Share ann', /60%[\s\S]*₹1,001[\s\S]*₹600\.60[\s\S]*₹400\.40/]]) {
      const row = rows.filter({ hasText: course }).first();
      await row.waitFor();
      assert.match(await row.innerText(), text);
    }
    await rows.first().scrollIntoViewIfNeeded();
    await j.step('A learner buys both courses: each sale with its own split');

    await bob.getByRole('button', { name: 'Change the share of TB Share Bob' }).click();
    await bob.getByRole('button', { name: 'Use the standard share' }).click();
    await bob.getByText('60% (standard)').waitFor();
    await j.step('Back to the standard share');
  });
});

tc('UI-82', async () => {
  await setRates(50, 97, 50);
  await setOwn('ann', 65);
  await run('UI-82', { session: s.ann }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/instructor/payout');
    await main.getByRole('heading', { name: 'Your share of each sale: 65%' }).waitFor();
    await main.getByText('you earn ₹650').waitFor();
    await j.step('An instructor sees their share, with an example, under Payout details');
    await j.go('/admin/revenue-share');
    await main.getByRole('heading', { name: 'Admin', level: 1 }).waitFor();
    assert.equal(await main.getByRole('link', { name: /Revenue share/ }).count(), 0);
    await j.step('The admin page is closed to them');
  });
});
