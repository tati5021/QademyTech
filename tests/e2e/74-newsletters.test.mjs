/**
 * Newsletters to chosen people (FR-NOT-005) (API-NWS-01 to API-NWS-04, UI-143).
 *
 * Every newsletter sent here is for people interested in a category made here (tb-nws-topics), so nobody but these
 * throwaway learners ever gets one. Newsletters have subjects starting "TB NWS"; all is deleted afterwards.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { TEST_FINANCE, TEST_MODERATOR, TEST_SUPER_ADMIN, TEST_SUPPORT } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { NewslettersService } from '../../apps/api/dist/modules/newsletters/newsletters.service.js';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { API, api, assertStackUp, cleanUp, createAccount, inbox, login, MAILPIT, prisma, waitForMail } from './helpers.mjs';

const ROOT = '/admin/newsletters';
const CAT = 'tb-nws-topics';
const TOPIC = 'TB Nws Topics';
const s = {};
const people = {};
const started = new Date();
let course;

const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const aim = (more = {}) => ({ group: 'everyone', category: CAT, countries: [], ...more });
const letter = (subject, more = {}) => ({ subject, body: 'First words.\n\n## A heading\n\n<b>Plain</b> words.', buttonLabel: 'See the courses', link: `/courses?category=${CAT}`, audience: aim(), ...more });
const find = (board, subject) => board.newsletters.find((n) => n.subject === subject);
const add = async (subject, more) => find(await ok('support', 'POST', ROOT, letter(subject, more)), subject);
const reach = async (more) => (await ok('support', 'POST', `${ROOT}/audience`, aim(more))).people;
const settled = async (id) => {
  for (let i = 0; i < 60; i++) {
    const n = (await ok('support', 'GET', ROOT)).newsletters.find((x) => x.id === id);
    if (n.status !== 'SENDING') return n;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('still being sent after 15 seconds');
};
const mails = async (who, subject) => (await inbox(people[who].email)).filter((m) => m.Subject === subject).length;

const removeAll = async () => {
  await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('subject:"TB NWS"')}`, { method: 'DELETE' }); // the tests sent to the support account
  await prisma.newsletter.deleteMany({ where: { subject: { startsWith: 'TB NWS' } } });
  await prisma.enrollment.deleteMany({ where: { course: { slug: { startsWith: 'tb-nws' } } } });
  await prisma.course.deleteMany({ where: { slug: { startsWith: 'tb-nws' } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-nws' } } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  for (const [key, who] of [['support', TEST_SUPPORT], ['mod', TEST_MODERATOR], ['finance', TEST_FINANCE], ['admin', TEST_SUPER_ADMIN]]) {
    const res = await login(who.email, who.password);
    s[key] = res.session.value;
    people[key] = { id: res.body.user.id, email: who.email };
  }
  const cat = await prisma.category.create({ data: { slug: CAT, name: TOPIC, position: 999 } });
  // `asha` and `bela` asked for news; `quiet` did not; `held` is suspended; `gone` deletes the account.
  for (const key of ['asha', 'bela', 'quiet', 'held', 'gone']) {
    const a = await createAccount(`nws-${key}`);
    s[key] = a.session;
    people[key] = { id: a.user.id, email: a.email, password: a.password };
    await prisma.user.update({ where: { id: a.user.id }, data: { marketingOptIn: key !== 'quiet', interests: [TOPIC], country: key === 'bela' ? 'AE' : 'IN', suspendedAt: key === 'held' ? new Date() : null } });
  }
  course = await prisma.course.create({ data: { slug: 'tb-nws-course', title: 'TB Nws Course', status: 'PUBLISHED', publishedAt: new Date(), categoryId: cat.id, instructorId: people.quiet.id } });
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await prisma.auditLog.deleteMany({ where: { targetType: 'Newsletter', actorId: { in: [people.support?.id, people.admin?.id].filter(Boolean) }, createdAt: { gte: started } } });
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-NWS-01', async () => {
  const routes = [['GET', ROOT], ['POST', ROOT, letter('TB NWS no')], ['POST', `${ROOT}/audience`, aim()], ['PATCH', `${ROOT}/x`, letter('TB NWS no')], ['DELETE', `${ROOT}/x`], ['POST', `${ROOT}/x/test`], ['POST', `${ROOT}/x/send`], ['POST', `${ROOT}/x/stop`]];
  for (const [method, path, body] of routes) {
    assert.equal((await call(null, method, path, body)).status, 401, `${method} ${path} signed out`);
    for (const who of ['asha', 'mod', 'finance']) assert.equal((await call(who, method, path, body)).status, 403, `${method} ${path} as ${who}`);
  }
  for (const bad of [{ subject: '' }, { link: 'https://example.com' }, { link: '' }, { audience: aim({ group: 'all' }) }, { audience: aim({ countries: ['India'] }) }, { audience: null }, { audience: aim({ category: 'tb-nws-none' }) }]) {
    assert.equal((await call('support', 'POST', ROOT, { ...letter('TB NWS bad'), ...bad })).status, 400, JSON.stringify(bad));
  }
  const n = await add('TB NWS rules');
  assert.deepEqual([n.status, n.audienceText, n.recipients], ['DRAFT', `Everyone; learning or interested in ${TOPIC}`, 0]);
  const changed = find(await ok('admin', 'PATCH', `${ROOT}/${n.id}`, letter('TB NWS rules 2')), 'TB NWS rules 2');
  assert.equal(changed.id, n.id);
  await ok('support', 'DELETE', `${ROOT}/${n.id}`);
  assert.equal((await call('support', 'POST', `${ROOT}/${n.id}/send`)).status, 404);
  const log = await prisma.auditLog.findMany({ where: { targetId: n.id }, orderBy: { createdAt: 'asc' } });
  assert.deepEqual(log.map((l) => l.action), ['newsletter.create', 'newsletter.update', 'newsletter.delete']);
});

tc('API-NWS-02', async () => {
  // Only asha, bela and gone: not someone who never asked for news, nor a suspended account.
  assert.equal(await reach(), 3);
  assert.equal(await reach({ countries: ['AE'] }), 1);
  assert.equal(await reach({ countries: ['AE', 'IN'] }), 3);
  assert.equal(await reach({ group: 'new' }), 3);
  await prisma.user.update({ where: { id: people.bela.id }, data: { createdAt: new Date(Date.now() - 40 * 86_400_000), interests: [] } });
  assert.equal(await reach(), 2, 'neither interested nor enrolled');
  // Enrolled in the subject 40 days ago: away until they learn; completed; a subscriber.
  await prisma.enrollment.create({ data: { userId: people.bela.id, courseId: course.id, createdAt: new Date(Date.now() - 40 * 86_400_000), completedAt: new Date() } });
  const groups = async () => Object.fromEntries(await Promise.all(['everyone', 'new', 'active', 'away', 'not-enrolled', 'completed', 'subscribers', 'not-subscribed', 'instructors'].map(async (g) => [g, await reach({ group: g })])));
  assert.deepEqual(await groups(), { everyone: 3, new: 2, active: 0, away: 1, 'not-enrolled': 2, completed: 1, subscribers: 0, 'not-subscribed': 3, instructors: 0 });
  await prisma.learnerActivity.create({ data: { userId: people.bela.id, courseId: course.id, day: new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`) } });
  await prisma.subscription.create({ data: { userId: people.bela.id, plan: 'MONTHLY', startedAt: new Date(), accessUntil: new Date(Date.now() + 86_400_000) } });
  await prisma.user.update({ where: { id: people.bela.id }, data: { roles: ['LEARNER', 'INSTRUCTOR'] } });
  assert.deepEqual(await groups(), { everyone: 3, new: 2, active: 1, away: 0, 'not-enrolled': 2, completed: 1, subscribers: 1, 'not-subscribed': 2, instructors: 1 });
});

tc('API-NWS-03', async () => {
  const n = await add('TB NWS first');
  assert.deepEqual(await ok('support', 'POST', `${ROOT}/${n.id}/test`), { sentTo: TEST_SUPPORT.email });
  await waitForMail(TEST_SUPPORT.email, { subject: '[Test] TB NWS first' });
  assert.equal(find(await ok('support', 'GET', ROOT), 'TB NWS first').status, 'DRAFT', 'a test leaves it a draft');

  // Sent by several clicks at once: one is taken, and everyone gets one email.
  const clicks = await Promise.all([1, 2, 3].map(() => call('support', 'POST', `${ROOT}/${n.id}/send`)));
  assert.deepEqual(clicks.map((c) => c.status).sort(), [200, 409, 409]);
  const sent = await settled(n.id);
  assert.deepEqual([sent.status, sent.recipients, sent.queued], ['SENT', 3, 3]);
  const [mail] = await waitForMail(people.asha.email, { subject: 'TB NWS first' });
  assert.match(mail.text, /Hi \w+,\s+First words\.\s+A HEADING\s+<b>Plain<\/b> words\./);
  assert.match(mail.text, /See the courses: http\S+\/courses\?category=tb-nws-topics/);
  assert.match(mail.html, /&lt;b&gt;Plain&lt;\/b&gt;/, 'nothing in it is HTML');
  assert.match(mail.text, /you chose to hear about offers and news/);
  for (const who of ['bela', 'gone']) await waitForMail(people[who].email, { subject: 'TB NWS first' });
  await new Promise((r) => setTimeout(r, 1000));
  assert.deepEqual(await Promise.all(['asha', 'bela', 'gone', 'quiet', 'held'].map((w) => mails(w, 'TB NWS first'))), [1, 1, 1, 0, 0]);
  for (const [method, path, body] of [['PATCH', '', letter('TB NWS x')], ['DELETE', ''], ['POST', '/send'], ['POST', '/stop']]) assert.equal((await call('support', method, `${ROOT}/${n.id}${path}`, body)).status, 409, `${method} ${path} once sent`);

  // The mail app's Unsubscribe button, then the next newsletter.
  const token = decodeURIComponent(/\/unsubscribe\?token=([^\s"]+)/.exec(mail.text)[1]);
  const res = await fetch(`${API}/notifications/unsubscribe/one-click?token=${encodeURIComponent(token)}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click' });
  assert.equal(res.status, 200);
  assert.equal(await reach(), 2);
  const second = await add('TB NWS second', { audience: aim({ countries: ['IN'] }) });
  await ok('support', 'POST', `${ROOT}/${second.id}/send`);
  assert.equal((await settled(second.id)).recipients, 1);
  await waitForMail(people.gone.email, { subject: 'TB NWS second' });
  assert.equal(await mails('asha', 'TB NWS second'), 0);
  const nobody = await add('TB NWS nobody', { audience: aim({ countries: ['FR'] }) });
  const none = await call('support', 'POST', `${ROOT}/${nobody.id}/send`);
  assert.deepEqual([none.status, none.body.code], [409, 'NEWSLETTER_NOBODY']);
});

tc('API-NWS-04', async () => {
  // One stopped half-way: bela has it, gone never gets it.
  const make = (subject, deliveries) => prisma.newsletter.create({ data: { subject, body: 'Words.', audience: aim(), status: 'SENDING', recipients: deliveries.length, sentAt: new Date(), deliveries: { create: deliveries } } });
  const half = await make('TB NWS half', [{ userId: people.bela.id, queuedAt: new Date() }, { userId: people.gone.id }]);
  const stopped = (await ok('support', 'POST', `${ROOT}/${half.id}/stop`)).newsletters.find((n) => n.id === half.id);
  assert.deepEqual([stopped.status, stopped.recipients], ['STOPPED', 1]);

  // One cut short (a restart, say) goes on with those left, and leaves out someone who has unsubscribed since.
  const cut = await make('TB NWS cut', [{ userId: people.bela.id, queuedAt: new Date() }, { userId: people.gone.id }, { userId: people.asha.id }]);
  // While the email queue is down, nobody is marked as sent without an email: they wait for the next try.
  const broken = new NewslettersService({ unsubscribeParts: () => ({ data: {}, headers: {} }), sendEmail: () => Promise.reject(new Error('the queue is down')) });
  await broken.deliver();
  const waiting = await prisma.newsletterDelivery.findUnique({ where: { newsletterId_userId: { newsletterId: cut.id, userId: people.gone.id } } });
  assert.equal(waiting.queuedAt, null);
  assert.equal((await prisma.newsletter.findUnique({ where: { id: cut.id } })).status, 'SENDING');
  const next = await add('TB NWS next');
  await ok('support', 'POST', `${ROOT}/${next.id}/send`);
  const done = await settled(cut.id);
  assert.deepEqual([done.status, done.recipients], ['SENT', 2]);
  await waitForMail(people.gone.email, { subject: 'TB NWS cut' });
  assert.deepEqual([await mails('bela', 'TB NWS cut'), await mails('asha', 'TB NWS cut'), await mails('gone', 'TB NWS half')], [0, 0, 0]);

  // In the data download, and gone with the account.
  const data = await ok('gone', 'GET', '/account/export');
  assert.ok(data.newsletters.some((n) => n.subject === 'TB NWS cut') && !data.newsletters.some((n) => n.subject === 'TB NWS half'));
  await ok('gone', 'POST', '/account/delete', { password: people.gone.password });
  assert.equal(await prisma.newsletterDelivery.count({ where: { userId: people.gone.id } }), 0);
});

tc('UI-143', async () => {
  await prisma.user.update({ where: { id: people.asha.id }, data: { marketingOptIn: true, interests: [TOPIC] } });
  await prisma.newsletter.deleteMany({ where: { subject: { startsWith: 'TB NWS' } } });
  const j = await journey('UI-143', { session: s.support });
  const { page: p } = j;
  const main = p.getByRole('main');
  const accessible = async () => {
    await settle(p);
    await p.waitForFunction(() => document.title !== '');
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
  };
  try {
    await j.go('/admin');
    await main.getByRole('link', { name: /^Newsletters/ }).click();
    await main.getByRole('heading', { name: 'Newsletters', level: 1 }).waitFor();
    await main.getByRole('button', { name: '+ Newsletter' }).click();
    const form = main.getByRole('form', { name: 'New newsletter' });
    await form.getByLabel('Subject').fill('TB NWS January');
    await form.getByRole('button', { name: 'Save' }).click();
    await main.getByRole('alert').filter({ hasText: 'Write the text.' }).waitFor();
    await form.getByRole('textbox', { name: 'Text' }).fill('Happy new year.\n\n## New this month\n\nTwo new courses.');
    await form.getByLabel('Button (optional)').fill('See the courses');
    await form.getByLabel('Button’s link').fill('/courses');
    await form.getByLabel('Learning or interested in').selectOption(CAT);
    await form.getByText('Countries:').click();
    await form.getByLabel('India', { exact: true }).check();
    await form.getByText('Reaches 1 person now.').waitFor();
    await accessible();
    await j.step('A new newsletter, and how many people it reaches', { fullPage: true });
    await form.getByRole('button', { name: 'Save' }).click();
    await main.getByRole('status').filter({ hasText: 'as a draft. Nothing is sent yet.' }).waitFor();
    await main.getByRole('button', { name: 'Send me a test: TB NWS January' }).click();
    await main.getByRole('status').filter({ hasText: `on its way to ${TEST_SUPPORT.email}` }).waitFor();
    await main.getByRole('button', { name: 'Send… TB NWS January' }).click();
    const ask = main.getByRole('group', { name: 'Send TB NWS January' });
    await ask.getByText('Email it to 1 person now? It can’t be taken back.').waitFor();
    await accessible();
    await j.step('It asks once more before sending');
    await p.setViewportSize({ width: 320, height: 720 });
    await accessible();
    assert.ok((await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, 'no sideways scroll at 320 px');
    await j.step('The same on a small phone');
    await p.setViewportSize({ width: 1280, height: 800 });
    await ask.getByRole('button', { name: 'Send to 1 person' }).click();
    await main.getByText(/^Sent to 1 person on \d/).waitFor();
    await main.getByRole('button', { name: 'Copy to a new one: TB NWS January' }).waitFor();
    await accessible();
    await j.step('Sent, and kept on record');
    const [mail] = await waitForMail(people.asha.email, { subject: 'TB NWS January' });
    assert.match(mail.html, /New this month/);
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});
