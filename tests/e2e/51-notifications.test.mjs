/**
 * In-app notifications (FR-NOT-003): the bell in the header with the unread count, and the Notifications page
 * (API-INB-01 to API-INB-05, UI-106, UI-107, UI-138). A notification is read when opened or with Mark all as read; read
 * ones are deleted after 90 days by the worker's daily clean-up, and people can delete theirs, one or all at once.
 *
 * Uses throwaway accounts; most notifications are made directly in the database, and one is sent for real, by an
 * instructor's announcement to a course (tb-inb-course) made in the database. Everything is deleted afterwards.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { cleanUpNotifications } from '../../apps/worker/dist/jobs/housekeeping.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, prisma } from './helpers.mjs';

const SLUG = 'tb-inb-course';
const s = {};
const people = {};

const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const minutesAgo = (m) => new Date(Date.now() - m * 60_000);
/** Notifications for someone, made directly: [title, minutes ago, extra fields]. */
const make = (key, list) =>
  prisma.notification.createMany({
    data: list.map(([title, ago, extra = {}]) => ({ userId: people[key].id, type: 'test.note', title, body: `About ${title}.`, link: '/my-learning', createdAt: minutesAgo(ago), ...extra })),
  });

const removeAll = async () => {
  await prisma.enrollment.deleteMany({ where: { course: { slug: SLUG } } });
  await prisma.course.deleteMany({ where: { slug: SLUG } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  for (const key of ['ann', 'bob', 'teacher', 'ui']) {
    const a = await createAccount(`inb-${key}`);
    s[key] = a.session;
    people[key] = { id: a.user.id, email: a.email };
  }
  await prisma.user.update({ where: { id: people.teacher.id }, data: { name: 'TB Inbox Teacher', roles: ['LEARNER', 'INSTRUCTOR'], instructorProfile: { create: { termsAcceptedAt: new Date(), termsVersion: 'test' } } } });
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-INB-01', async () => {
  for (const [method, path] of [['GET', '/notifications'], ['GET', '/notifications/unread-count'], ['POST', '/notifications/read-all'], ['POST', '/notifications/x/read'], ['DELETE', '/notifications/x'], ['DELETE', '/notifications']])
    assert.equal((await call(null, method, path)).status, 401, `${method} ${path}`);
  assert.deepEqual(await ok('ann', 'GET', '/notifications'), { notifications: [], nextCursor: null, unread: 0 });

  // 25 notifications, the newest first; 3 of them read; one with a link to another site.
  await make('ann', Array.from({ length: 25 }, (_, i) => [`Note ${i + 1}`, 100 - i, i < 3 ? { readAt: new Date() } : {}]));
  await make('ann', [['Outside link', 1, { link: 'https://evil.example/' }]]);
  await make('bob', [['Bob only', 1]]);
  const first = await ok('ann', 'GET', '/notifications');
  assert.equal(first.unread, 23);
  assert.equal(first.notifications.length, 20);
  assert.deepEqual(first.notifications.slice(0, 3).map((n) => n.title), ['Outside link', 'Note 25', 'Note 24']);
  assert.equal(first.notifications[0].link, null, 'a link off the site is never given');
  assert.deepEqual(Object.keys(first.notifications[1]).sort(), ['body', 'createdAt', 'id', 'link', 'read', 'title', 'type']);
  assert.deepEqual([first.notifications[1].link, first.notifications[1].read], ['/my-learning', false]);
  const second = await ok('ann', 'GET', `/notifications?cursor=${first.nextCursor}`);
  assert.deepEqual(second.notifications.map((n) => [n.title, n.read]), [['Note 6', false], ['Note 5', false], ['Note 4', false], ['Note 3', true], ['Note 2', true], ['Note 1', true]]);
  assert.equal(second.nextCursor, null);
  // Only the unread ones; the count for the bell; nobody else's.
  const unread = await ok('ann', 'GET', '/notifications?unread=1');
  assert.ok(unread.notifications.every((n) => !n.read));
  assert.deepEqual(await ok('ann', 'GET', '/notifications/unread-count'), { unread: 23 });
  assert.deepEqual((await ok('bob', 'GET', '/notifications')).notifications.map((n) => n.title), ['Bob only']);
  // Listing them read nothing.
  assert.deepEqual(await ok('ann', 'GET', '/notifications/unread-count'), { unread: 23 });
});

tc('API-INB-02', async () => {
  const [top] = (await ok('ann', 'GET', '/notifications')).notifications.filter((n) => n.title === 'Note 25');
  assert.deepEqual(await ok('ann', 'POST', `/notifications/${top.id}/read`), { unread: 22, link: '/my-learning' });
  assert.deepEqual(await ok('ann', 'POST', `/notifications/${top.id}/read`), { unread: 22, link: '/my-learning' }, 'reading it again changes nothing');
  assert.equal((await ok('ann', 'GET', '/notifications')).notifications.find((n) => n.id === top.id).read, true);
  // Someone else's: as if it weren't there.
  const bobs = (await ok('bob', 'GET', '/notifications')).notifications[0];
  assert.equal((await call('ann', 'POST', `/notifications/${bobs.id}/read`)).body.code, 'NOTIFICATION_NOT_FOUND');
  assert.equal((await call('ann', 'DELETE', `/notifications/${bobs.id}`)).status, 404);
  assert.deepEqual(await ok('bob', 'GET', '/notifications/unread-count'), { unread: 1 });
  // Delete one, unread: the count drops.
  const other = (await ok('ann', 'GET', '/notifications?unread=1')).notifications[0];
  assert.deepEqual(await ok('ann', 'DELETE', `/notifications/${other.id}`), { unread: 21 });
  assert.equal((await call('ann', 'DELETE', `/notifications/${other.id}`)).status, 404);
  // Mark all as read: only Ann's.
  assert.deepEqual(await ok('ann', 'POST', '/notifications/read-all'), { unread: 0 });
  assert.equal((await ok('ann', 'GET', '/notifications?unread=1')).notifications.length, 0);
  assert.deepEqual(await ok('bob', 'GET', '/notifications/unread-count'), { unread: 1 });
});

tc('API-INB-03', async () => {
  // A real one: the instructor announces to a course Bob is enrolled in; it is in Bob's list, unread, leading to it.
  const course = await prisma.course.create({ data: { slug: SLUG, title: 'TB Inbox Course', priceMinor: 0, status: 'PUBLISHED', instructorId: people.teacher.id } });
  await prisma.enrollment.create({ data: { userId: people.bob.id, courseId: course.id } });
  await ok('teacher', 'POST', `/studio/announcements/${SLUG}`, { title: 'Welcome to the course', body: 'Start with the first module this week.' });
  const list = await ok('bob', 'GET', '/notifications');
  assert.equal(list.unread, 2);
  assert.deepEqual(
    [list.notifications[0].type, list.notifications[0].title, list.notifications[0].body, list.notifications[0].link, list.notifications[0].read],
    ['course.announcement', 'TB Inbox Course: Welcome to the course', 'Start with the first module this week.', `/courses/${SLUG}#announcements`, false],
  );
  // Turned off on Qademy, the next isn't listed (it may still be emailed).
  await ok('bob', 'PATCH', '/account/notifications', { topics: { 'course-announcements': { inApp: false } } });
  await prisma.announcement.updateMany({ where: { courseId: course.id }, data: { createdAt: minutesAgo(60 * 24 * 8) } });
  await ok('teacher', 'POST', `/studio/announcements/${SLUG}`, { title: 'Second message', body: 'Not on Qademy for Bob this time.' });
  assert.deepEqual(await ok('bob', 'GET', '/notifications/unread-count'), { unread: 2 });
});

tc('API-INB-04', async () => {
  // The daily clean-up deletes read notifications over 90 days old, and nothing else.
  const day = 24 * 60;
  await make('bob', [
    ['Old read', 100 * day, { readAt: minutesAgo(99 * day) }],
    ['Old unread', 100 * day],
    ['Recent read', 10 * day, { readAt: new Date() }],
    ['Just under 90 days', 89 * day, { readAt: new Date() }],
  ]);
  const deleted = await cleanUpNotifications();
  assert.ok(deleted >= 1);
  const titles = (await prisma.notification.findMany({ where: { userId: people.bob.id }, select: { title: true } })).map((n) => n.title);
  assert.ok(!titles.includes('Old read'));
  for (const t of ['Old unread', 'Recent read', 'Just under 90 days']) assert.ok(titles.includes(t), t);
  assert.equal(await cleanUpNotifications(), 0, 'nothing more the second time');
});

/** Every signed-in role: [roles, admin role]. */
const ROLES = {
  learner: [['LEARNER'], null],
  instructor: [['LEARNER', 'INSTRUCTOR'], null],
  moderator: [['LEARNER', 'ADMIN'], 'CONTENT_MODERATOR'],
  support: [['LEARNER', 'ADMIN'], 'SUPPORT'],
  finance: [['LEARNER', 'ADMIN'], 'FINANCE'],
  super: [['LEARNER', 'ADMIN'], 'SUPER_ADMIN'],
};

tc('API-INB-05', async () => {
  const kept = await prisma.notification.count({ where: { userId: people.bob.id } });
  assert.ok(kept > 0);
  for (const [key, [roles, adminRole]] of Object.entries(ROLES)) {
    await prisma.user.update({ where: { id: people.ann.id }, data: { roles, adminRole } });
    await prisma.notification.deleteMany({ where: { userId: people.ann.id } });
    // More than a page, some read.
    await make('ann', Array.from({ length: 23 }, (_, i) => [`${key} ${i}`, i + 1, i % 2 ? { readAt: new Date() } : {}]));
    assert.deepEqual(await ok('ann', 'DELETE', '/notifications'), { deleted: 23, unread: 0 }, key);
    assert.deepEqual(await ok('ann', 'GET', '/notifications'), { notifications: [], nextCursor: null, unread: 0 }, key);
    assert.deepEqual(await ok('ann', 'DELETE', '/notifications'), { deleted: 0, unread: 0 }, `${key}: nothing left to delete`);
  }
  assert.equal(await prisma.notification.count({ where: { userId: people.bob.id } }), kept, 'nobody else’s');
  // A new one still arrives afterwards.
  await make('ann', [['After', 0]]);
  assert.deepEqual((await ok('ann', 'GET', '/notifications')).notifications.map((n) => n.title), ['After']);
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

tc('UI-106', async () => {
  await make('ui', [
    ['Your assignment was graded', 30, { body: 'Loops project: 18 of 20. Well done.', link: '/my-learning' }],
    ['New answer to your question', 20, { body: 'TB Inbox Teacher answered “Why does range stop early?”', link: '/purchases' }],
    ['Python Basics: Live session on Friday', 10, { body: 'Join me on Friday at 6 pm.', link: '/account' }],
  ]);
  await run('UI-106', { session: s.ui }, async (j) => {
    const { page: p } = j;
    await j.go('/courses');
    const bell = p.getByRole('banner').getByRole('link', { name: 'Notifications, 3 unread' });
    await bell.waitFor();
    await settle(p);
    await j.step('The bell in the header shows 3 unread notifications');

    await bell.hover();
    const panel = p.getByRole('banner').getByRole('link', { name: /^Unread: New answer to your question/ });
    await panel.waitFor();
    await p.getByRole('banner').getByText('See all notifications').waitFor();
    await settle(p);
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('Hover it: the latest notifications, the unread ones marked');

    await panel.click();
    await p.waitForURL(/\/purchases$/);
    await p.getByRole('banner').getByRole('link', { name: 'Notifications, 2 unread' }).waitFor();
    await settle(p);
    await j.step('Open one: it leads to its page and the count drops to 2');
  });
});

tc('UI-107', async () => {
  await run('UI-107', { session: s.ui }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/notifications');
    await main.getByRole('heading', { name: 'Notifications', level: 1 }).waitFor();
    await main.getByRole('link', { name: 'Unread (2)' }).waitFor();
    await main.getByRole('article').filter({ hasText: 'Your assignment was graded' }).getByText('New').waitFor();
    await settle(p);
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('Notifications: newest first, the unread ones marked New');

    await main.getByRole('button', { name: 'Mark as read: Your assignment was graded' }).click();
    await main.getByRole('link', { name: 'Unread (1)' }).waitFor();
    await p.getByRole('banner').getByRole('link', { name: 'Notifications, 1 unread' }).waitFor();
    await main.getByRole('button', { name: 'Delete: New answer to your question' }).click();
    await main.getByText('Deleted: New answer to your question').waitFor();
    await settle(p);
    await j.step('Mark one as read and delete another: the bell follows');

    await main.getByRole('button', { name: 'Mark all as read' }).click();
    await main.getByText('All your notifications are marked as read.').waitFor();
    await p.getByRole('banner').getByRole('link', { name: 'Notifications', exact: true }).waitFor();
    await main.getByRole('link', { name: 'Unread (0)' }).click();
    await main.getByText('You’ve read all your notifications.').waitFor();
    await settle(p);
    await j.step('Mark all as read: nothing unread is left');
  });
});

tc('UI-138', async () => {
  await prisma.user.update({ where: { id: people.ui.id }, data: { roles: ['LEARNER', 'ADMIN'], adminRole: 'SUPER_ADMIN' } });
  await prisma.notification.deleteMany({ where: { userId: people.ui.id } });
  await make('ui', Array.from({ length: 22 }, (_, i) => [`Note ${i + 1}`, 60 - i, i < 19 ? { readAt: new Date() } : {}]));
  await run('UI-138', { session: s.ui, viewport: { width: 360, height: 740 } }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/notifications');
    const all = main.getByRole('button', { name: 'Delete all', exact: true });
    await all.click();
    const ask = main.getByRole('group', { name: /^Delete all your notifications, read and unread \(3 unread\)\?/ });
    await ask.waitFor();
    const keep = ask.getByRole('button', { name: 'Keep them' });
    assert.ok(await keep.evaluate((b) => b === document.activeElement), 'the safe choice has the focus');
    await settle(p);
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    assert.ok((await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, 'fits a phone');
    await j.step('Delete all asks first, on a phone');

    await keep.click();
    await ask.waitFor({ state: 'detached' });
    await p.waitForFunction(() => document.activeElement?.textContent === 'Delete all');
    assert.equal(await prisma.notification.count({ where: { userId: people.ui.id } }), 22);
    await j.step('Keep them: nothing is deleted');

    await all.click();
    await ask.getByRole('button', { name: 'Yes, delete all' }).click();
    await main.getByText('Deleted 22 notifications.').waitFor();
    await main.getByText(/^No notifications\./).waitFor();
    assert.equal(await all.count(), 0);
    assert.equal(await main.getByRole('button', { name: 'Show older notifications' }).count(), 0);
    await p.getByRole('banner').getByRole('link', { name: 'Notifications', exact: true }).waitFor();
    assert.equal(await prisma.notification.count({ where: { userId: people.ui.id } }), 0);
    await j.step('Yes, delete all: the list is empty, older ones too, and the bell shows none');

    await p.reload();
    await main.getByText(/^No notifications\./).waitFor();
  });
});
