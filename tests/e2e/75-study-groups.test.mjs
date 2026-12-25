/**
 * Study groups for a course (FR-COM-004) (API-SGR-01 to API-SGR-05, UI-144).
 *
 * A free published course (tb-sgr-course) is made directly in the database, with its own instructor and throwaway
 * learners; everything is deleted afterwards.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { TEST_FINANCE, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, inbox, login, prisma, waitForMail } from './helpers.mjs';

const SLUG = 'tb-sgr-course';
const TITLE = 'TB Study Course';
const COURSE = `/learning/courses/${SLUG}/study-groups`;
const started = new Date();
const s = {};
const people = {};
let courseId;

const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const refused = async (status, code, ...args) => {
  const res = await call(...args);
  assert.deepEqual([res.status, res.body.code], [status, code], `${args[0]} ${args[1]} ${args[2]}`);
};
const group = (name, more = {}) => ({ name, about: '', size: 5, startsOn: null, endsOn: null, ...more });
const start = (who, name, more) => ok(who, 'POST', COURSE, group(name, more));
const at = (g, rest = '') => `/study-groups/${g.id}${rest}`;
/** As if everyone in the group last opened it an hour ago. */
const lookAway = (g) => prisma.studyGroupMember.updateMany({ where: { groupId: g.id }, data: { seenAt: new Date(Date.now() - 3_600_000), notifiedAt: null } });
const told = (who, type) => prisma.notification.findMany({ where: { userId: people[who].id, type }, orderBy: { createdAt: 'asc' } });

const removeAll = async () => {
  const groups = await prisma.studyGroup.findMany({ where: { course: { slug: SLUG } }, select: { id: true, messages: { select: { id: true } } } });
  await prisma.report.deleteMany({ where: { targetId: { in: groups.flatMap((g) => [g.id, ...g.messages.map((m) => m.id)]) } } });
  await prisma.studyGroup.deleteMany({ where: { course: { slug: SLUG } } });
  await prisma.enrollment.deleteMany({ where: { course: { slug: SLUG } } });
  await prisma.course.deleteMany({ where: { slug: SLUG } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  for (const [key, who] of [['mod', TEST_MODERATOR], ['finance', TEST_FINANCE]]) {
    const res = await login(who.email, who.password);
    s[key] = res.session.value;
    people[key] = { id: res.body.user.id };
  }
  for (const [key, name] of [['teacher', 'Tara Teacher'], ['ann', 'Ann Adams'], ['bob', 'Bob Brown'], ['cat', 'Cat Clark'], ['dev', 'Dev Dutt'], ['out', 'Olu Outside']]) {
    const a = await createAccount(`sgr-${key}`);
    s[key] = a.session;
    people[key] = { id: a.user.id, email: a.email, password: a.password };
    await prisma.user.update({ where: { id: a.user.id }, data: { name, ...(key === 'teacher' ? { roles: ['LEARNER', 'INSTRUCTOR'] } : {}) } });
  }
  courseId = (await prisma.course.create({ data: { slug: SLUG, title: TITLE, priceMinor: 0, status: 'PUBLISHED', publishedAt: new Date(), instructorId: people.teacher.id } })).id;
  for (const [key, progressPct] of [['ann', 40], ['bob', 10], ['cat', 0], ['dev', 0]]) await prisma.enrollment.create({ data: { userId: people[key].id, courseId, progressPct } });
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await prisma.auditLog.deleteMany({ where: { targetType: { in: ['StudyGroup', 'StudyGroupMessage'] }, actorId: people.mod?.id, createdAt: { gte: started } } });
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-SGR-01', async () => {
  await prisma.studyGroup.deleteMany({ where: { courseId } });
  await refused(401, 'NOT_SIGNED_IN', null, 'GET', COURSE);
  await refused(403, 'NOT_ENROLLED', 'out', 'GET', COURSE);
  await refused(403, 'NOT_ENROLLED', 'out', 'POST', COURSE, group('Outsiders'));
  await refused(400, 'STUDY_GROUP_INVALID', 'ann', 'POST', COURSE, group('x'));
  await refused(400, 'STUDY_GROUP_INVALID', 'ann', 'POST', COURSE, group('Good name', { size: 1000 }));

  const g = await start('ann', 'First group', { about: 'Evenings.', startsOn: '2026-01-01', endsOn: '2026-12-31' });
  assert.deepEqual([g.organiser, g.members, g.joined, g.canManage, g.plannedPct], ['Ann A.', 1, true, true, g.plannedPct]);
  assert.ok(g.plannedPct >= 0 && g.plannedPct <= 100);
  // Someone who hasn't joined sees what it is, and nothing of its people or messages.
  await ok('ann', 'POST', at(g, '/messages'), { body: 'Secret plans' });
  const before = await ok('bob', 'GET', at(g));
  assert.deepEqual([before.people, before.messages, before.canJoin, before.canWrite, before.canManage], [null, null, true, false, false]);
  await refused(403, 'STUDY_GROUP_NOT_MEMBER', 'bob', 'GET', at(g, '/messages'));
  await refused(403, 'STUDY_GROUP_NOT_MEMBER', 'bob', 'POST', at(g, '/messages'), { body: 'Hello' });
  await refused(404, 'STUDY_GROUP_NOT_FOUND', 'out', 'GET', at(g));
  await refused(404, 'STUDY_GROUP_NOT_FOUND', 'finance', 'GET', at(g));

  const after = await ok('bob', 'POST', at(g, '/join'));
  assert.deepEqual(after.people.map((p) => [p.name, p.you, p.organiser, p.progressPct]), [['Ann A.', false, true, 40], ['Bob B.', true, false, 10]]);
  assert.equal(after.messages.messages[0].body, 'Secret plans');
  assert.ok(!JSON.stringify(after).includes(people.ann.email) && !JSON.stringify(after).includes('Adams') && !JSON.stringify(after).includes(people.ann.id), 'no email, surname or account id');
  // The instructor reads and writes without joining; a moderator only reads.
  const teacher = await ok('teacher', 'GET', at(g));
  assert.deepEqual([teacher.joined, teacher.canWrite, teacher.canManage], [false, true, true]);
  const mod = await ok('mod', 'GET', at(g));
  assert.deepEqual([mod.canWrite, mod.canManage, mod.canJoin, mod.people.length], [false, false, false, 2]);
  await refused(403, 'NOT_ENROLLED', 'mod', 'POST', at(g, '/join'));
  await refused(403, 'STUDY_GROUP_NOT_MEMBER', 'mod', 'POST', at(g, '/messages'), { body: 'Hi' });
  // Once the course is no longer theirs, neither is the group.
  await prisma.enrollment.deleteMany({ where: { userId: people.bob.id } });
  await refused(404, 'STUDY_GROUP_NOT_FOUND', 'bob', 'GET', at(g));
  assert.deepEqual(await ok('bob', 'GET', '/study-groups'), []);
  await prisma.enrollment.create({ data: { userId: people.bob.id, courseId, progressPct: 10 } });
  assert.equal((await ok('bob', 'GET', '/study-groups'))[0].name, 'First group');
});

tc('API-SGR-02', async () => {
  await prisma.studyGroup.deleteMany({ where: { courseId } });
  // The last place goes to one of several people at once.
  const g = await start('ann', 'Nearly full');
  await prisma.studyGroup.update({ where: { id: g.id }, data: { size: 2 } });
  const joins = await Promise.all(['bob', 'cat', 'dev'].map((w) => call(w, 'POST', at(g, '/join'))));
  assert.deepEqual(joins.map((r) => r.status).sort(), [200, 409, 409]);
  assert.equal(await prisma.studyGroupMember.count({ where: { groupId: g.id } }), 2);
  const twice = await Promise.all([1, 2].map(() => call('ann', 'POST', at(g, '/join'))));
  assert.deepEqual(twice.map((r) => r.status), [200, 200], 'already in it');
  // Three groups each in a course, however fast they click.
  const more = await Promise.all([1, 2, 3].map((n) => call('ann', 'POST', COURSE, group(`Many ${n}`))));
  assert.deepEqual(more.map((r) => r.status).sort(), [201, 201, 409]);
  const list = await ok('ann', 'GET', COURSE);
  assert.deepEqual([list.joined, list.canJoin], [3, false]);
  assert.deepEqual((await ok('mod', 'GET', COURSE)).canJoin, false);
});

tc('API-SGR-03', async () => {
  await prisma.studyGroup.deleteMany({ where: { courseId } });
  const g = await start('ann', 'To run');
  for (const who of ['bob', 'cat', 'dev']) await ok(who, 'POST', at(g, '/join'));
  await refused(403, 'STUDY_GROUP_NOT_YOURS', 'bob', 'PATCH', at(g), group('Mine now'));
  await refused(403, 'STUDY_GROUP_NOT_YOURS', 'bob', 'DELETE', at(g));
  const changed = await ok('ann', 'PATCH', at(g), group('Renamed', { size: 10 }));
  assert.deepEqual([changed.name, changed.size], ['Renamed', 10]);
  const dev = changed.people.find((p) => p.name === 'Dev D.');
  await refused(403, 'STUDY_GROUP_NOT_YOURS', 'bob', 'DELETE', at(g, `/members/${dev.id}`));
  await refused(409, 'STUDY_GROUP_INVALID', 'teacher', 'DELETE', at(g, `/members/${changed.people[0].id}`));
  assert.equal((await ok('ann', 'DELETE', at(g, `/members/${dev.id}`))).members, 3);
  await refused(403, 'STUDY_GROUP_REMOVED', 'dev', 'POST', at(g, '/join'));
  assert.equal((await told('dev', 'group.removed')).length, 1);
  // Its organiser leaves: whoever has been in it longest takes over. The last one out ends it.
  await ok('ann', 'POST', at(g, '/leave'));
  assert.equal((await ok('bob', 'GET', at(g))).canManage, true);
  assert.equal((await told('bob', 'group.organiser')).length, 1);
  await ok('cat', 'POST', at(g, '/leave'));
  await ok('bob', 'POST', at(g, '/leave'));
  await refused(404, 'STUDY_GROUP_NOT_FOUND', 'bob', 'GET', at(g));
  // The instructor's own group, and deleting a learner's.
  const cohort = await start('teacher', 'Cohort', { size: 50 });
  assert.deepEqual([cohort.byInstructor, cohort.people[0].instructor, cohort.people[0].progressPct], [true, true, null]);
  const other = await start('ann', 'To delete');
  await ok('bob', 'POST', at(other, '/join'));
  await ok('teacher', 'DELETE', at(other));
  assert.deepEqual([(await told('ann', 'group.deleted')).length, (await told('bob', 'group.deleted')).length], [1, 1]);
});

tc('API-SGR-04', async () => {
  await prisma.studyGroup.deleteMany({ where: { courseId } });
  const g = await start('ann', 'Talkers');
  for (const who of ['bob', 'cat']) await ok(who, 'POST', at(g, '/join'));
  // Bob gets one notification until he opens it; Cat turned them off; Ann wrote it.
  await ok('cat', 'PATCH', '/account/notifications', { topics: { 'study-groups': { email: false, inApp: false } } });
  await lookAway(g);
  await ok('ann', 'POST', at(g, '/messages'), { body: 'Shall we do <b>module 1</b>?' });
  await ok('ann', 'POST', at(g, '/messages'), { body: 'By Friday?' });
  const [mail] = await waitForMail(people.bob.email, { subject: 'Ann A. wrote in “Talkers”' });
  assert.match(mail.text, /<b>module 1<\/b>/);
  assert.match(mail.html, /&lt;b&gt;module 1/);
  assert.match(mail.text, /Open the group: http\S+\/study-groups\//);
  assert.deepEqual([(await told('bob', 'group.message')).length, (await told('cat', 'group.message')).length, (await told('ann', 'group.message')).length], [1, 0, 0]);
  assert.equal((await ok('bob', 'GET', '/study-groups'))[0].unread, 2);
  await ok('bob', 'POST', at(g, '/seen'));
  assert.equal((await ok('bob', 'GET', '/study-groups'))[0].unread, 0);
  // Looking at it now, so not told; an hour later, told again.
  await ok('ann', 'POST', at(g, '/messages'), { body: 'Third' });
  assert.equal((await told('bob', 'group.message')).length, 1);
  await lookAway(g);
  await ok('ann', 'POST', at(g, '/messages'), { body: 'Fourth' });
  assert.equal((await told('bob', 'group.message')).length, 2);
  assert.equal((await inbox(people.cat.email)).filter((m) => /Talkers/.test(m.Subject)).length, 0);

  // Pages of 30, in order, and only one's own can be deleted.
  await prisma.studyGroupMessage.createMany({ data: Array.from({ length: 40 }, (_, i) => ({ groupId: g.id, userId: people.cat.id, body: `Old ${i}`, createdAt: new Date(Date.now() - 86_400_000 + i * 1000) })) });
  const first = await ok('bob', 'GET', at(g, '/messages'));
  const rest = await ok('bob', 'GET', at(g, `/messages?before=${first.nextCursor}`));
  assert.deepEqual([first.messages.length, first.messages[0].body, rest.messages.length, rest.messages.at(-1).body, rest.nextCursor], [30, 'Fourth', 14, 'Old 0', null]);
  await refused(404, 'STUDY_GROUP_NOT_FOUND', 'bob', 'DELETE', at(g, `/messages/${first.messages[0].id}`));
  await ok('ann', 'DELETE', at(g, `/messages/${first.messages[0].id}`));
  await refused(400, 'STUDY_GROUP_INVALID', 'bob', 'POST', at(g, '/messages'), { body: ' ' });
  // 30 messages an hour, even all at once.
  const now = new Date();
  await prisma.studyGroupMessage.createMany({ data: Array.from({ length: 28 }, (_, i) => ({ groupId: g.id, userId: people.bob.id, body: `Quick ${i}`, createdAt: now })) });
  const burst = await Promise.all([1, 2, 3, 4].map((n) => call('bob', 'POST', at(g, '/messages'), { body: `Burst ${n}` })));
  assert.deepEqual(burst.map((r) => r.status).sort(), [201, 201, 429, 429]);
});

tc('API-SGR-05', async () => {
  await prisma.studyGroup.deleteMany({ where: { courseId } });
  const g = await start('ann', 'Reported group', { about: 'Buy my things' });
  await ok('bob', 'POST', at(g, '/join'));
  const said = (await ok('ann', 'POST', at(g, '/messages'), { body: 'Rude words' })).messages[0];
  const act = (type, id, action) => ok('mod', 'POST', `/admin/moderation/${type}/${id}`, { action, reason: 'abuse' });
  // A member reports a message; someone who can't read it can't.
  await refused(403, 'STUDY_GROUP_NOT_MEMBER', 'cat', 'POST', at(g, `/messages/${said.id}/report`), { reason: 'abuse' });
  await refused(403, 'REPORT_OWN_POST', 'ann', 'POST', at(g, `/messages/${said.id}/report`), { reason: 'abuse' });
  await ok('bob', 'POST', at(g, `/messages/${said.id}/report`), { reason: 'abuse' });
  await refused(409, 'ALREADY_REPORTED', 'bob', 'POST', at(g, `/messages/${said.id}/report`), { reason: 'spam' });
  const item = (await ok('mod', 'GET', '/admin/moderation')).open.find((i) => i.id === said.id);
  assert.deepEqual([item.type, item.title, item.body, item.link], ['message', 'Reported group', 'Rude words', at(g)]);
  await act('message', said.id, 'hide');
  assert.deepEqual((await ok('bob', 'GET', at(g, '/messages'))).messages, []);
  await act('message', said.id, 'restore');
  assert.equal((await ok('bob', 'GET', at(g, '/messages'))).messages.length, 1);
  await act('message', said.id, 'remove');
  assert.equal(await prisma.studyGroupMessage.count({ where: { id: said.id } }), 0);

  // The group itself, by a learner who hasn't joined: hidden from all but moderators, restored, then removed.
  await ok('cat', 'POST', at(g, '/report'), { reason: 'spam' });
  const hidden = await act('group', g.id, 'hide');
  assert.ok(hidden.hidden.some((i) => i.id === g.id && i.body === 'Buy my things'));
  await refused(404, 'STUDY_GROUP_NOT_FOUND', 'ann', 'GET', at(g));
  assert.equal((await ok('ann', 'GET', COURSE)).groups.length, 0);
  assert.deepEqual([(await ok('mod', 'GET', at(g))).hidden, (await ok('ann', 'GET', '/study-groups')).length], [true, 0]);
  const [note] = await told('ann', 'content.hide').then((n) => n.slice(-1));
  assert.deepEqual([note.title, note.link], [`A moderator hid your study group “Reported group” in “${TITLE}”`, `/courses/${SLUG}/study-groups`]);
  await act('group', g.id, 'restore');
  await ok('ann', 'GET', at(g));
  await act('group', g.id, 'remove');
  await refused(404, 'STUDY_GROUP_NOT_FOUND', 'ann', 'GET', at(g));

  // Everything of theirs is in the data download, and goes with the account; the group carries on.
  const kept = await start('dev', 'Carries on');
  await ok('cat', 'POST', at(kept, '/join'));
  await ok('dev', 'POST', at(kept, '/messages'), { body: 'From Dev' });
  const { community } = await ok('dev', 'GET', '/account/export');
  assert.deepEqual([community.studyGroups[0].group, community.studyGroups[0].organiser, community.studyGroupMessages[0].message], ['Carries on', true, 'From Dev']);
  await ok('dev', 'POST', '/account/delete', { password: people.dev.password });
  const left = await ok('cat', 'GET', at(kept));
  assert.deepEqual([left.members, left.organiser, left.canManage, left.messages.messages.length], [1, 'Cat C.', true, 0]);
});

tc('UI-144', async () => {
  await prisma.studyGroup.deleteMany({ where: { courseId } });
  const j = await journey('UI-144', { session: s.ann });
  const k = await journey('UI-144', { session: s.bob, joins: j });
  const accessible = async (page) => {
    await settle(page);
    await page.waitForFunction(() => document.title !== '');
    const found = await axeViolations(page);
    assert.deepEqual(found, [], describeViolations(found));
  };
  const a = j.page.getByRole('main');
  const b = k.page.getByRole('main');
  try {
    await j.go(`/courses/${SLUG}`);
    await a.getByRole('link', { name: 'Study groups' }).click();
    await a.getByText('There are no study groups yet. Start the first one.').waitFor();
    await a.getByRole('button', { name: 'Start a study group' }).click();
    const form = a.getByRole('form', { name: 'New study group' });
    await form.getByRole('button', { name: 'Save' }).click();
    await form.getByRole('alert').filter({ hasText: 'at least 3 characters' }).waitFor();
    await form.getByLabel('Group name').fill('Weekend learners');
    await form.getByLabel('Description (optional)').fill('Two hours every Saturday.');
    await form.getByLabel('Start day').fill('2026-01-01');
    await form.getByLabel('Finish day').fill('2026-12-31');
    await accessible(j.page);
    await j.step('A learner starts a study group with a plan', { fullPage: true });
    await form.getByRole('button', { name: 'Save' }).click();
    await a.getByRole('heading', { name: 'Weekend learners', level: 1 }).waitFor();
    await a.getByLabel('Your message').fill('Welcome! Shall we start with module 1?');
    await a.getByRole('button', { name: 'Send' }).click();
    await a.getByRole('list', { name: 'Messages, newest first' }).getByText('Welcome! Shall we start with module 1?').waitFor();

    await k.go(`/courses/${SLUG}/study-groups`);
    await b.getByRole('link', { name: 'Weekend learners' }).click();
    await b.getByText('Join to read and write messages.').waitFor();
    await accessible(k.page);
    await k.step('Before joining, another learner sees what the group is, not its messages');
    await b.getByRole('button', { name: 'Join this group' }).click();
    await b.getByRole('list', { name: 'Messages, newest first' }).getByText('Welcome!').waitFor();
    await b.getByLabel('Your message').fill('Yes, see you on Saturday.');
    await b.getByRole('button', { name: 'Send' }).click();
    await b.getByRole('list', { name: 'Messages, newest first' }).getByText('Yes, see you on Saturday.').waitFor();
    await b.getByRole('progressbar', { name: 'Ann A.’s progress' }).waitFor();
    await accessible(k.page);
    await k.step('Once in, they read, write and see how far everyone is', { fullPage: true });
    await k.page.setViewportSize({ width: 320, height: 720 });
    await accessible(k.page);
    assert.ok((await k.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, 'no sideways scroll at 320 px');
    await k.step('The same on a small phone');
    await k.page.setViewportSize({ width: 1280, height: 800 });
    await b.getByRole('button', { name: 'Report this message' }).click();
    await b.getByRole('form', { name: 'Report this message' }).getByLabel('Off-topic or not about the course').check();
    await b.getByRole('button', { name: 'Send report' }).click();
    await b.getByText('Reported. Thanks: a moderator will look at it.').waitFor();

    // The first learner's page finds the answer by itself.
    await a.getByRole('list', { name: 'Messages, newest first' }).getByText('Yes, see you on Saturday.').waitFor({ timeout: 25_000 });
    await k.go('/my-learning');
    await b.getByRole('region', { name: 'Study groups' }).getByRole('link', { name: 'Weekend learners' }).waitFor();
    await accessible(k.page);
    await j.page.reload();
    await a.getByRole('button', { name: 'Remove Bob B.' }).click();
    await a.getByRole('button', { name: 'Yes, remove Bob B.' }).click();
    await a.getByRole('status').filter({ hasText: 'Bob B. is no longer in the group.' }).waitFor();
    await accessible(j.page);
    await j.step('The organiser removes someone', { fullPage: true });
    await a.getByRole('button', { name: 'Leave group' }).click();
    await a.getByRole('button', { name: 'Yes, leave' }).click();
    await a.getByText('There are no study groups yet. Start the first one.').waitFor();
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await k.close();
    await j.close();
  }
});
