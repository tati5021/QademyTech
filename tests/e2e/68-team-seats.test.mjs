/**
 * Seats for teams (FR-PAY-012) (API-TEAM-01 to API-TEAM-05, UI-133, UI-134).
 *
 * Courses (tb-team-…), their instructor, companies and throwaway people. Payments go through the local test checkout; the
 * cases skip when Razorpay keys are set.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { TEST_FINANCE } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, inbox, login, prisma, waitForMail } from './helpers.mjs';

const slug = (n) => `tb-team-${n}`;
const title = (n) => `TB Team ${n}`;
const s = {};
const people = {};
const course = {};
let sandbox = false;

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
const pay = (who, orderId) => ok(who, 'POST', '/payments/sandbox/complete', { orderId, outcome: 'paid', method: 'upi', upiApp: 'phonepe' });
/** A company with seats bought: { a: 3, b: 1 }. */
const buy = async (who, seats) => {
  if (!(await ok(who, 'GET', '/business')).company) await ok(who, 'PUT', '/business/company', { name: `TB Team ${who} Ltd` });
  const items = Object.entries(seats).map(([n, count]) => ({ slug: slug(n), seats: count }));
  const { totalMinor } = await ok(who, 'POST', '/business/quote', { items });
  const order = await ok(who, 'POST', '/business/checkout', { items, totalMinor });
  await pay(who, order.orderId);
  return order;
};
const invite = (who, emails, ns) => ok(who, 'POST', '/business/people', { people: emails.join('\n'), slugs: ns.map(slug) });
const member = (view, email) => view.members.find((m) => m.email === email);
const left = (view, n) => view.courses.find((c) => c.slug === slug(n)).left;
const linkFor = async (email, count = 1) => /\/business\/join\/([A-Za-z0-9_-]{43})/.exec((await waitForMail(email, { subject: 'has courses for you on Qademy', count }))[0].text)[1];
const open = (who, n, page) => ok(who, 'POST', `/learning/player/${slug(n)}/progress`, { pageId: `p${page}` });
const enrolled = (who, n) => prisma.enrollment.findUnique({ where: { userId_courseId: { userId: people[who].id, courseId: course[n] } } });
const learners = async (n) => (await prisma.course.findUnique({ where: { id: course[n] } })).enrollmentCount;

const removeAll = async () => {
  const where = { course: { slug: { startsWith: 'tb-team-' } } };
  await prisma.order.deleteMany({ where: { items: { some: where } } });
  await prisma.company.deleteMany({ where: { name: { startsWith: 'TB Team ' } } });
  await prisma.sale.deleteMany({ where: { name: 'TB team sale' } });
  await prisma.enrollment.deleteMany({ where });
  await prisma.course.deleteMany({ where: { slug: { startsWith: 'tb-team-' } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-team-' } } });
};

let categoryId;
before(async () => {
  await assertStackUp();
  await removeAll();
  sandbox = (await api('GET', '/payments/config')).body.gateway === 'SANDBOX';
  s.finance = (await login(TEST_FINANCE.email, TEST_FINANCE.password)).session.value;
  for (const key of ['ann', 'boss', 'other', 'asha', 'ravi', 'mina', 'gone', 'chief', 'worker']) {
    const a = await createAccount(`team-${key}`);
    s[key] = a.session;
    people[key] = { id: a.user.id, email: a.email, password: a.password };
    await prisma.user.update({ where: { id: a.user.id }, data: { name: `TB Team ${key}`, ...(key === 'ann' ? { roles: ['LEARNER', 'INSTRUCTOR'] } : {}) } });
  }
  categoryId = (await prisma.category.create({ data: { name: 'TB Team Topic', slug: `tb-team-topic-${Date.now()}`, position: 999 } })).id;
  for (const [n, priceMinor] of [['a', 100000], ['b', 50000], ['free', 0]]) {
    const c = await prisma.course.create({
      data: {
        slug: slug(n), title: title(n), priceMinor, status: 'PUBLISHED', publishedAt: new Date(), instructorId: people.ann.id, categoryId, inSales: true,
        sections: { create: [{ title: 'Basics', position: 0, lectures: { create: [1, 2].map((i) => ({ title: `Page ${i}`, type: 'ARTICLE', position: i, sourceKey: `${slug(n)}/p${i}` })) } }] },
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

tc('API-TEAM-01', async (t) => {
  if (needsSandbox(t)) return;
  for (const [m, p] of [['GET', ''], ['PUT', '/company'], ['POST', '/quote'], ['POST', '/checkout'], ['POST', '/people'], ['GET', '/report'], ['DELETE', '/people/x'], ['DELETE', '/memberships/x']])
    assert.equal((await call(null, m, `/business${p}`, { PUT: { name: 'TB' }, POST: { items: [], totalMinor: 1, people: 'x', slugs: [] } }[m])).status, 401, `${m} ${p}`);
  await refused(404, 'BUSINESS_NOT_SET_UP', 'boss', 'POST', '/business/checkout', { items: [{ slug: slug('a'), seats: 1 }], totalMinor: 100000 });
  const bad = await refused(400, 'BUSINESS_INVALID', 'boss', 'PUT', '/business/company', { name: 'TB Team boss Ltd', gstin: 'nonsense', address: 'Mumbai' });
  assert.deepEqual(Object.keys(bad.fields), ['gstin']);
  await ok('boss', 'PUT', '/business/company', { name: 'TB Team boss Ltd', gstin: '27AABCU9603R1ZM', address: '1 Hill Road\nMumbai' });
  for (const [status, code, items] of [[400, 'BUSINESS_INVALID', []], [400, 'BUSINESS_INVALID', [{ slug: slug('a'), seats: 0 }]], [400, 'FREE_COURSE', [{ slug: slug('free'), seats: 1 }]], [404, 'COURSE_NOT_FOUND', [{ slug: 'tb-team-none', seats: 1 }]]])
    await refused(status, code, 'boss', 'POST', '/business/quote', { items });
  const many = [{ slug: slug('a'), seats: 500 }, { slug: slug('b'), seats: 1 }];
  await refused(400, 'BUSINESS_INVALID', 'boss', 'POST', '/business/checkout', { items: many, totalMinor: (await ok('boss', 'POST', '/business/quote', { items: many })).totalMinor });

  // A sale counts, for each seat, and Qademy pays for it; the price must be the one that was shown.
  const items = [{ slug: slug('a'), seats: 4 }, { slug: slug('b'), seats: 2 }];
  assert.equal((await ok('boss', 'POST', '/business/quote', { items })).totalMinor, 500000);
  await prisma.sale.create({ data: { name: 'TB team sale', percentOff: 10, startsAt: new Date(Date.now() - 60_000), endsAt: new Date(Date.now() + 3_600_000), categoryIds: [categoryId] } });
  const quote = await ok('boss', 'POST', '/business/quote', { items });
  assert.deepEqual(quote.lines.map((l) => [l.seats, l.usualMinor, l.unitMinor, l.sale, l.totalMinor]), [[4, 100000, 90000, 'TB team sale', 360000], [2, 50000, 45000, 'TB team sale', 90000]]);
  await refused(409, 'PRICE_CHANGED', 'boss', 'POST', '/business/checkout', { items, totalMinor: 500000 });
  const order = await ok('boss', 'POST', '/business/checkout', { items, totalMinor: 450000 });
  assert.equal((await ok('boss', 'POST', '/business/checkout', { items, totalMinor: 450000 })).orderId, order.orderId, 'an open checkout is used again');
  assert.deepEqual((await ok('boss', 'GET', '/business')).courses, [], 'no seats until it is paid');
  await Promise.all([pay('boss', order.orderId), pay('boss', order.orderId)]);
  await prisma.sale.deleteMany({ where: { name: 'TB team sale' } });

  const view = await ok('boss', 'GET', '/business');
  assert.deepEqual(view.courses.map((c) => [c.slug, c.bought, c.left]), [[slug('a'), 4, 4], [slug('b'), 2, 2]]);
  assert.equal(await enrolled('boss', 'a'), null, 'the buyer is not enrolled');
  const row = await prisma.order.findUnique({ where: { id: order.orderId }, include: { items: { orderBy: { priceMinor: 'desc' } } } });
  assert.deepEqual(row.items.map((i) => [i.seats, i.priceMinor, i.discountMinor, i.qademyFundedMinor]), [[4, 360000, 40000, 40000], [2, 90000, 10000, 10000]]);
  for (const i of row.items) assert.equal(i.taxMinor + i.instructorShareMinor + i.platformShareMinor, i.priceMinor);
  assert.deepEqual([row.invoice.buyer.name, row.invoice.buyer.gstin, row.invoice.lines.map((l) => l.description).sort()[0]], ['TB Team boss Ltd', '27AABCU9603R1ZM', 'TB Team a, 4 seats at INR 900 each (in the TB team sale)']);

  // Shown to the buyer, to finance, and as six sales to the instructor.
  const mine = (await ok('boss', 'GET', '/payments/orders'))[0];
  assert.deepEqual([mine.company, mine.items.map((i) => i.seats).sort()], ['TB Team boss Ltd', [2, 4]]);
  const q = encodeURIComponent(people.boss.email);
  const tx = (await ok('finance', 'GET', `/admin/transactions?q=${q}&status=PAID`)).items[0];
  assert.deepEqual([tx.company, tx.items.map((i) => i.seats).sort()], ['TB Team boss Ltd', [2, 4]]);
  const csv = (await ok('finance', 'GET', `/admin/transactions/export?q=${q}&status=PAID`)).trim().split('\r\n').map((l) => l.replaceAll('"', '').split(','));
  assert.deepEqual(csv.map((l) => l.slice(-2)).sort(), [['2', 'TB Team boss Ltd'], ['4', 'TB Team boss Ltd'], ['Seats', 'Company']]);
  assert.equal((await ok('ann', 'GET', '/instructor/earnings')).months[0].sales, 6);
  const [receipt] = await waitForMail(people.boss.email, { subject: 'receipt' });
  assert.match(receipt.text, /TB Team a \(4 seats\)/);
  assert.match(receipt.text, /\/business/);
});

tc('API-TEAM-02', async (t) => {
  if (needsSandbox(t)) return;
  const mails = [people.asha.email, 'tb-team-ravi-work@qademy.test'];
  for (const [status, code, body] of [
    [400, 'BUSINESS_INVALID', { people: 'nobody', slugs: [slug('a')] }], [400, 'BUSINESS_INVALID', { people: '', slugs: [slug('a')] }], [400, 'BUSINESS_INVALID', { people: mails[0], slugs: [] }],
    [400, 'BUSINESS_INVALID', { people: mails[0], slugs: ['tb-team-none'] }], [409, 'TEAM_NO_SEATS_LEFT', { people: 'x1@qademy.test\nx2@qademy.test\nx3@qademy.test', slugs: [slug('a'), slug('b')] }],
  ]) await refused(status, code, 'boss', 'POST', '/business/people', body);
  assert.deepEqual((await ok('boss', 'GET', '/business')).members, [], 'nobody is invited when one part is wrong');
  // Two at once can't give the same seats: four in A, three asked for twice.
  const three = (x) => call('boss', 'POST', '/business/people', { people: [1, 2, 3].map((i) => `tb-team-${x}${i}@qademy.test`).join('\n'), slugs: [slug('a')] });
  const race = await Promise.all([three('r'), three('q')]);
  assert.deepEqual(race.map((r) => r.status).sort(), [201, 409]);
  for (const m of race.find((r) => r.status === 201).body.members) await ok('boss', 'DELETE', `/business/people/${m.id}`);

  let view = await invite('boss', [`Asha Rao <${mails[0]}>`, mails[1]], ['a']);
  assert.deepEqual([left(view, 'a'), member(view, mails[0]).seats[0].state, member(view, mails[0]).sendsLeft], [2, 'waiting', 4]);
  await refused(400, 'BUSINESS_INVALID', 'boss', 'POST', '/business/people', { people: mails[0], slugs: [slug('a')] });
  const [mail] = await waitForMail(mails[0], { subject: 'has courses for you on Qademy' });
  assert.match(mail.subject, /^TB Team boss Ltd has/);
  assert.match(mail.text, /Hi Asha Rao[\s\S]*TB Team boss has invited you[\s\S]*- TB Team a[\s\S]*sees your name/);

  const token = await linkFor(mails[0]);
  assert.equal(await prisma.companyMember.count({ where: { tokenHash: token } }), 0, 'only a hash is kept');
  const shown = await ok(null, 'GET', `/business/join/${token}`);
  assert.deepEqual([shown.company, shown.from, shown.courses.length, shown.state, shown.signedIn], ['TB Team boss Ltd', 'TB Team boss', 1, 'open', false]);
  assert.ok(!JSON.stringify(shown).includes('@'));
  assert.equal((await call(null, 'POST', `/business/join/${token}`, {})).status, 401);
  await refused(404, 'TEAM_INVITE_NOT_FOUND', 'asha', 'POST', `/business/join/${'A'.repeat(43)}`, {});
  assert.equal(await enrolled('asha', 'a'), null, 'opening the link gives nothing');

  // Joined once, by one person, with any account.
  const before = await learners('a');
  const both = await Promise.all([1, 2].map(() => call('asha', 'POST', `/business/join/${token}`, {})));
  assert.deepEqual(both.map((r) => r.status), [200, 200]);
  assert.equal((await enrolled('asha', 'a')).viaSubscription, false);
  assert.equal(await learners('a'), before + 1);
  await refused(409, 'TEAM_INVITE_USED', 'ravi', 'POST', `/business/join/${token}`, {});
  const work = await linkFor(mails[1]);
  await refused(409, 'TEAM_ALREADY_IN', 'asha', 'POST', `/business/join/${work}`, {});
  // Sent again: only the newest link works.
  await ok('boss', 'POST', `/business/people/${member(await ok('boss', 'GET', '/business'), mails[1]).id}/send`, {});
  const newest = await linkFor(mails[1], 2);
  await refused(404, 'TEAM_INVITE_NOT_FOUND', 'ravi', 'POST', `/business/join/${work}`, {});
  await ok('ravi', 'POST', `/business/join/${newest}`, {});
  view = await ok('boss', 'GET', '/business');
  const ravi = member(view, mails[1]);
  assert.deepEqual([ravi.name, ravi.seats[0].state, ravi.sendsLeft], ['TB Team ravi', 'not-started', 0]);
  assert.ok(!JSON.stringify(view).includes(people.ravi.email), 'not the address of their own account');
  await refused(409, 'TEAM_INVITE_USED', 'boss', 'POST', `/business/people/${ravi.id}/send`, {});
  assert.equal((await ok('ravi', 'GET', '/business')).memberships[0].company, 'TB Team boss Ltd');
});

tc('API-TEAM-03', async (t) => {
  if (needsSandbox(t)) return;
  const team = () => ok('boss', 'GET', '/business');
  const asha = member(await team(), people.asha.email);
  // Progress shows, and a started course's seat can't be taken back.
  await open('asha', 'a', 1);
  let view = await team();
  assert.deepEqual([member(view, asha.email).seats[0].state, member(view, asha.email).seats[0].progressPct, view.courses[0].started], ['learning', 50, 1]);
  await refused(409, 'TEAM_SEAT_USED', 'boss', 'DELETE', `/business/people/${asha.id}/courses/${slug('a')}`);
  // Another course opens at once, and Qademy tells them, once.
  await ok('boss', 'POST', `/business/people/${asha.id}/courses`, { slugs: [slug('b')] });
  await ok('boss', 'POST', `/business/people/${asha.id}/courses`, { slugs: [slug('b')] });
  assert.equal(left(await team(), 'b'), 1);
  assert.deepEqual((await prisma.notification.findMany({ where: { userId: people.asha.id, type: 'team.course' } })).map((n) => n.title), ['TB Team boss Ltd gave you a course: TB Team b']);
  // Not started: it goes back, and the course closes.
  view = await ok('boss', 'DELETE', `/business/people/${asha.id}/courses/${slug('b')}`);
  assert.equal(left(view, 'b'), 2);
  assert.equal(await enrolled('asha', 'b'), null);
  // Someone who had it by subscription has it so again; someone who owns it doesn't need the seat, and it isn't followed.
  await prisma.enrollment.create({ data: { userId: people.asha.id, courseId: course.b, viaSubscription: true } });
  await ok('boss', 'POST', `/business/people/${asha.id}/courses`, { slugs: [slug('b')] });
  assert.equal((await enrolled('asha', 'b')).viaSubscription, false);
  await ok('boss', 'DELETE', `/business/people/${asha.id}/courses/${slug('b')}`);
  assert.equal((await enrolled('asha', 'b')).viaSubscription, true);
  await prisma.enrollment.updateMany({ where: { userId: people.asha.id, courseId: course.b }, data: { viaSubscription: false, progressPct: 80 } });
  view = await ok('boss', 'POST', `/business/people/${asha.id}/courses`, { slugs: [slug('b')] });
  const own = member(view, asha.email).seats.find((x) => x.slug === slug('b'));
  assert.deepEqual([own.state, own.progressPct], ['own', null]);
  await ok('boss', 'DELETE', `/business/people/${asha.id}/courses/${slug('b')}`);
  assert.equal((await enrolled('asha', 'b')).progressPct, 80, 'their own course is untouched');

  // Finished; the report says so.
  await open('asha', 'a', 2);
  view = await team();
  assert.deepEqual([member(view, asha.email).seats[0].state, view.courses[0].completed], ['completed', 1]);
  const report = await ok('boss', 'GET', '/business/report');
  assert.match(report, /^\uFEFF?"?Name/);
  assert.match(report, /TB Team asha.*TB Team a.*Completed.*100/);
});

tc('API-TEAM-04', async (t) => {
  if (needsSandbox(t)) return;
  const view = await ok('boss', 'GET', '/business');
  const [asha, ravi] = [people.asha.email, 'tb-team-ravi-work@qademy.test'].map((e) => member(view, e));
  // Another manager, or a member, can't touch this team.
  await buy('other', { b: 1 });
  for (const who of ['other', 'asha']) {
    const code = who === 'other' ? 'TEAM_MEMBER_NOT_FOUND' : 'BUSINESS_NOT_SET_UP';
    for (const [m, p, b] of [['DELETE', `/people/${ravi.id}`], ['DELETE', `/people/${ravi.id}/courses/${slug('a')}`], ['POST', `/people/${ravi.id}/send`, {}], ['POST', `/people/${ravi.id}/courses`, { slugs: [slug('b')] }]]) await refused(404, code, who, m, `/business${p}`, b);
  }
  await refused(404, 'TEAM_MEMBER_NOT_FOUND', 'other', 'DELETE', `/business/memberships/${ravi.id}`);
  assert.equal((await ok('other', 'GET', '/business')).members.length, 0);

  // Leaving gives back a course not started; removing leaves a started one with its learner, and its seat used.
  await ok('ravi', 'DELETE', `/business/memberships/${ravi.id}`);
  assert.equal(await enrolled('ravi', 'a'), null);
  const after = await ok('boss', 'DELETE', `/business/people/${asha.id}`);
  assert.deepEqual([after.members.length, left(after, 'a')], [0, 3]);
  assert.equal((await enrolled('asha', 'a')).progressPct, 100);
  assert.deepEqual((await ok('asha', 'GET', '/business')).memberships, []);
  const kept = await prisma.companyMember.findUnique({ where: { id: asha.id } });
  assert.deepEqual([kept.email, kept.name, kept.userId], [null, null, null]);
  // The same person can be invited again. An invitation taken back no longer works.
  const again = member(await invite('boss', [people.mina.email], ['a']), people.mina.email);
  const token = await linkFor(people.mina.email);
  await ok('boss', 'DELETE', `/business/people/${again.id}`);
  await refused(404, 'TEAM_INVITE_NOT_FOUND', 'mina', 'POST', `/business/join/${token}`, {});
  await invite('boss', [people.mina.email], ['a']);
  // Five emails for one invitation, also when asked for at once.
  const { id } = member(await ok('boss', 'GET', '/business'), people.mina.email);
  const sends = await Promise.all([1, 2, 3, 4, 5].map(() => call('boss', 'POST', `/business/people/${id}/send`, {})));
  assert.deepEqual(sends.map((r) => r.status).sort(), [200, 200, 200, 200, 409]);
});

tc('API-TEAM-05', async (t) => {
  if (needsSandbox(t)) return;
  // An employee deletes their account: their unused seat goes back, and nothing says who they were.
  await buy('gone', { a: 2, b: 1 });
  const made = await invite('gone', [people.worker.email, 'tb-team-later@qademy.test'], ['a']);
  await ok('worker', 'POST', `/business/join/${await linkFor(people.worker.email)}`, {});
  const data = await ok('worker', 'GET', '/account/export');
  assert.deepEqual(data.teams.map((x) => [x.company, x.courses]), [['TB Team gone Ltd', [slug('a')]]]);
  assert.equal((await ok('gone', 'GET', '/account/export')).company.name, 'TB Team gone Ltd');
  await ok('worker', 'POST', '/account/delete', { password: people.worker.password });
  const view = await ok('gone', 'GET', '/business');
  assert.deepEqual([view.members.length, left(view, 'a')], [1, 1]);

  // The manager deletes theirs: invitations sent still work, and the invoice keeps the company's name.
  const later = await linkFor('tb-team-later@qademy.test');
  await ok('gone', 'POST', '/account/delete', { password: people.gone.password });
  const company = await prisma.company.findFirst({ where: { name: 'TB Team gone Ltd' }, include: { members: true, orders: true } });
  assert.equal(company.ownerId, null);
  assert.ok(company.members.every((m) => !m.email && !m.name), 'no names or addresses are kept');
  assert.deepEqual([company.orders[0].invoice.buyer.name, company.orders[0].invoice.buyer.email], ['TB Team gone Ltd', null]);
  assert.ok(made.members.length === 2);
  await ok('mina', 'POST', `/business/join/${later}`, {});
  assert.ok(await enrolled('mina', 'a'));
});

const checked = async (p) => {
  await settle(p);
  const found = await axeViolations(p);
  assert.deepEqual(found, [], describeViolations(found));
};
const small = async (p) => {
  await p.setViewportSize({ width: 320, height: 720 });
  await checked(p);
  assert.ok((await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, 'no sideways scroll');
};

let uiMail;
tc('UI-133', async (t) => {
  if (needsSandbox(t)) return;
  uiMail = `tb-team-ui-${Date.now()}@qademy.test`;
  const j = await journey('UI-133', { session: s.chief });
  const { page: p } = j;
  try {
    await j.go(`/courses/${slug('a')}`);
    await p.getByRole('link', { name: 'Buy for a team' }).click();
    await p.getByRole('heading', { name: 'Buy seats for your team' }).waitFor();
    await p.getByRole('button', { name: 'Continue' }).click();
    await p.getByText('Give the company’s name, 2 to 80 characters.').waitFor();
    await p.getByLabel('Company name').fill('TB Team chief Ltd');
    await checked(p);
    await j.step('Setting up the company');
    await p.getByRole('button', { name: 'Continue' }).click();
    await p.getByText('Total ₹5,000').waitFor();
    await p.getByLabel('Seats of TB Team a').fill('0');
    await p.getByText('Give a whole number of seats, 1 to 500, for each course.').waitFor();
    await p.getByLabel('Seats of TB Team a').fill('2');
    await p.getByLabel('Add another course').fill('TB Team b');
    await p.getByRole('button', { name: 'Search', exact: true }).click();
    await p.getByRole('button', { name: 'Add TB Team b' }).click();
    await p.getByLabel('Seats of TB Team b').fill('1');
    await p.getByText('Total ₹2,500').waitFor();
    await j.step('Two seats in one course and one in another', { fullPage: true });
    await small(p);
    await p.setViewportSize({ width: 1366, height: 860 });
    await p.getByRole('button', { name: 'Buy 3 seats for ₹2,500' }).click();
    await p.getByRole('button', { name: /^Pay ₹2,500 \(test\)$/ }).click();
    await p.getByRole('heading', { name: 'Thank you. 3 seats are yours to give' }).waitFor();
    await p.getByRole('link', { name: 'Invite your team' }).click();
    await p.getByRole('heading', { name: 'TB Team chief Ltd', level: 1 }).waitFor();
    await p.getByLabel('Their email addresses').fill('nobody');
    await p.getByRole('button', { name: 'Send the invitations' }).click();
    await p.getByText('Correct this address: nobody').waitFor();
    await p.getByLabel('Their email addresses').fill(`Asha Rao <${uiMail}>`);
    await p.getByRole('checkbox', { name: 'TB Team a (2 seats left)' }).check();
    await p.getByRole('button', { name: 'Send the invitations' }).click();
    await p.getByText('Invited. Each person gets an email with their own link.').waitFor();
    await p.getByText('Not joined yet').waitFor();
    await p.getByRole('button', { name: 'Give another course to Asha Rao' }).click();
    await p.getByRole('button', { name: 'Give TB Team b' }).click();
    await p.getByText('Asha Rao has a seat in TB Team b.').waitFor();
    await p.getByRole('button', { name: 'Take back TB Team b from Asha Rao' }).click();
    await p.getByText('Taken back. The seat in TB Team b is free again.').waitFor();
    await checked(p);
    await j.step('The team page: seats, invitations and people', { fullPage: true });
    await small(p);
  } finally {
    await j.close();
  }
});

tc('UI-134', async (t) => {
  if (needsSandbox(t)) return;
  const token = await linkFor(uiMail);
  const j = await journey('UI-134', { session: s.asha });
  const { page: p } = j;
  try {
    await j.go(`/business/join/${token}`);
    await p.getByRole('heading', { name: 'What TB Team chief Ltd sees' }).waitFor();
    await checked(p);
    await j.step('The invitation says what the company will see');
    await small(p);
    await p.setViewportSize({ width: 1366, height: 860 });
  } finally {
    await j.close();
  }
  const w = await journey('UI-134', { session: s.other, joins: j });
  try {
    await w.go(`/business/join/${token}`);
    await w.page.getByRole('button', { name: 'Join and get the courses' }).click();
    await w.page.waitForURL('**/my-learning');
    await w.page.getByText('TB Team a').first().waitFor();
    await w.step('The course is in My learning');
    await open('other', 'a', 1);
    await w.go('/business');
    await w.page.getByRole('button', { name: 'Leave this team: TB Team chief Ltd' }).waitFor();
    await checked(w.page);
  } finally {
    await w.close();
  }
  const m = await journey('UI-134', { session: s.chief, joins: j });
  try {
    await m.go('/business');
    await m.page.getByText('Learning 50%').waitFor();
    assert.equal(await m.page.getByRole('button', { name: /^Take back TB Team a/ }).count(), 0, 'a used seat stays');
    await checked(m.page);
    await m.step('The manager sees how far they are', { fullPage: true });
  } finally {
    await m.close();
  }
});
