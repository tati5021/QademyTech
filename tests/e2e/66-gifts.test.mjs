/**
 * Buying a course as a gift (FR-PAY-010) (API-GIFT-01 to API-GIFT-04, UI-129, UI-130).
 *
 * Courses (tb-gift-…), their instructor and throwaway learners. Payments go through the local test checkout; the cases
 * skip when Razorpay keys are set.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { TEST_FINANCE } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, inbox, login, prisma, waitForMail } from './helpers.mjs';

const PEOPLE = ['dev', 'asha', 'ravi', 'gone', 'viewer', 'friend'];
const slug = (n) => `tb-gift-${n}`;
const title = (n) => `TB Gift ${n}`;
const s = {};
const people = {};
const course = {};
let sandbox = false;

const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const refused = async (status, code, ...args) => {
  const res = await call(...args);
  assert.deepEqual([res.status, res.body.code], [status, code], `${args[1]} ${args[2]}: ${JSON.stringify(res.body)}`);
};
const needsSandbox = (t) => {
  if (!sandbox) t.skip('Razorpay keys are set, so the test checkout is off');
  return !sandbox;
};
const pay = (who, orderId, outcome = 'paid') => ok(who, 'POST', '/payments/sandbox/complete', { orderId, outcome, method: 'upi', upiApp: 'phonepe' });
const giftBody = (n, to, more = {}) => ({ slug: slug(n), priceMinor: 118000, email: people[to]?.email ?? to, ...more });
const give = async (who, n, to, more) => {
  const { orderId } = await ok(who, 'POST', '/gifts/checkout', giftBody(n, to, more));
  await pay(who, orderId);
  return orderId;
};
const giftMails = (email, count = 1) => waitForMail(email, { subject: 'has given you a course on Qademy', count });
const tokensIn = (mails) => mails.map((m) => /\/gifts\/([A-Za-z0-9_-]{43})/.exec(m.text)?.[1]);
const linkFor = async (email, count) => tokensIn(await giftMails(email, count))[0];
const accept = (who, token) => call(who, 'POST', `/gifts/open/${token}`, {});
const enrolled = (who, n) => prisma.enrollment.findUnique({ where: { userId_courseId: { userId: people[who].id, courseId: course[n] } } });

const removeAll = async () => {
  const where = { course: { slug: { startsWith: 'tb-gift-' } } };
  await prisma.order.deleteMany({ where: { items: { some: where } } }); // their gifts go with them
  await prisma.enrollment.deleteMany({ where });
  await prisma.course.deleteMany({ where: { slug: { startsWith: 'tb-gift-' } } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  sandbox = (await api('GET', '/payments/config')).body.gateway === 'SANDBOX';
  s.finance = (await login(TEST_FINANCE.email, TEST_FINANCE.password)).session.value;
  for (const key of ['ann', ...PEOPLE]) {
    const a = await createAccount(`gift-${key}`);
    s[key] = a.session;
    people[key] = { id: a.user.id, email: a.email, password: a.password };
    await prisma.user.update({ where: { id: a.user.id }, data: { name: `TB Gift ${key}`, ...(key === 'ann' ? { roles: ['LEARNER', 'INSTRUCTOR'] } : {}) } });
  }
  for (const [n, priceMinor] of [['a', 118000], ['b', 118000], ['free', 0]]) {
    const c = await prisma.course.create({
      data: {
        slug: slug(n), title: title(n), priceMinor, status: 'PUBLISHED', publishedAt: new Date(), instructorId: people.ann.id,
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

tc('API-GIFT-01', async (t) => {
  if (needsSandbox(t)) return;
  assert.equal((await call(null, 'POST', '/gifts/checkout', giftBody('a', 'asha'))).status, 401);
  const wrong = await call('dev', 'POST', '/gifts/checkout', giftBody('a', 'dev', { message: 'https://example.com' }));
  assert.deepEqual([wrong.status, wrong.body.code, Object.keys(wrong.body.fields)], [400, 'GIFT_INVALID', ['email', 'message']]);
  await refused(400, 'FREE_COURSE', 'dev', 'POST', '/gifts/checkout', giftBody('free', 'asha'));
  await refused(409, 'PRICE_CHANGED', 'dev', 'POST', '/gifts/checkout', giftBody('a', 'asha', { priceMinor: 100 }));

  // A gift's checkout and one for oneself are never mixed up; trying again keeps the newest details.
  await prisma.wishlistItem.create({ data: { userId: people.dev.id, courseId: course.a } });
  const own = await ok('dev', 'POST', '/payments/checkout', { slug: slug('a') });
  const first = await ok('dev', 'POST', '/gifts/checkout', giftBody('a', 'ravi'));
  assert.notEqual(first.orderId, own.orderId);
  assert.equal((await ok('dev', 'POST', '/payments/checkout', { slug: slug('a') })).orderId, own.orderId);
  const again = await ok('dev', 'POST', '/gifts/checkout', giftBody('a', 'asha', { name: 'Asha <b>', message: 'Well done!\nLove, Dev' }));
  assert.deepEqual([again.orderId, again.giftTo, again.amountMinor], [first.orderId, people.asha.email, 118000]);
  await pay('dev', first.orderId, 'failed');
  assert.deepEqual(await ok('dev', 'GET', '/gifts'), [], 'nothing before it is paid');
  assert.equal((await inbox(people.asha.email, 'has given you')).length, 0);

  const paid = await pay('dev', first.orderId);
  await pay('dev', first.orderId); // told twice: sent once
  assert.deepEqual([paid.status, paid.giftTo], ['PAID', people.asha.email]);
  assert.equal(await enrolled('dev', 'a'), null, 'the buyer isn’t enrolled');
  assert.equal(await prisma.wishlistItem.count({ where: { userId: people.dev.id } }), 1, 'and keeps it on their wishlist');
  const [mail] = await giftMails(people.asha.email);
  assert.match(mail.subject, /^TB Gift dev has given you/);
  assert.match(mail.text, /Hi Asha <b>,[\s\S]+TB Gift a[\s\S]+Well done!\s+Love, Dev/);
  assert.ok(mail.html.includes('Asha &lt;b&gt;') && !mail.html.includes('Asha <b>'), 'what the buyer typed is text');
  const [receipt] = await waitForMail(people.dev.email, { subject: 'Your Qademy receipt for TB Gift a' });
  assert.match(receipt.text, /We have emailed your gift to/);
  assert.match(receipt.text, /See your gifts: \S+\/gifts/);
  assert.equal(receipt.attachments.length, 1);
  assert.equal((await inbox(people.asha.email, 'has given you')).length, 1);

  const [sent] = await ok('dev', 'GET', '/gifts');
  assert.deepEqual([sent.course.slug, sent.to.email, sent.claimedAt, sent.sendsLeft], [slug('a'), people.asha.email, null, 4]);
  const orders = await ok('dev', 'GET', '/payments/orders');
  assert.deepEqual(orders.find((o) => o.id === first.orderId).gift, { to: people.asha.email });
  const tx = (await ok('finance', 'GET', `/admin/transactions?q=${encodeURIComponent(people.dev.email)}`)).items.find((o) => o.id === first.orderId);
  assert.equal(tx.gift, true);
  assert.ok(tx.instructorsMinor > 0, 'the instructor earns as from any sale');
});

tc('API-GIFT-02', async (t) => {
  if (needsSandbox(t)) return;
  const id = await give('dev', 'b', 'asha');
  const [token] = tokensIn((await giftMails(people.asha.email, 2)).filter((m) => m.text.includes('TB Gift b')));
  const gift = await prisma.gift.findUnique({ where: { orderId: id } });
  assert.ok(gift.tokenHash && gift.tokenHash !== token, 'only a hash of the link is kept');

  const seen = await ok(null, 'GET', `/gifts/open/${token}`);
  assert.deepEqual([seen.from, seen.course.slug, seen.state, seen.signedIn], ['TB Gift dev', slug('b'), 'open', false]);
  assert.ok(!JSON.stringify(seen).includes('@'), 'no addresses');
  for (const bad of ['x', 'A'.repeat(43)]) await refused(404, 'GIFT_NOT_FOUND', null, 'GET', `/gifts/open/${bad}`);
  assert.equal((await accept(null, token)).status, 401);

  // Any account can accept it, once; a course they had through a subscription becomes theirs, with its progress.
  await prisma.enrollment.create({ data: { userId: people.ravi.id, courseId: course.b, viaSubscription: true, progressPct: 40 } });
  const answers = await Promise.all([accept('ravi', token), accept('ravi', token)]);
  assert.deepEqual(answers.map((r) => [r.status, r.body.slug]), [[200, slug('b')], [200, slug('b')]]);
  const theirs = await enrolled('ravi', 'b');
  assert.deepEqual([theirs.viaSubscription, theirs.progressPct], [false, 40]);
  await refused(409, 'GIFT_CLAIMED', 'asha', 'POST', `/gifts/open/${token}`, {});
  assert.equal(await enrolled('asha', 'b'), null);
  const view = await ok('ravi', 'GET', `/gifts/open/${token}`);
  assert.deepEqual([view.state, view.mine], ['claimed', true]);

  const told = await prisma.notification.findMany({ where: { userId: people.dev.id, type: 'gift.accepted' } });
  assert.deepEqual(told.map((n) => n.title), ['Your gift was accepted: TB Gift b'], 'told once');
  assert.ok((await ok('dev', 'GET', '/gifts')).find((g) => g.id === id).claimedAt);
  await refused(409, 'GIFT_CLAIMED', 'dev', 'POST', `/gifts/${id}/send`, { email: people.asha.email });
  const data = await ok('ravi', 'GET', '/account/export');
  assert.deepEqual(data.giftsReceived.map((g) => [g.course, g.from]), [[slug('b'), 'TB Gift dev']]);
});

tc('API-GIFT-03', async (t) => {
  if (needsSandbox(t)) return;
  const id = await give('ravi', 'b', 'friend');
  const old = await linkFor(people.friend.email);
  await refused(404, 'GIFT_NOT_FOUND', 'dev', 'POST', `/gifts/${id}/send`, { email: people.asha.email });
  await refused(400, 'GIFT_INVALID', 'ravi', 'POST', `/gifts/${id}/send`, { email: 'nobody' });

  // Someone who has the course can't use it up.
  await refused(409, 'GIFT_COURSE_OWNED', 'ravi', 'POST', `/gifts/open/${old}`, {});
  const archived = { where: { userId_courseId: { userId: people.ravi.id, courseId: course.b } } };
  await prisma.enrollment.update({ ...archived, data: { archivedAt: new Date() } });
  await refused(409, 'GIFT_COURSE_OWNED', 'ravi', 'POST', `/gifts/open/${old}`, {}); // archived is still theirs
  await prisma.enrollment.update({ ...archived, data: { archivedAt: null } });
  assert.equal((await prisma.gift.findUnique({ where: { orderId: id } })).claimedAt, null);

  // Sent to a corrected address: only the newest link works.
  const now = (await ok('ravi', 'POST', `/gifts/${id}/send`, { email: people.gone.email, name: 'Gone' })).find((g) => g.id === id);
  assert.deepEqual([now.to.email, now.sendsLeft], [people.gone.email, 3]);
  const token = await linkFor(people.gone.email);
  await refused(404, 'GIFT_NOT_FOUND', 'friend', 'POST', `/gifts/open/${old}`, {});
  assert.equal((await ok('gone', 'GET', `/gifts/open/${token}`)).state, 'open');

  // Five emails in all, also when asked for at once.
  const more = await Promise.all([1, 2, 3, 4, 5].map(() => call('ravi', 'POST', `/gifts/${id}/send`, { email: people.gone.email })));
  assert.deepEqual(more.map((r) => r.status).sort(), [200, 200, 200, 409, 409]);
  assert.equal(more.find((r) => r.status === 409).body.code, 'GIFT_SENT_TOO_OFTEN');
  assert.equal((await giftMails(people.gone.email, 4)).length, 4);
});

tc('API-GIFT-04', async (t) => {
  if (needsSandbox(t)) return;
  const id = await give('gone', 'a', 'friend', { name: 'Friend', message: 'Enjoy' });
  const mails = (await giftMails(people.friend.email, 2)).filter((m) => m.text.includes('TB Gift a'));
  const data = await ok('gone', 'GET', '/account/export');
  assert.deepEqual([data.purchases[0].gift.to, data.purchases[0].gift.message], [people.friend.email, 'Enjoy']);
  await ok('gone', 'POST', '/account/delete', { password: people.gone.password });
  const row = await prisma.gift.findUnique({ where: { orderId: id } });
  assert.deepEqual([row.recipientEmail, row.recipientName, row.message], [null, null, null]);
  const [token] = tokensIn(mails);
  assert.equal((await ok('friend', 'GET', `/gifts/open/${token}`)).from, 'Someone');
  assert.equal((await accept('friend', token)).status, 200, 'a paid gift can still be accepted');
  assert.ok(await enrolled('friend', 'a'));
});

const checked = async (p) => {
  await settle(p);
  const found = await axeViolations(p);
  assert.deepEqual(found, [], describeViolations(found));
};
const noSideways = async (p) => assert.ok((await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, 'no sideways scroll');

tc('UI-129', async (t) => {
  if (needsSandbox(t)) return;
  const j = await journey('UI-129', { session: s.viewer });
  const { page: p } = j;
  try {
    await j.go(`/courses/${slug('a')}`);
    await p.getByRole('link', { name: 'Buy as a gift' }).click();
    await p.getByRole('heading', { name: 'Give this course', level: 1 }).waitFor();
    const buy = p.getByRole('button', { name: 'Buy the gift for ₹1,180' });
    await buy.click();
    await p.getByText('Enter the email address to send the gift to.').waitFor();
    assert.equal(await p.evaluate(() => document.activeElement?.getAttribute('name')), 'email');
    await checked(p);
    await p.getByLabel('Their email address').fill(people.viewer.email);
    await buy.click();
    await p.getByText('That is your own address.').waitFor();
    await p.getByLabel('Their email address').fill('tb-gift-typo@example.test');
    assert.equal(await p.getByText('That is your own address.').count(), 0, 'correcting it takes the message away');
    await p.getByLabel('Their name (optional)').fill('Asha');
    await p.getByLabel('Your message (optional)').fill('Happy birthday!');
    await p.setViewportSize({ width: 320, height: 720 });
    await checked(p);
    await noSideways(p);
    await j.step('Who the gift is for, on a small phone', { fullPage: true });
    await p.setViewportSize({ width: 1366, height: 860 });
    await buy.click();
    await p.getByRole('dialog').getByText('TB Gift a, a gift').waitFor();
    await j.step('The test checkout says it is a gift');
    await p.getByRole('button', { name: /^Pay ₹1,180 \(test\)$/ }).click();
    await p.getByText('Thank you. Your gift is on its way').waitFor();
    await checked(p);
    await j.step('The gift is paid and sent');

    await p.getByRole('link', { name: 'See your gifts' }).click();
    await p.getByText('Waiting to be accepted').waitFor();
    await p.getByRole('button', { name: /^Send again or change the address/ }).click();
    await p.getByLabel('Their email address').fill(people.asha.email);
    await checked(p);
    await p.getByRole('button', { name: 'Send the gift' }).click();
    await p.getByText(`Sent to ${people.asha.email}. The link sent before no longer works.`).waitFor();
    await p.setViewportSize({ width: 320, height: 720 });
    await checked(p);
    await noSideways(p);
    await j.step('Gifts: sent again to the right address');
    await p.setViewportSize({ width: 1366, height: 860 });
    await j.go('/purchases');
    await p.getByText(`Gift for ${people.asha.email}`).waitFor();
    await checked(p);
    await j.step('The gift in Purchases');
  } finally {
    await j.close();
  }
});

tc('UI-130', async (t) => {
  if (needsSandbox(t)) return;
  await prisma.enrollment.deleteMany({ where: { userId: people.friend.id } });
  const before = (await inbox(people.friend.email, 'has given you')).length;
  await give('viewer', 'b', 'friend', { name: 'Friend', message: 'Happy birthday!\nEnjoy it.' });
  const mails = await giftMails(people.friend.email, before + 1);
  const token = tokensIn(mails.filter((m) => m.text.includes('Happy birthday!')))[0];

  const guest = await journey('UI-130', { viewport: { width: 320, height: 720 } });
  try {
    await guest.go(`/gifts/${token}`);
    await guest.page.getByText('Happy birthday!').waitFor();
    const next = `next=${encodeURIComponent(`/gifts/${token}`)}`;
    for (const name of ['Create a free account', 'Log in']) assert.ok((await guest.page.locator('main, section').getByRole('link', { name, exact: true }).last().getAttribute('href')).endsWith(next), name);
    await checked(guest.page);
    await noSideways(guest.page);
    await guest.step('The gift before logging in, on a small phone');
  } finally {
    await guest.close();
  }

  const j = await journey('UI-130', { session: s.friend, joins: guest });
  const { page: p } = j;
  try {
    await j.go(`/gifts/${token}`);
    const button = p.getByRole('button', { name: 'Accept the gift' });
    await button.waitFor();
    assert.equal(await enrolled('friend', 'b'), null, 'opening the page accepts nothing');
    await checked(p);
    await j.step('The gift, signed in');
    await button.click();
    await p.waitForURL(`**/learn/${slug('b')}**`);
    assert.ok(await enrolled('friend', 'b'));
    await j.go(`/gifts/${token}`);
    await p.getByRole('heading', { name: 'This gift is yours' }).waitFor();
    await checked(p);
    await j.step('Opened again: the gift is theirs');
    await j.go(`/gifts/${'A'.repeat(43)}`);
    await p.getByRole('heading', { name: 'This gift link doesn’t work' }).waitFor();
    await checked(p);
    await j.step('A link that doesn’t work');
  } finally {
    await j.close();
  }
});
