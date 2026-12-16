/**
 * Unpublishing, publishing again and deleting courses (suite API-ADM, and WEB-25): a reviewer takes a course out of
 * the catalog, learners already enrolled keep it, it comes back as it was, and only a course nobody ever enrolled in
 * or bought can be deleted (its folder goes to the archive).
 *
 * Uses the seeded test instructor and moderator, and two throwaway learners. Everything it creates is named tb-cs…
 * (drafts, courses, categories, folders under COURSES_DIR and the archive) and is deleted afterwards.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { ALL_OK, api, assertStackUp, cleanUp, createAccount, inbox, login, MAILPIT, page, prisma, reseed, waitForMail } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const ARCHIVE_DIR = process.env.COURSE_ARCHIVE_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'archive'));
const KEPT = 'tb-cs-kept'; // a course a learner enrolled in: unpublished, never deletable
const GONE = 'tb-cs-gone'; // a course nobody joined: deleted

const s = {}; // sessions: teacher, mod, learner (enrolled), other (not enrolled)
const ids = {};
let draftIds = [];
const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const pageId = (slug) => `${slug.replace(/-/g, '')}p1`.slice(0, 12).padEnd(12, 'q');

/** Build, submit and approve a free one-page course as the test instructor; returns the approved draft. */
async function publish(slug, title) {
  const draft = await call('teacher', 'POST', '/studio/drafts', { title });
  assert.equal(draft.status, 201, JSON.stringify(draft.body));
  draftIds.push(draft.body.id);
  const details = {
    slug,
    title,
    subtitle: 'A course made by the tests.',
    description: 'A course made by the tests, to unpublish, publish again and delete.',
    level: 'BEGINNER',
    outcomes: ['Check course status changes'],
    requirements: [],
    priceMinor: 0,
    codeLanguage: 'PYTHON',
    previewPages: 0,
    categoryId: null,
  };
  const content = { modules: [{ id: 'tbcsmodule01', title: 'Module 1', lessons: [{ id: 'tbcslesson01', title: 'Lesson 1', pages: [{ id: pageId(slug), title: 'Welcome', kind: 'text', markdown: 'Hello.' }] }] }] };
  const saved = await call('teacher', 'PUT', `/studio/drafts/${draft.body.id}`, { details, content });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.equal((await call('teacher', 'POST', `/studio/drafts/${draft.body.id}/submit`)).status, 200);
  const approved = await call('mod', 'POST', `/admin/review/drafts/${draft.body.id}/approve`, { checklist: ALL_OK, categoryId: ids.sub });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  return approved.body;
}

const row = (list, slug) => list.find((c) => c.slug === slug);
const audit = (slug, action) => prisma.auditLog.findFirst({ where: { action, OR: [{ targetId: ids[slug] }, { before: { path: ['slug'], equals: slug } }] } });

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-cs' } }, select: { id: true } });
  draftIds = [...new Set([...draftIds, ...drafts.map((d) => d.id)])];
  await prisma.courseDraft.deleteMany({ where: { id: { in: draftIds } } });
  const courses = await prisma.course.findMany({ where: { slug: { startsWith: 'tb-cs' } }, select: { id: true } });
  const targets = [...courses.map((c) => c.id), ...draftIds, ...Object.values(ids)];
  await prisma.auditLog.deleteMany({ where: { OR: [{ targetId: { in: targets } }, { action: 'course.delete', before: { path: ['slug'], string_starts_with: 'tb-cs' } }] } });
  await prisma.course.deleteMany({ where: { id: { in: courses.map((c) => c.id) } } });
  await prisma.notification.deleteMany({ where: { type: { startsWith: 'course.' }, user: { email: { in: [TEST_INSTRUCTOR.email, TEST_MODERATOR.email] } } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-cs' }, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-cs' } } });
  if (COURSES_DIR) rmSync(join(COURSES_DIR, 'tb-cs-topic'), { recursive: true, force: true });
  if (ARCHIVE_DIR) rmSync(join(ARCHIVE_DIR, 'deleted', 'tb-cs-topic'), { recursive: true, force: true });
  if (PREVIEWS_DIR && existsSync(PREVIEWS_DIR)) for (const id of draftIds) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
}

before(async () => {
  await assertStackUp();
  await reseed();
  await removeTestData();
  for (const [who, email, password] of [
    ['teacher', TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password],
    ['mod', TEST_MODERATOR.email, TEST_MODERATOR.password],
  ]) {
    const res = await login(email, password);
    assert.equal(res.status, 200, `log in as ${email}`);
    s[who] = res.session.value;
    s[`${who}User`] = res.body.user;
  }
  s.learner = (await createAccount('cs-learner')).session;
  s.other = (await createAccount('cs-other')).session;
  const top = await prisma.category.create({ data: { name: 'Tb Cs Topic', slug: 'tb-cs-topic' } });
  const sub = await prisma.category.create({ data: { name: 'Tb Cs Courses', slug: 'tb-cs-courses', parentId: top.id } });
  ids.sub = sub.id;
});
after(async () => {
  await cleanUp(); // the tb- learners, with their enrolments and progress
  await removeTestData();
  await prisma.$disconnect();
});

// ------------------------------------------------------------------------------------------------ API

const REASON = 'The quiz answers in lesson 1 are out of date. Please check them and submit the course again.';
/** The course's open change (not yet approved), if any. */
const openDraft = (slug) => prisma.courseDraft.findFirst({ where: { course: { slug }, status: { not: 'APPROVED' } } });

tc('API-ADM-01', async () => {
  await publish(KEPT, 'TB CS Kept');
  ids[KEPT] = (await prisma.course.findUnique({ where: { slug: KEPT }, select: { id: true } })).id;
  assert.equal((await call('learner', 'POST', '/learning/enrollments', { slug: KEPT })).status, 200, 'the learner enrols while it is published');

  const res = await call('mod', 'POST', `/admin/courses/${KEPT}/unpublish`, { reason: REASON });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(row(res.body, KEPT).status, 'UNPUBLISHED');
  assert.deepEqual([row(res.body, KEPT).learners, row(res.body, KEPT).purchases], [1, 0]);
  assert.equal(row(res.body, KEPT).openDraft?.status, 'REJECTED', 'listed as sent back');

  // Out of the catalog for everyone.
  assert.equal((await call(null, 'GET', `/catalog/courses/${KEPT}`)).status, 404);
  const listed = await call(null, 'GET', '/catalog/courses?q=TB%20CS%20Kept');
  assert.ok(!listed.body.courses.some((c) => c.slug === KEPT), 'not in the catalog list or search');
  for (const who of [null, 'other']) assert.equal((await call(who, 'GET', `/learning/courses/${KEPT}/state`)).status, 404, `${who ?? 'guest'}: not found`);
  assert.equal((await call('other', 'POST', '/learning/enrollments', { slug: KEPT })).status, 404, 'nobody new can enrol');
  assert.equal((await call('other', 'GET', `/learning/player/${KEPT}/index.html`)).status, 404);

  // The enrolled learner keeps it: state, player, progress and My learning.
  const state = await call('learner', 'GET', `/learning/courses/${KEPT}/state`);
  assert.equal(state.status, 200);
  assert.deepEqual([state.body.enrolled, state.body.published, state.body.title], [true, false, 'TB CS Kept']);
  assert.equal((await call('learner', 'GET', `/learning/player/${KEPT}/index.html`)).status, 200);
  const progress = await call('learner', 'POST', `/learning/player/${KEPT}/progress`, { pageId: pageId(KEPT) });
  assert.equal(progress.status, 200, JSON.stringify(progress.body));
  assert.equal(progress.body.progressPct, 100);
  const mine = await call('learner', 'GET', '/learning/my-courses');
  assert.equal(row(mine.body, KEPT)?.published, false, 'still in My learning, marked as out of the catalog');
  assert.equal((await call('learner', 'POST', '/learning/enrollments', { slug: KEPT })).status, 200, 'enrolling again changes nothing');

  // Sent back to the instructor to check, with the reason.
  const draft = await openDraft(KEPT);
  assert.deepEqual([draft?.status, draft?.reviewNote, draft?.reviewerId], ['REJECTED', REASON, s.modUser.id]);
  draftIds.push(draft.id);
  const theirs = await call('teacher', 'GET', '/studio/drafts');
  const listedDraft = theirs.body.find((d) => d.id === draft.id);
  assert.deepEqual([listedDraft?.status, listedDraft?.courseUnpublished, listedDraft?.reviewNote], ['REJECTED', true, REASON], 'in Moderator waiting for my response');
  const taught = await call('teacher', 'GET', '/studio/courses');
  assert.equal(row(taught.body, KEPT)?.status, 'UNPUBLISHED', 'still among the courses they teach');
  const note = await prisma.notification.findFirst({ where: { type: 'course.unpublished', user: { email: TEST_INSTRUCTOR.email } } });
  assert.match(note?.title ?? '', /TB CS Kept.*sent back to you/);
  assert.match(note?.body ?? '', /quiz answers in lesson 1/, 'with the reason');
  assert.equal(note?.link, `/instructor/courses/${draft.id}`, 'opening the sent-back course');
  const logged = await audit(KEPT, 'course.unpublish');
  assert.equal(logged?.after?.reason, REASON, 'logged with the reason');
});

tc('API-ADM-02', async () => {
  // Published again without waiting for the instructor: the untouched sent-back change goes away.
  const res = await call('mod', 'POST', `/admin/courses/${KEPT}/publish`);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(row(res.body, KEPT).status, 'PUBLISHED');
  assert.equal(row(res.body, KEPT).openDraft, null, 'no longer waiting for the instructor');
  assert.equal(await openDraft(KEPT), null);
  assert.equal((await call(null, 'GET', `/catalog/courses/${KEPT}`)).status, 200, 'back in the catalog');
  const state = await call('other', 'GET', `/learning/courses/${KEPT}/state`);
  assert.deepEqual([state.status, state.body.published, state.body.enrolled], [200, true, false]);
  const mine = await call('learner', 'GET', '/learning/my-courses');
  assert.equal(row(mine.body, KEPT)?.progressPct, 100, 'the learner’s progress was kept');
  assert.ok(await audit(KEPT, 'course.republish'), 'logged');

  // Unpublished again, and the instructor starts a change: publishing again keeps their change, without the note.
  assert.equal((await call('mod', 'POST', `/admin/courses/${KEPT}/unpublish`, { reason: REASON })).status, 200);
  const sent = await openDraft(KEPT);
  draftIds.push(sent.id);
  const opened = await call('teacher', 'POST', `/studio/courses/${KEPT}/edit`);
  assert.equal(opened.body.id, sent.id, 'Edit course opens the sent-back change');
  await new Promise((r) => setTimeout(r, 2100)); // a save comes later than the send-back
  assert.equal((await call('teacher', 'PUT', `/studio/drafts/${sent.id}`, { details: detailsOf(opened.body, { subtitle: 'Started a change.' }), content: opened.body.content })).status, 200);
  assert.equal((await call('mod', 'POST', `/admin/courses/${KEPT}/publish`)).status, 200);
  const kept = await openDraft(KEPT);
  assert.deepEqual([kept?.id, kept?.status, kept?.reviewNote, kept?.subtitle], [sent.id, 'DRAFT', null, 'Started a change.'], 'their change stays, as a change in progress');
  await prisma.courseDraft.delete({ where: { id: sent.id } });
});

/** The details of a draft (as the builder sends them back), with some changed. */
const detailsOf = (d, over = {}) => ({
  ...Object.fromEntries(['slug', 'title', 'subtitle', 'description', 'level', 'outcomes', 'requirements', 'priceMinor', 'codeLanguage', 'previewPages', 'categoryId'].map((k) => [k, d[k]])),
  ...over,
});

tc('API-ADM-03', async () => {
  // A published course: unpublish it first. One with a learner: never.
  const published = await call('mod', 'DELETE', `/admin/courses/${KEPT}`);
  assert.deepEqual([published.status, published.body.code], [409, 'PUBLISHED']);
  assert.equal((await call('mod', 'POST', `/admin/courses/${KEPT}/unpublish`, { reason: REASON })).status, 200);
  draftIds.push((await openDraft(KEPT)).id);
  const joined = await call('mod', 'DELETE', `/admin/courses/${KEPT}`);
  assert.deepEqual([joined.status, joined.body.code], [409, 'HAS_LEARNERS']);
  assert.ok(await prisma.course.findUnique({ where: { slug: KEPT } }), 'still there');

  // A course nobody joined: deleted, with its drafts (the sent-back one too); its folder goes to the archive.
  const approved = await publish(GONE, 'TB CS Gone');
  ids[GONE] = (await prisma.course.findUnique({ where: { slug: GONE }, select: { id: true } })).id;
  assert.equal((await call('mod', 'POST', `/admin/courses/${GONE}/unpublish`, { reason: 'Made by mistake; it will be deleted.' })).status, 200);
  const res = await call('mod', 'DELETE', `/admin/courses/${GONE}`);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(row(res.body, GONE), undefined, 'no longer listed');
  assert.equal(await prisma.course.findUnique({ where: { slug: GONE } }), null);
  assert.equal(await prisma.courseDraft.count({ where: { slug: GONE } }), 0, 'its drafts are gone');
  assert.equal(await prisma.lecture.count({ where: { sourceKey: { startsWith: `${GONE}/` } } }), 0, 'and its curriculum');
  assert.equal((await call(null, 'GET', `/catalog/courses/${GONE}`)).status, 404);
  const logged = await audit(GONE, 'course.delete');
  assert.equal(logged?.before?.title, 'TB CS Gone', 'logged with what was deleted');
  if (COURSES_DIR) {
    assert.equal(existsSync(join(COURSES_DIR, approved.contentPath)), false, 'the folder left the courses folder');
    const kept = join(ARCHIVE_DIR, 'deleted', 'tb-cs-topic', 'tb-cs-courses');
    assert.ok(existsSync(kept) && readdirSync(kept).some((n) => n.startsWith(`${GONE}@`)), 'and is in the archive');
  }
});

tc('API-ADM-04', async () => {
  for (const [who, status] of [
    [null, 401],
    ['learner', 403],
    ['teacher', 403],
  ]) {
    assert.equal((await call(who, 'POST', `/admin/courses/${KEPT}/publish`)).status, status, `${who ?? 'guest'} cannot publish`);
    assert.equal((await call(who, 'POST', `/admin/courses/${KEPT}/unpublish`, { reason: REASON })).status, status, `${who ?? 'guest'} cannot unpublish`);
    assert.equal((await call(who, 'DELETE', `/admin/courses/${KEPT}`)).status, status, `${who ?? 'guest'} cannot delete`);
  }
  assert.equal((await prisma.course.findUnique({ where: { slug: KEPT } })).status, 'UNPUBLISHED', 'unchanged');
  assert.equal((await call('mod', 'POST', '/admin/courses/tb-cs-none/unpublish', { reason: REASON })).status, 404);
  assert.equal((await call('mod', 'DELETE', '/admin/courses/tb-cs-none')).status, 404);
  const twice = await call('mod', 'POST', `/admin/courses/${KEPT}/unpublish`, { reason: REASON });
  assert.deepEqual([twice.status, twice.body.code], [409, 'NOT_PUBLISHED']);
  // A reason is needed: the instructor has to know what to check.
  assert.equal((await call('mod', 'POST', `/admin/courses/${KEPT}/publish`)).status, 200);
  assert.equal((await call('mod', 'POST', `/admin/courses/${KEPT}/unpublish`)).status, 400, 'no reason');
  assert.equal((await call('mod', 'POST', `/admin/courses/${KEPT}/unpublish`, { reason: 'Too short' })).status, 400, 'a reason too short');
  assert.equal((await prisma.course.findUnique({ where: { slug: KEPT } })).status, 'PUBLISHED', 'still published');
  assert.equal((await call('mod', 'POST', `/admin/courses/${KEPT}/unpublish`, { reason: REASON })).status, 200);
});

tc('API-NPF-04', async () => {
  // The instructor is emailed, as well as notified on Qademy, when their course is published and when it is
  // unpublished; each email says why it came and can be stopped in one click (FR-NOT-002, FR-NOT-007).
  const MAIL = 'tb-cs-mail';
  const TITLE = 'TB CS Mail';
  const mails = async () => (await inbox(TEST_INSTRUCTOR.email)).filter((m) => m.Subject.includes(TITLE));
  const old = (await mails()).map((m) => m.ID);
  if (old.length) await fetch(`${MAILPIT}/api/v1/messages`, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ IDs: old }) });
  await prisma.user.update({ where: { email: TEST_INSTRUCTOR.email }, data: { notificationPrefs: {} } }); // the defaults

  await publish(MAIL, TITLE);
  const [published] = await waitForMail(TEST_INSTRUCTOR.email, { subject: `“${TITLE}” is published` });
  assert.match(published.text, /Learners can find it in the catalog now\./);
  assert.match(published.text, new RegExp(`Open it on Qademy: \\S+/courses/${MAIL}`), 'links to the course page');
  assert.match(published.text, /Stop getting "Your courses" emails: \S+\/unsubscribe\?token=/, 'with an unsubscribe link');
  const headers = await (await fetch(`${MAILPIT}/api/v1/message/${published.id}/headers`)).json();
  assert.match(String(headers['List-Unsubscribe']), /\/unsubscribe\/one-click\?token=/);
  assert.equal(String(headers['List-Unsubscribe-Post']), 'List-Unsubscribe=One-Click');
  assert.ok(await prisma.notification.findFirst({ where: { type: 'course.approved', title: `“${TITLE}” is published`, user: { email: TEST_INSTRUCTOR.email } } }), 'and notified on Qademy');

  assert.equal((await call('mod', 'POST', `/admin/courses/${MAIL}/unpublish`, { reason: REASON })).status, 200);
  const [unpublished] = await waitForMail(TEST_INSTRUCTOR.email, { subject: `“${TITLE}” was unpublished and sent back to you` });
  assert.ok(unpublished.text.includes(REASON), 'with the reason');
  assert.match(unpublished.text, /Check the course, make any changes, and submit it for review\./);
  const draft = await openDraft(MAIL);
  draftIds.push(draft.id);
  assert.match(unpublished.text, new RegExp(`Open it on Qademy: \\S+/instructor/courses/${draft.id}`), 'links to the course in the builder');
  assert.equal((await mails()).length, 2, 'one email each, nothing more');
});

// ------------------------------------------------------------------------------------------------ web pages

tc('WEB-25', async () => {
  // KEPT is unpublished and sent back to the instructor (API-ADM-04); the learner is enrolled in it.
  const learn = await page(`/learn/${KEPT}`, { session: s.learner });
  assert.equal(learn.status, 200);
  assert.match(learn.main, /TB CS Kept/);
  assert.equal((await page(`/learn/${KEPT}`, { session: s.other })).status, 404, 'not for others');
  assert.equal((await page(`/learn/${KEPT}`)).status, 404, 'nor for guests');
  assert.equal((await page(`/courses/${KEPT}`)).status, 404, 'no catalog page');
  const mine = await page('/my-learning', { session: s.learner });
  assert.match(mine.main, /TB CS Kept/);
  assert.match(mine.main, /No longer in the catalog/);
  const admin = await page('/admin/courses', { session: s.mod });
  assert.match(admin.main, /Unpublished/);
  assert.match(admin.main, /Publish again/);
  // The instructor finds it waiting for them, with the reason, and still among their courses.
  const teacher = await page('/instructor', { session: s.teacher });
  assert.match(teacher.main, /Unpublished: out of the catalog until this change is approved/);
  assert.match(teacher.main, /quiz answers in lesson 1 are out of date/);
  const draft = await openDraft(KEPT);
  const builder = await page(`/instructor/courses/${draft.id}`, { session: s.teacher });
  assert.match(builder.html, /A reviewer unpublished this course and sent it back to you/);
  assert.doesNotMatch(builder.html, /You are changing a published course/, 'not called published');
});

tc('API-ADM-05', async () => {
  // The instructor checks the sent-back course, changes it and submits it; approving it puts it back in the catalog.
  const draft = await openDraft(KEPT);
  const opened = await call('teacher', 'POST', `/studio/courses/${KEPT}/edit`);
  assert.equal(opened.body.id, draft.id, 'Edit course opens the sent-back change');
  assert.equal((await call('teacher', 'PUT', `/studio/drafts/${draft.id}`, { details: detailsOf(opened.body, { title: 'TB CS Kept Checked' }), content: opened.body.content })).status, 200);
  assert.equal((await call('teacher', 'POST', `/studio/drafts/${draft.id}/submit`)).status, 200);
  // The moderator finds it waiting for review, marked as the unpublished course coming back.
  const board = await call('mod', 'GET', '/admin/review/board');
  const waiting = board.body.awaiting.find((d) => d.id === draft.id);
  assert.deepEqual([waiting?.status, waiting?.courseUnpublished], ['IN_REVIEW', true], 'in Awaiting review');
  const listed = await call('mod', 'GET', '/admin/courses');
  assert.deepEqual(row(listed.body, KEPT)?.openDraft, { id: draft.id, author: TEST_INSTRUCTOR.name, status: 'IN_REVIEW' }, 'Admin › Courses links to the review');
  const reviewPage = await page('/admin/review', { session: s.mod });
  assert.match(reviewPage.main, /Unpublished · resubmitted/);
  const panel = await page(`/admin/review/${draft.id}`, { session: s.mod });
  assert.match(panel.html, /This course is unpublished/);
  assert.match(panel.html, /Approve and publish again/);
  assert.ok((await prisma.notification.count({ where: { type: 'course.submitted', link: `/admin/review/${draft.id}`, user: { email: TEST_MODERATOR.email } } })) > 0, 'the moderator is notified');
  const approved = await call('mod', 'POST', `/admin/review/drafts/${draft.id}/approve`, { checklist: ALL_OK, categoryId: ids.sub });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  const course = await prisma.course.findUnique({ where: { slug: KEPT }, select: { status: true, title: true } });
  assert.deepEqual([course.status, course.title], ['PUBLISHED', 'TB CS Kept Checked']);
  assert.equal((await call(null, 'GET', `/catalog/courses/${KEPT}`)).status, 200, 'back in the catalog');
  const state = await call('learner', 'GET', `/learning/courses/${KEPT}/state`);
  assert.deepEqual([state.body.title, state.body.published, state.body.progressPct], ['TB CS Kept Checked', true, 100], 'the learner keeps their progress');
  const note = await prisma.notification.findFirst({ where: { type: 'course.approved', user: { email: TEST_INSTRUCTOR.email } }, orderBy: { createdAt: 'desc' } });
  assert.match(note?.title ?? '', /TB CS Kept Checked.*is published again/);
});

tc('WEB-26', async () => {
  // Every instructor and moderator screen has a Refresh button; the learner's and visitor's pages don't.
  const draft = await openDraft(KEPT) ?? (await prisma.courseDraft.findFirst({ where: { course: { slug: KEPT } }, orderBy: { updatedAt: 'desc' } }));
  const screens = [
    ['mod', '/admin'],
    ['mod', '/admin/courses'],
    ['mod', '/admin/review'],
    ['mod', `/admin/review/${draft.id}`],
    ['teacher', '/instructor'],
    ['teacher', `/instructor/courses/${draft.id}`],
    ['teacher', `/instructor/courses/${draft.id}/preview`],
  ];
  const refresh = />(?:<svg[^]*?<\/svg>)?Refresh<\/button>/;
  for (const [who, path] of screens) {
    const res = await page(path, { session: s[who] });
    assert.equal(res.status, 200, path);
    assert.match(res.html, refresh, `${path} has a Refresh button`);
  }
  for (const path of ['/', '/my-learning']) assert.doesNotMatch((await page(path, { session: s.learner })).html, refresh, `${path} has none`);
});
