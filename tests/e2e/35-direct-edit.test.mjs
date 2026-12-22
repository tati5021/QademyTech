/**
 * Editing a course directly, without its instructor (FR-ADM-003): a reviewer opens any course in the course builder,
 * publishes the change with a note, and the course stays with its instructor (API-ADM-06 to API-ADM-09, UI-73, UI-74).
 *
 * Uses the seeded test instructor, moderator and super admin. Courses are named tb-edt-… and are removed afterwards.
 */
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR, TEST_SUPER_ADMIN } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { ALL_OK, api, assertStackUp, cleanUp, createAccount, login, prisma, WEB } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const NO_DIR = 'COURSES_DIR is not set, so a course cannot be published';
const NOTE = 'Corrected the greeting on the first page.';
const REASON = 'Please check the first page for mistakes.';
const rid = () => Math.random().toString(36).slice(2, 14).padEnd(12, 'f');

const s = {};
const users = {};
const videos = [];
let sub;
const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[0]} ${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};

const details = (d, over = {}) => ({
  slug: d.slug, title: d.title, subtitle: 'A course that a reviewer edits.', description: 'A course made by the tests, which a reviewer changes without its instructor.',
  level: 'BEGINNER', outcomes: ['Read the greeting'], requirements: [], priceMinor: 0, codeLanguage: 'NONE', previewPages: 1, categoryId: sub.id, ...over,
});
const content = (text, page = {}) => ({ modules: [{ id: rid(), title: 'Basics', lessons: [{ id: rid(), title: 'Start', pages: [{ id: rid(), title: 'Greeting', kind: 'text', markdown: text, ...page }] }] }] });
const withText = (c, text) => {
  const next = structuredClone(c);
  next.modules[0].lessons[0].pages[0].markdown = text;
  return next;
};
const textOf = (c) => c.modules[0].lessons[0].pages[0].markdown;
const save = (who, d, text, over) => ok(who, 'PUT', `/studio/drafts/${d.id}`, { details: details(d, over), content: withText(d.content, text) });
const edit = (who, slug, body = {}) => ok(who, 'POST', `/admin/courses/${slug}/edit`, body);
const row = async (slug, who = 'mod') => (await ok(who, 'GET', '/admin/courses')).find((c) => c.slug === slug);
const course = (slug) => prisma.course.findUniqueOrThrow({ where: { slug } });
/** What learners read: the text of the published course's first page. */
const published = async (slug) => textOf((await prisma.courseDraft.findFirstOrThrow({ where: { course: { slug }, status: 'APPROVED' }, orderBy: { reviewedAt: 'desc' } })).content);

/** A published course of the test instructor, whose only page says "Helo." */
async function publish(slug, title) {
  const made = await ok('teacher', 'POST', '/studio/drafts', { title });
  await ok('teacher', 'PUT', `/studio/drafts/${made.id}`, { details: details({ slug, title }), content: content('Helo.') });
  await ok('teacher', 'POST', `/studio/drafts/${made.id}/submit`);
  await ok('mod', 'POST', `/admin/review/drafts/${made.id}/approve`, { checklist: ALL_OK, categoryId: sub.id });
}

async function removeTestData() {
  const where = { slug: { startsWith: 'tb-edt' } };
  const drafts = (await prisma.courseDraft.findMany({ where, select: { id: true } })).map((d) => d.id);
  const courses = (await prisma.course.findMany({ where, select: { id: true } })).map((c) => c.id);
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...courses, ...drafts] } } });
  await prisma.videoAsset.deleteMany({ where: { OR: [{ id: { in: videos } }, { draftId: { in: drafts } }] } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: drafts } } });
  await prisma.enrollment.deleteMany({ where: { courseId: { in: courses } } });
  await prisma.course.deleteMany({ where: { id: { in: courses } } });
  if (courses.length) await prisma.notification.deleteMany({ where: { type: { startsWith: 'course.' }, user: { email: { in: [TEST_INSTRUCTOR.email, TEST_MODERATOR.email, TEST_SUPER_ADMIN.email] } } } });
  await prisma.category.deleteMany({ where: { ...where, parentId: { not: null } } });
  await prisma.category.deleteMany({ where });
  if (COURSES_DIR) rmSync(join(COURSES_DIR, 'tb-edt-topic'), { recursive: true, force: true });
  if (PREVIEWS_DIR) for (const id of drafts) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
}

before(async () => {
  await assertStackUp();
  await removeTestData();
  for (const [who, account] of [['teacher', TEST_INSTRUCTOR], ['mod', TEST_MODERATOR], ['admin', TEST_SUPER_ADMIN]]) {
    const res = await login(account.email, account.password);
    assert.equal(res.status, 200, `log in as ${account.email}`);
    s[who] = res.session.value;
    users[who] = res.body.user;
  }
  s.learner = (await createAccount('edt-learner')).session;
  const top = await prisma.category.create({ data: { name: 'Tb Edt Topic', slug: 'tb-edt-topic' } });
  sub = await prisma.category.create({ data: { name: 'Tb Edt Courses', slug: 'tb-edt-courses', parentId: top.id } });
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeTestData();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-ADM-06', async (t) => {
  if (!COURSES_DIR) return t.skip(NO_DIR);
  const slug = 'tb-edt-direct';
  await publish(slug, 'TB Direct Edit');
  await ok('learner', 'POST', '/learning/enrollments', { slug });

  const d = await edit('mod', slug);
  assert.deepEqual([d.staffEdit, d.editable, d.isUpdate, d.instructorName, d.courseChangedAt, textOf(d.content)], [true, true, true, TEST_INSTRUCTOR.name, null, 'Helo.']);
  assert.equal((await edit('mod', slug)).id, d.id, 'Edit opens the same edit again');
  await save('mod', d, 'Hello.', { title: 'TB Direct Edit, corrected' });
  assert.equal(await published(slug), 'Helo.', 'learners keep the published version while it is edited');
  assert.deepEqual((await row(slug)).staffEdit, { id: d.id, author: TEST_MODERATOR.name, mine: true });
  assert.equal((await row(slug)).openDraft, null);
  assert.ok(!(await ok('teacher', 'GET', '/studio/drafts')).some((x) => x.id === d.id));
  assert.equal((await call('mod', 'GET', `/studio/drafts/${d.id}/preview/index.html`)).status, 200);

  // It is published with a note, not submitted.
  assert.equal((await call('mod', 'POST', `/studio/drafts/${d.id}/submit`)).body.code, 'STAFF_EDIT');
  assert.equal((await call('mod', 'POST', `/admin/drafts/${d.id}/publish`, { note: 'Short' })).status, 400);
  await save('mod', { ...d, title: 'TB Direct Edit, corrected' }, 'Hello.', { categoryId: null });
  const refused = await call('mod', 'POST', `/admin/drafts/${d.id}/publish`, { note: NOTE });
  assert.deepEqual([refused.status, refused.body.code, refused.body.problems], [400, 'NOT_READY', ['Choose one of the existing categories for the course.']]);
  await save('mod', { ...d, title: 'TB Direct Edit, corrected' }, 'Hello.');
  const done = await ok('mod', 'POST', `/admin/drafts/${d.id}/publish`, { note: NOTE });
  assert.equal(done.status, 'APPROVED');

  const c = await course(slug);
  assert.deepEqual([c.title, c.instructorId, c.status], ['TB Direct Edit, corrected', users.teacher.id, 'PUBLISHED']);
  assert.equal(await published(slug), 'Hello.');
  assert.equal((await ok('learner', 'GET', `/learning/courses/${slug}/state`)).enrolled, true);
  assert.equal((await row(slug)).staffEdit, null);
  assert.equal((await call('mod', 'POST', `/admin/drafts/${d.id}/publish`, { note: NOTE })).status, 409, 'only once');

  const log = await prisma.auditLog.findFirstOrThrow({ where: { targetId: c.id, action: 'course.edit' } });
  assert.deepEqual([log.actorId, log.after.note, log.after.draftId], [users.mod.id, NOTE, d.id]);
  const told = await prisma.notification.findFirstOrThrow({ where: { userId: users.teacher.id, type: 'course.edited' }, orderBy: { createdAt: 'desc' } });
  assert.match(told.title, /TB Direct Edit, corrected.* was changed by a reviewer$/);
  assert.ok(told.body.startsWith(NOTE) && told.body.includes('you start from it'));

  // The course is still the instructor's, whose next change starts from the reviewer's version.
  const next = await ok('teacher', 'POST', `/studio/courses/${slug}/edit`);
  assert.deepEqual([textOf(next.content), next.staffEdit, next.courseChangedAt], ['Hello.', false, null]);
});

tc('API-ADM-07', async (t) => {
  if (!COURSES_DIR) return t.skip(NO_DIR);
  const slug = 'tb-edt-access';
  await publish(slug, 'TB Edit Access');
  for (const [who, status] of [[null, 401], ['learner', 403], ['teacher', 403]]) {
    assert.equal((await call(who, 'POST', `/admin/courses/${slug}/edit`, {})).status, status, `${who ?? 'guest'} cannot edit`);
  }
  assert.equal((await call('mod', 'POST', '/admin/courses/tb-edt-none/edit', {})).status, 404);

  // One edit at a time: the other reviewer is told, and can take it over with what was done so far.
  const d = await edit('mod', slug);
  await save('mod', d, 'Hello from the moderator.');
  for (const [who, status] of [[null, 401], ['learner', 403], ['teacher', 403]]) {
    assert.equal((await call(who, 'POST', `/admin/drafts/${d.id}/publish`, { note: NOTE })).status, status, `${who ?? 'guest'} cannot publish`);
  }
  assert.equal((await call('teacher', 'GET', `/studio/drafts/${d.id}`)).status, 404, 'the instructor does not see an unpublished edit');
  const busy = await call('admin', 'POST', `/admin/courses/${slug}/edit`, {});
  assert.deepEqual([busy.status, busy.body.code], [409, 'EDIT_IN_PROGRESS']);
  assert.ok(busy.body.message.includes(TEST_MODERATOR.name));
  assert.deepEqual((await row(slug, 'admin')).staffEdit, { id: d.id, author: TEST_MODERATOR.name, mine: false });
  const taken = await edit('admin', slug, { takeOver: true });
  assert.deepEqual([taken.id, textOf(taken.content)], [d.id, 'Hello from the moderator.']);
  assert.ok((await call('mod', 'PUT', `/studio/drafts/${d.id}`, { details: details(d), content: d.content })).status >= 403);
  assert.ok((await call('mod', 'POST', `/admin/drafts/${d.id}/publish`, { note: NOTE })).status >= 403);

  // A reviewer who teaches the course goes through review; one with an edit open can't be given the course.
  const was = await prisma.user.findUniqueOrThrow({ where: { id: users.admin.id }, select: { roles: true } });
  try {
    await prisma.user.update({ where: { id: users.admin.id }, data: { roles: [...new Set([...was.roles, 'INSTRUCTOR'])] } });
    const assign = () => call('mod', 'PUT', `/admin/courses/${slug}/instructor`, { instructorId: users.admin.id });
    assert.equal((await assign()).body.code, 'EDIT_IN_PROGRESS');
    await ok('admin', 'DELETE', `/studio/drafts/${d.id}`);
    assert.equal((await row(slug)).staffEdit, null, 'discarded');
    assert.equal(await published(slug), 'Helo.');
    assert.equal((await assign()).status, 200);
    const own = await call('admin', 'POST', `/admin/courses/${slug}/edit`, {});
    assert.deepEqual([own.status, own.body.code], [403, 'OWN_COURSE']);
    const change = await ok('admin', 'POST', `/studio/courses/${slug}/edit`);
    assert.equal((await call('admin', 'POST', `/admin/drafts/${change.id}/publish`, { note: NOTE })).body.code, 'OWN_COURSE');
    await ok('admin', 'DELETE', `/studio/drafts/${change.id}`);
    await ok('mod', 'PUT', `/admin/courses/${slug}/instructor`, { instructorId: users.teacher.id });
  } finally {
    await prisma.user.update({ where: { id: users.admin.id }, data: { roles: was.roles } });
  }

  // Someone who is no longer a reviewer can't go on with their edit.
  const last = await edit('mod', slug);
  const mod = await prisma.user.findUniqueOrThrow({ where: { id: users.mod.id }, select: { adminRole: true } });
  try {
    await prisma.user.update({ where: { id: users.mod.id }, data: { adminRole: 'FINANCE' } });
    assert.equal((await call('mod', 'GET', `/studio/drafts/${last.id}`)).status, 404);
    assert.equal((await call('mod', 'PUT', `/studio/drafts/${last.id}`, { details: details(last), content: last.content })).status, 403);
    assert.equal((await call('mod', 'POST', `/admin/drafts/${last.id}/publish`, { note: NOTE })).status, 403);
  } finally {
    await prisma.user.update({ where: { id: users.mod.id }, data: { adminRole: mod.adminRole } });
  }
});

tc('API-ADM-08', async (t) => {
  if (!COURSES_DIR) return t.skip(NO_DIR);
  const slug = 'tb-edt-both';
  await publish(slug, 'TB Edit Both');
  // The instructor has a change open: the reviewer's edit starts from the published version, next to it.
  const theirs = await ok('teacher', 'POST', `/studio/courses/${slug}/edit`);
  await save('teacher', theirs, 'Work in progress.');
  const d = await edit('mod', slug);
  assert.notEqual(d.id, theirs.id);
  assert.equal(textOf(d.content), 'Helo.');
  let r = await row(slug);
  assert.deepEqual([r.openDraft?.id, r.staffEdit?.id], [theirs.id, d.id]);
  await save('mod', d, 'Hello.');
  await ok('mod', 'POST', `/admin/drafts/${d.id}/publish`, { note: NOTE });
  const mine = await ok('teacher', 'GET', `/studio/drafts/${theirs.id}`);
  assert.equal(textOf(mine.content), 'Work in progress.', 'their change is kept');
  assert.ok(mine.courseChangedAt, 'and marked as older than the published version');
  const told = await prisma.notification.findFirstOrThrow({ where: { userId: users.teacher.id, type: 'course.edited' }, orderBy: { createdAt: 'desc' } });
  assert.match(told.body, /The change you have open in the course builder was started before it/);

  // Sent back while unpublished: publishing an edit puts the course back, and nothing waits for the instructor.
  await ok('teacher', 'DELETE', `/studio/drafts/${theirs.id}`);
  await ok('mod', 'POST', `/admin/courses/${slug}/unpublish`, { reason: REASON });
  r = await row(slug);
  assert.deepEqual([r.status, r.openDraft?.status], ['UNPUBLISHED', 'REJECTED']);
  const again = await edit('mod', slug);
  await save('mod', again, 'Hello again.');
  await ok('mod', 'POST', `/admin/drafts/${again.id}/publish`, { note: NOTE });
  r = await row(slug);
  assert.deepEqual([r.status, r.openDraft, r.staffEdit], ['PUBLISHED', null, null]);
  assert.equal(await published(slug), 'Hello again.');
  assert.equal((await course(slug)).instructorId, users.teacher.id);
  // Unpublishing while a reviewer's edit is open still sends the course back to its instructor.
  const open = await edit('mod', slug);
  await ok('mod', 'POST', `/admin/courses/${slug}/unpublish`, { reason: REASON });
  r = await row(slug);
  assert.deepEqual([r.openDraft?.status, r.staffEdit?.id], ['REJECTED', open.id]);
});

tc('API-ADM-09', async (t) => {
  if (!COURSES_DIR) return t.skip(NO_DIR);
  const slug = 'tb-edt-video';
  const video = async (ownerId, draftId) => {
    const id = [...Array(24)].map(() => Math.floor(Math.random() * 16).toString(16)).join('');
    videos.push(id);
    await prisma.videoAsset.create({ data: { id, ownerId, draftId, originalName: 'lesson.mp4', sizeBytes: 10, receivedBytes: 10, status: 'READY', progress: 100, durationSeconds: 60, renditions: [360], readyAt: new Date() } });
    const { url } = await ok(ownerId === users.mod.id ? 'mod' : 'teacher', 'GET', `/studio/videos/${id}`);
    return { id, url };
  };
  const first = await ok('teacher', 'POST', '/studio/drafts', { title: 'TB Edit Video' });
  const a = await video(users.teacher.id, first.id);
  await ok('teacher', 'PUT', `/studio/drafts/${first.id}`, { details: details({ slug, title: 'TB Edit Video' }), content: content('Helo.', { videoUrl: a.url }) });
  await ok('teacher', 'POST', `/studio/drafts/${first.id}/submit`);
  await ok('mod', 'POST', `/admin/review/drafts/${first.id}/approve`, { checklist: ALL_OK, categoryId: sub.id });

  // The instructor's video stays in the reviewer's edit, which can also have a video of its own.
  assert.equal((await call('mod', 'GET', `/studio/videos/${a.id}`)).status, 404, 'not before editing the course');
  const d = await edit('mod', slug);
  assert.equal((await ok('mod', 'GET', `/studio/videos/${a.id}`)).status, 'READY');
  assert.equal((await call('learner', 'GET', `/studio/videos/${a.id}`)).status, 403);
  const started = await ok('mod', 'POST', `/studio/drafts/${d.id}/videos`, { name: 'intro.mp4', size: 10 });
  await call('mod', 'DELETE', `/studio/videos/${started.id}`);
  const b = await video(users.mod.id, d.id);
  const c = structuredClone(d.content);
  c.modules[0].lessons[0].pages.push({ id: rid(), title: 'More', kind: 'text', markdown: 'More.', videoUrl: b.url });
  await ok('mod', 'PUT', `/studio/drafts/${d.id}`, { details: details(d), content: c });
  await ok('mod', 'POST', `/admin/drafts/${d.id}/publish`, { note: NOTE });

  // And the instructor can submit a change that keeps the reviewer's video.
  const next = await ok('teacher', 'POST', `/studio/courses/${slug}/edit`);
  assert.equal((await ok('teacher', 'GET', `/studio/videos/${b.id}`)).status, 'READY');
  await ok('teacher', 'POST', `/studio/drafts/${next.id}/submit`);

  // A video of another course is still refused.
  const other = await ok('teacher', 'POST', '/studio/drafts', { title: 'TB Edt Other' });
  await ok('teacher', 'PUT', `/studio/drafts/${other.id}`, { details: details({ slug: 'tb-edt-other', title: 'TB Edt Other' }), content: content('Hello.', { videoUrl: b.url }) });
  const refused = await call('teacher', 'POST', `/studio/drafts/${other.id}/submit`);
  assert.equal(refused.status, 400);
  assert.match(refused.body.problems.join('\n'), /the uploaded video was not found/);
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

tc('UI-73', async (t) => {
  if (!COURSES_DIR) return t.skip(NO_DIR);
  const slug = 'tb-edt-ui';
  await publish(slug, 'TB Edit Screens');
  await run('UI-73', { session: s.mod }, async (j) => {
    const { page: p } = j;
    const line = p.getByRole('row').filter({ hasText: 'TB Edit Screens' });
    await j.go('/admin/courses');
    await p.getByPlaceholder('Find a course, instructor or category').fill('TB Edit Screens');
    await line.getByRole('button', { name: 'Edit', exact: true }).waitFor();
    await j.step('Courses and instructors: each course has Edit');
    await line.getByRole('button', { name: 'Edit', exact: true }).click();
    await p.waitForURL('**/instructor/courses/*');
    await p.getByText(`You are editing ${TEST_INSTRUCTOR.name}’s course directly.`).waitFor();
    assert.equal(await p.getByRole('button', { name: 'Submit for review' }).count(), 0);
    await j.step('The course opens in the course builder, with Publish instead of Submit for review');

    await p.getByRole('button', { name: /Course details/ }).first().click();
    await p.locator('#d-title').fill('TB Edit Screens, corrected');
    assert.equal(await p.locator('#d-cat option', { hasText: 'Add a new category' }).count(), 0);
    await p.getByText('All changes saved').waitFor();
    await p.getByTitle('Open the course in the player, as learners will see it').click();
    await p.waitForURL('**/preview**');
    await settle(p);
    await j.step('Preview the edit in the course player');
    await p.getByRole('link', { name: /Back to course builder/ }).click();
    await p.waitForURL((u) => !u.pathname.endsWith('/preview'));

    await p.getByRole('button', { name: 'Publish', exact: true }).click();
    const form = p.getByRole('form', { name: 'Publish your changes' });
    await form.getByRole('button', { name: 'Publish now' }).click();
    await p.getByText(`Tell ${TEST_INSTRUCTOR.name} what you changed (at least 10 characters).`).waitFor();
    await form.locator('#publish-note').fill(NOTE);
    await j.step('Publish asks what was changed, for the instructor');
    await form.getByRole('button', { name: 'Publish now' }).click();
    await p.getByText('This version is published').waitFor({ timeout: 60_000 });
    await j.step('The edit is published');
    await p.getByRole('link', { name: '← Courses' }).click();
    await p.waitForURL('**/admin/courses');
    await p.getByPlaceholder('Find a course, instructor or category').fill('TB Edit Screens');
    await line.getByRole('link', { name: 'TB Edit Screens, corrected', exact: true }).waitFor();
    assert.equal(await line.getByRole('combobox').inputValue(), users.teacher.id);
    await j.step('The course has its new title and the same instructor');
  });
  assert.equal((await course(slug)).title, 'TB Edit Screens, corrected');
});

tc('UI-74', async (t) => {
  if (!COURSES_DIR) return t.skip(NO_DIR);
  const slug = 'tb-edt-older';
  await publish(slug, 'TB Edit Older');
  const theirs = await ok('teacher', 'POST', `/studio/courses/${slug}/edit`);
  const d = await edit('mod', slug);
  await save('mod', d, 'Hello.');
  await run('UI-74', { session: s.admin }, async (j) => {
    const { page: p } = j;
    const line = p.getByRole('row').filter({ hasText: 'TB Edit Older' });
    await j.go('/admin/courses');
    await p.getByPlaceholder('Find a course, instructor or category').fill('TB Edit Older');
    await line.getByText(`Being edited by ${TEST_MODERATOR.name}`).waitFor();
    await line.getByText(`Change in progress by ${TEST_INSTRUCTOR.name}`).waitFor();
    await j.step('Another admin sees who is editing the course, and that its instructor has a change open');
    await line.getByRole('button', { name: 'Edit', exact: true }).click();
    await p.waitForURL('**/instructor/courses/*');
    await p.getByText('Hello.').first().waitFor();
    await j.step('They take the edit over, with the changes made so far');
    await ok('admin', 'POST', `/admin/drafts/${d.id}/publish`, { note: NOTE });

    await p.context().addCookies([{ name: 'qademy_session', value: s.teacher, url: WEB }]);
    await j.go(`/instructor/courses/${theirs.id}`);
    await p.getByText('after you started this change.').waitFor();
    await j.step('The instructor is warned that the published course changed after they started their change');
    await ok('teacher', 'POST', `/studio/drafts/${theirs.id}/submit`);
    await p.context().addCookies([{ name: 'qademy_session', value: s.mod, url: WEB }]);
    await j.go(`/admin/review/${theirs.id}`);
    await p.getByText(`after ${TEST_INSTRUCTOR.name} started this change.`).waitFor();
    await j.step('The reviewer gets the same warning before approving it');
  });
});
