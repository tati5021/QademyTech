/**
 * Course announcements (FR-INS-015, FR-COM-003): instructors send announcements to the learners of their courses, who
 * get them on Qademy and by email as they choose and read them on the course page (API-ANN-01 to API-ANN-04, UI-104,
 * UI-105).
 *
 * A free published course (tb-ann-course) is made directly in the database, with its own instructor and throwaway
 * learners; everything is deleted afterwards.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, inbox, login, prisma, waitForMail } from './helpers.mjs';

const SLUG = 'tb-ann-course';
const OTHER = 'tb-ann-other';
const TITLE = 'TB Announce Course';
const STUDIO = `/studio/announcements/${SLUG}`;
const LEARN = `/learning/courses/${SLUG}/announcements`;
const s = {};
const people = {};
const ids = {};

const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const notes = (key) => prisma.notification.findMany({ where: { userId: people[key].id, type: 'course.announcement' }, orderBy: { createdAt: 'asc' } });

const removeAll = async () => {
  await prisma.enrollment.deleteMany({ where: { course: { slug: { in: [SLUG, OTHER] } } } });
  await prisma.course.deleteMany({ where: { slug: { in: [SLUG, OTHER] } } }); // its announcements go with it
  await prisma.notification.deleteMany({ where: { title: { startsWith: `${TITLE}:` } } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  s.mod = (await login(TEST_MODERATOR.email, TEST_MODERATOR.password)).session.value;
  for (const key of ['teacher', 'other', 'ann', 'bob', 'quiet', 'out']) {
    const a = await createAccount(`ann-${key}`);
    s[key] = a.session;
    people[key] = { id: a.user.id, email: a.email };
  }
  for (const key of ['teacher', 'other'])
    await prisma.user.update({ where: { id: people[key].id }, data: { name: key === 'teacher' ? 'TB Ann Teacher' : 'TB Other Teacher', roles: ['LEARNER', 'INSTRUCTOR'], instructorProfile: { create: { termsAcceptedAt: new Date(), termsVersion: 'test' } } } });
  const course = await prisma.course.create({ data: { slug: SLUG, title: TITLE, priceMinor: 0, status: 'PUBLISHED', instructorId: people.teacher.id } });
  ids.course = course.id;
  await prisma.course.create({ data: { slug: OTHER, title: 'TB Announce Other', priceMinor: 0, status: 'PUBLISHED', instructorId: people.other.id } });
  for (const key of ['ann', 'bob', 'quiet']) await prisma.enrollment.create({ data: { userId: people[key].id, courseId: course.id } });
  // Quiet turned announcement emails off, but keeps them on Qademy.
  await ok('quiet', 'PATCH', '/account/notifications', { topics: { 'course-announcements': { email: false } } });
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-ANN-01', async () => {
  assert.equal((await call(null, 'GET', '/studio/announcements')).status, 401);
  assert.equal((await call('ann', 'GET', '/studio/announcements')).status, 403, 'learners don’t send announcements');
  assert.equal((await call('other', 'GET', STUDIO)).body.code, 'COURSE_NOT_FOUND', 'only the course’s own instructor');
  assert.equal((await call('other', 'POST', STUDIO, { title: 'Not my course', body: 'Hello to learners who are not mine.' })).status, 404);
  const list = await ok('teacher', 'GET', '/studio/announcements');
  assert.deepEqual(list, [{ slug: SLUG, title: TITLE, learners: 3, sent: 0, lastSentAt: null }]);
  const bad = await call('teacher', 'POST', STUDIO, { title: 'Hi', body: 'short' });
  assert.equal(bad.body.code, 'ANNOUNCEMENT_INVALID');
  assert.deepEqual(Object.keys(bad.body.fields).sort(), ['body', 'title']);
  const fresh = await ok('teacher', 'GET', STUDIO);
  assert.deepEqual([fresh.announcements, fresh.nextAllowedAt, fresh.sentThisWeek, fresh.course.learners], [[], null, 0, 3]);
});

tc('API-ANN-02', async () => {
  const sent = await ok('teacher', 'POST', STUDIO, { title: 'New page on loops', body: 'I added a page on while loops.\n\nTry its exercises.' });
  assert.equal(sent.announcements.length, 1);
  const a = sent.announcements[0];
  ids.first = a.id;
  assert.deepEqual([a.title, a.body, a.recipients, a.author.name], ['New page on loops', 'I added a page on while loops.\n\nTry its exercises.', 3, 'TB Ann Teacher']);
  // Each learner is told on Qademy, as they chose.
  for (const key of ['ann', 'bob', 'quiet']) {
    const [n] = await notes(key);
    assert.deepEqual([n.title, n.link], [`${TITLE}: New page on loops`, `/courses/${SLUG}#announcements`], key);
  }
  assert.equal((await notes('out')).length, 0, 'not enrolled');
  assert.equal(await prisma.notification.count({ where: { userId: people.teacher.id, type: 'course.announcement' } }), 0, 'not the instructor');
  // And by email, with a one-click unsubscribe, unless they turned it off.
  const [mail] = await waitForMail(people.ann.email, { subject: `${TITLE}: New page on loops` });
  assert.match(mail.text, /I added a page on while loops\./);
  assert.match(mail.text, /\/unsubscribe\?token=/);
  assert.match(mail.text, /enrolled in this course/);
  await waitForMail(people.bob.email, { subject: `${TITLE}: New page on loops` });
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal((await inbox(people.quiet.email, `${TITLE}: New page on loops`)).length, 0, 'Quiet turned the emails off');
});

tc('API-ANN-03', async () => {
  // The learners, the instructor and course reviewers read them; others can't.
  const read = await ok('ann', 'GET', LEARN);
  assert.deepEqual(read.announcements.map((a) => a.title), ['New page on loops']);
  assert.equal(read.nextCursor, null);
  await ok('teacher', 'GET', LEARN);
  await ok('mod', 'GET', LEARN);
  assert.equal((await call('out', 'GET', LEARN)).body.code, 'NOT_ENROLLED');
  assert.equal((await call(null, 'GET', LEARN)).status, 401);
  assert.equal((await call('ann', 'GET', '/learning/courses/tb-ann-nope/announcements')).status, 404);
  // A learner who enrols later sees the earlier announcements too.
  await prisma.enrollment.create({ data: { userId: people.out.id, courseId: ids.course } });
  assert.equal((await ok('out', 'GET', LEARN)).announcements.length, 1);
  await prisma.enrollment.deleteMany({ where: { userId: people.out.id, courseId: ids.course } });
});

tc('API-ANN-04', async () => {
  await ok('teacher', 'POST', STUDIO, { title: 'Second announcement', body: 'A second message for the week.' });
  const third = await ok('teacher', 'POST', STUDIO, { title: 'Third announcement', body: 'A third message for the week.' });
  assert.equal(third.sentThisWeek, 3);
  assert.ok(third.nextAllowedAt, 'the limit is reached');
  // The oldest of the three is the first; it leaves the window 7 days after it was sent.
  const first = await prisma.announcement.findUniqueOrThrow({ where: { id: ids.first } });
  assert.equal(third.nextAllowedAt, new Date(first.createdAt.getTime() + 7 * 86_400_000).toISOString());
  const fourth = await call('teacher', 'POST', STUDIO, { title: 'Fourth announcement', body: 'One too many for the week.' });
  assert.deepEqual([fourth.status, fourth.body.code, fourth.body.nextAllowedAt], [403, 'TOO_MANY_ANNOUNCEMENTS', third.nextAllowedAt]);
  assert.match(fourth.body.message, /3 announcements in any 7 days\. You can send the next one from /);

  // Delete one: learners no longer see it, but it still counts for the week.
  const after = await ok('teacher', 'DELETE', `${STUDIO}/${ids.first}`);
  assert.ok(!after.announcements.some((a) => a.id === ids.first));
  assert.equal(after.sentThisWeek, 3);
  assert.ok(after.nextAllowedAt);
  assert.ok(!(await ok('ann', 'GET', LEARN)).announcements.some((a) => a.id === ids.first));
  assert.equal((await call('teacher', 'DELETE', `${STUDIO}/${ids.first}`)).body.code, 'ANNOUNCEMENT_NOT_FOUND');
  assert.equal((await call('other', 'DELETE', `${STUDIO}/${third.announcements[0].id}`)).status, 404, 'not theirs');
  assert.equal((await ok('teacher', 'GET', '/studio/announcements'))[0].sent, 2);
  // Once the oldest is over 7 days old, the next can go.
  await prisma.announcement.update({ where: { id: ids.first }, data: { createdAt: new Date(Date.now() - 8 * 86_400_000) } });
  assert.equal((await ok('teacher', 'GET', STUDIO)).nextAllowedAt, null);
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

tc('UI-104', async () => {
  await run('UI-104', { session: s.teacher }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/instructor');
    await main.getByRole('link', { name: 'Announcements' }).click();
    await main.getByRole('heading', { name: 'Announcements', level: 1 }).waitFor();
    await main.getByText('2 of 3 sent in the last 7 days.', { exact: false }).waitFor();
    await settle(p);
    await j.step('Instructor › Announcements: the course, its 3 learners and the two sent');

    await main.getByLabel('Title').fill('Live');
    await main.getByRole('button', { name: 'Send to 3 learners' }).click();
    await main.getByText('Give it a title of at least 5 characters.').waitFor();
    await main.getByText('Write the announcement in at least 10 characters.').waitFor();
    await j.step('Too short a title and message are refused, saying why');

    await main.getByLabel('Title').fill('Live session on Friday');
    await main.getByLabel('Message').fill('Join me on Friday at 6 pm for a live session on loops.\nBring your questions.');
    await main.getByRole('button', { name: 'Send to 3 learners' }).click();
    await main.getByText(`Sent to 3 learners of “${TITLE}”.`).waitFor();
    await main.getByRole('article').filter({ hasText: 'Live session on Friday' }).waitFor();
    await main.getByText('You’ve sent 3 announcements to this course in the last 7 days.', { exact: false }).waitFor();
    await settle(p);
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('Sent to the 3 learners; it is listed, and the week’s limit is reached');
  });
  await waitForMail(people.bob.email, { subject: `${TITLE}: Live session on Friday` });
});

tc('UI-105', async () => {
  await run('UI-105', { session: s.ann }, async (j) => {
    const { page: p } = j;
    await j.go(`/courses/${SLUG}#announcements`);
    const section = p.getByRole('region', { name: 'Announcements' });
    const live = section.getByRole('article', { name: 'Live session on Friday' });
    await live.waitFor();
    await live.getByText('Join me on Friday at 6 pm for a live session on loops.', { exact: false }).waitFor();
    await live.getByText('TB Ann Teacher', { exact: false }).waitFor();
    assert.deepEqual(await section.getByRole('heading', { level: 3 }).allInnerTexts(), ['Live session on Friday', 'Third announcement', 'Second announcement']);
    await live.scrollIntoViewIfNeeded();
    await settle(p);
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('A learner opens the course from the email: its announcements, newest first');
  });
});

tc('UI-125', async () => {
  const course = await prisma.course.findUnique({ where: { slug: SLUG }, select: { id: true } });
  const body = Array.from({ length: 12 }, (_, i) => `Line ${i + 1} of the plan for next month.`).join('\n');
  await prisma.announcement.create({ data: { courseId: course.id, title: 'The plan for next month', body, recipients: 3, createdAt: new Date(Date.now() - 10 * 86_400_000) } });
  await run('UI-125', { session: s.teacher }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    const plan = main.getByRole('article', { name: 'The plan for next month' });
    await j.go(`/instructor/announcements?course=${SLUG}`);
    const text = plan.getByText('Line 1 of the plan', { exact: false });
    const cut = () => text.evaluate((e) => e.scrollHeight > e.clientHeight + 1);
    await plan.getByRole('button', { name: 'Read all: The plan for next month' }).waitFor();
    assert.equal(await cut(), true, 'only the first lines show');
    assert.equal(await main.getByRole('article', { name: 'Live session on Friday' }).getByRole('button', { name: /^Read all/ }).count(), 0, 'a short one shows whole');
    await plan.scrollIntoViewIfNeeded();
    await j.step('A long announcement shows its first 4 lines, with Read all');

    await plan.getByRole('button', { name: /^Read all/ }).click();
    const less = plan.getByRole('button', { name: 'Show less: The plan for next month' });
    await less.waitFor();
    assert.equal(await cut(), false, 'all 12 lines show');
    assert.equal(await less.getAttribute('aria-expanded'), 'true');
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('Read all shows the whole announcement');

    await plan.getByRole('button', { name: 'Delete: The plan for next month' }).click();
    await plan.getByRole('button', { name: 'Keep it' }).click();
    await plan.getByRole('button', { name: 'Delete: The plan for next month' }).click();
    await j.step('Delete asks first');
    await plan.getByRole('button', { name: 'Yes, delete it' }).click();
    await main.getByText('“The plan for next month” is deleted: learners no longer see it on the course page.').waitFor();
    assert.equal(await plan.count(), 0);
    await j.step('Deleted: it leaves the list; the others stay');
    await j.go(`/instructor/announcements?course=${SLUG}`);
    await main.getByRole('article', { name: 'Live session on Friday' }).waitFor();
    assert.equal(await plan.count(), 0, 'still gone after a reload');
  });
});
