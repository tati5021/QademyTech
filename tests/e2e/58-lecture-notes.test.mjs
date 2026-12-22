/**
 * Notes and bookmarks (FR-LRN-009): API-NTE-01, API-NTE-02, UI-117.
 *
 * The seeded test instructor publishes a free course of three pages (tb-nte-*): a reading page, a page with a plain MP4
 * video (recorded by Chrome, scripts/video-fixtures.mjs, and served from 127.0.0.1) and another reading page. Two
 * throwaway learners enrol, and a third does not. Everything is deleted afterwards.
 */
import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { makeVideoFixtures, serveFixtures } from '../scripts/video-fixtures.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, playerFrame, saveEvidence, settle } from './browser.mjs';
import { ALL_OK, api, assertStackUp, cleanUp, createAccount, login, prisma } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const FIXTURES = join(tmpdir(), 'qademy-test-videos');
const SLUG = 'tb-nte-course';
const PAGES = { intro: 'tbntepageint', video: 'tbntepagevid', after: 'tbntepageaft' };
const s = {};
const ids = {};
let server;
let draftId;

const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const notes = `/learning/courses/${SLUG}/notes`;

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-nte' } }, select: { id: true } });
  const courses = await prisma.course.findMany({ where: { slug: { startsWith: 'tb-nte' } }, select: { id: true } });
  const courseIds = courses.map((c) => c.id);
  await prisma.enrollment.deleteMany({ where: { courseId: { in: courseIds } } });
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...courseIds, ...drafts.map((d) => d.id)] } } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: drafts.map((d) => d.id) } } });
  await prisma.course.deleteMany({ where: { id: { in: courseIds } } }); // notes go with the course's pages
  await prisma.notification.deleteMany({ where: { link: { contains: 'tb-nte' } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-nte' }, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-nte' } } });
  if (COURSES_DIR) rmSync(join(COURSES_DIR, 'tb-nte-topic'), { recursive: true, force: true });
  if (PREVIEWS_DIR && existsSync(PREVIEWS_DIR)) for (const d of drafts) rmSync(join(PREVIEWS_DIR, d.id), { recursive: true, force: true });
}

before(async () => {
  await assertStackUp();
  await removeTestData();
  const files = await makeVideoFixtures(FIXTURES);
  server = await serveFixtures(FIXTURES);
  for (const [who, email, password] of [['teacher', TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password], ['mod', TEST_MODERATOR.email, TEST_MODERATOR.password]]) {
    const res = await login(email, password);
    assert.equal(res.status, 200, `log in as ${email}`);
    s[who] = res.session.value;
  }
  const top = await prisma.category.create({ data: { name: 'Tb Nte Topic', slug: 'tb-nte-topic' } });
  const sub = await prisma.category.create({ data: { name: 'Tb Nte Courses', slug: 'tb-nte-courses', parentId: top.id } });

  const draft = await ok('teacher', 'POST', '/studio/drafts', { title: 'TB Notes Course' });
  draftId = draft.id;
  await ok('teacher', 'PUT', `/studio/drafts/${draftId}`, {
    details: {
      slug: SLUG,
      title: 'TB Notes Course',
      subtitle: 'A course made by the tests.',
      description: 'A course made by the tests, to keep notes and bookmarks on its pages.',
      level: 'BEGINNER',
      outcomes: ['Keep notes on lessons'],
      requirements: [],
      priceMinor: 0,
      codeLanguage: 'NONE',
      previewPages: 0,
      categoryId: null,
    },
    content: {
      modules: [{ id: 'tbntemodule1', title: 'Module 1', lessons: [{ id: 'tbntelesson1', title: 'Lesson 1', pages: [
        { id: PAGES.intro, title: 'Before the video', kind: 'text', markdown: 'Read this first.' },
        { id: PAGES.video, title: 'The video', kind: 'text', markdown: 'Watch the video.', videoUrl: `${server.base}/${files.mp4}` },
        { id: PAGES.after, title: 'After the video', kind: 'text', markdown: 'What you saw.' },
      ] }] }],
    },
  });
  await ok('teacher', 'POST', `/studio/drafts/${draftId}/submit`);
  await ok('mod', 'POST', `/admin/review/drafts/${draftId}/approve`, { checklist: ALL_OK, categoryId: sub.id });

  for (const who of ['learner', 'other', 'outsider']) {
    const acct = await createAccount(`nte-${who}`);
    s[who] = acct.session;
    ids[who] = acct.user.id;
    if (who !== 'outsider') await ok(who, 'POST', '/learning/enrollments', { slug: SLUG });
  }
});

after(async () => {
  saveEvidence();
  await closeBrowser();
  await server?.close();
  await removeTestData();
  await cleanUp();
});

tc('API-NTE-01', async () => {
  const atFour = await ok('learner', 'POST', notes, { pageId: PAGES.video, seconds: 4.6, body: '  The loop starts here  ' });
  assert.deepEqual([atFour.kind, atFour.pageId, atFour.pageTitle, atFour.seconds, atFour.body], ['NOTE', PAGES.video, 'The video', 4, 'The loop starts here']);
  const onPage = await ok('learner', 'POST', notes, { pageId: PAGES.intro, body: 'Read this again before the quiz' });
  assert.equal(onPage.seconds, null);
  const mark = await ok('learner', 'POST', notes, { pageId: PAGES.video, kind: 'BOOKMARK', seconds: 2 });
  assert.deepEqual([mark.kind, mark.seconds, mark.body], ['BOOKMARK', 2, '']);

  const list = await ok('learner', 'GET', notes);
  assert.deepEqual(list.course, { slug: SLUG, title: 'TB Notes Course' });
  assert.deepEqual(list.pageOrder, [PAGES.intro, PAGES.video, PAGES.after]);
  assert.deepEqual(list.notes.map((n) => n.id), [onPage.id, mark.id, atFour.id], 'the course’s order: the first page, then the video page by time');

  const changed = await ok('learner', 'PATCH', `${notes}/${atFour.id}`, { body: 'The loop starts at 0:04', pageId: PAGES.intro, seconds: 1 });
  assert.deepEqual([changed.body, changed.pageId, changed.seconds], ['The loop starts at 0:04', PAGES.video, 4], 'only the text changes');
  assert.ok(changed.updatedAt > atFour.updatedAt);
  assert.equal((await ok('learner', 'PATCH', `${notes}/${mark.id}`, { body: 'Key moment' })).body, 'Key moment');
  assert.deepEqual(await ok('learner', 'DELETE', `${notes}/${onPage.id}`), { deleted: true });
  assert.deepEqual((await ok('learner', 'GET', notes)).notes.map((n) => [n.kind, n.seconds, n.body]), [['BOOKMARK', 2, 'Key moment'], ['NOTE', 4, 'The loop starts at 0:04']]);

  // Notes are the learner's own.
  assert.deepEqual((await ok('other', 'GET', notes)).notes, []);

  const data = await ok('learner', 'GET', '/account/export');
  assert.deepEqual(
    data.learning.notes.map((n) => [n.course, n.page, n.kind, n.atSecond, n.note]).sort((a, b) => a[3] - b[3]),
    [[SLUG, 'The video', 'bookmark', 2, 'Key moment'], [SLUG, 'The video', 'note', 4, 'The loop starts at 0:04']],
  );
});

tc('API-NTE-02', async () => {
  assert.equal((await call(null, 'GET', notes)).status, 401);
  assert.equal((await call(null, 'POST', notes, { pageId: PAGES.intro, body: 'x' })).status, 401);
  for (const [method, body] of [['GET'], ['POST', { pageId: PAGES.intro, body: 'x' }]]) {
    const res = await call('outsider', method, notes, body);
    assert.deepEqual([res.status, res.body.code], [403, 'NOTES_NOT_ENROLLED'], method);
  }
  for (const [body, status, code] of [
    [{ pageId: 'nosuchpage01', body: 'x' }, 404, 'PAGE_NOT_FOUND'],
    [{ pageId: '../etc', body: 'x' }, 400, 'BAD_PAGE'],
    [{ pageId: PAGES.intro, body: '   ' }, 400, 'NOTE_EMPTY'],
    [{ pageId: PAGES.intro, body: 'x'.repeat(2001) }, 400, 'NOTE_TOO_LONG'],
    [{ pageId: PAGES.video, body: 'x', seconds: -3 }, 400, 'NOTE_BAD_TIME'],
  ]) {
    const res = await call('learner', 'POST', notes, body);
    assert.deepEqual([res.status, res.body.code], [status, code], JSON.stringify(body).slice(0, 60));
  }

  const mine = await ok('learner', 'POST', notes, { pageId: PAGES.after, body: 'Mine' });
  for (const [method, body] of [['PATCH', { body: 'Not yours' }], ['DELETE']]) {
    const res = await call('other', method, `${notes}/${mine.id}`, body);
    assert.deepEqual([res.status, res.body.code], [404, 'NOTE_NOT_FOUND'], method);
  }
  assert.equal((await prisma.note.findUnique({ where: { id: mine.id } })).body, 'Mine');
  await ok('learner', 'DELETE', `${notes}/${mine.id}`);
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

tc('UI-117', async () => {
  await prisma.note.deleteMany({ where: { userId: ids.other } });
  await run('UI-117', { session: s.other }, async (j) => {
    const { page: p } = j;
    await j.go(`/learn/${SLUG}?page=${PAGES.video}`);
    const frame = await playerFrame(p);
    const video = frame.locator('figure.qv[data-player="qademy"] video');
    await video.waitFor();
    await p.getByRole('button', { name: 'Notes' }).click();
    const panel = p.getByRole('complementary', { name: 'Notes' });
    await panel.getByText('No notes on this page yet.').waitFor();

    // Play to about 0:03, then start writing: the video pauses and the note is at that time.
    await video.evaluate((v) => { v.muted = true; v.currentTime = 3.2; return v.play(); });
    await panel.getByText('Note at 0:03').waitFor();
    const box = panel.getByRole('textbox', { name: /^Note at/ });
    await box.click();
    await frame.waitForFunction(() => document.querySelector('figure.qv video').paused);
    await box.fill('The output appears here');
    await panel.getByRole('button', { name: 'Save note' }).click();
    const first = panel.getByRole('listitem').filter({ hasText: 'The output appears here' });
    await first.getByRole('button', { name: 'Play from 0:03' }).waitFor();

    // A bookmark at the time now.
    await video.evaluate((v) => { v.currentTime = 1.4; });
    await panel.getByRole('button', { name: 'Bookmark 0:01' }).click();
    await panel.getByRole('button', { name: 'Play from 0:01' }).waitFor();
    await settle(p);
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('A note at 0:03, written while the video paused, and a bookmark at 0:01');

    // The next page has no video: its note is on the page.
    await frame.locator('body').evaluate((_, id) => { location.hash = id; }, PAGES.after);
    await panel.getByText('Note on “After the video”').waitFor();
    await panel.getByRole('textbox', { name: 'Note on “After the video”' }).fill('Summary: loops repeat work');
    await panel.getByRole('button', { name: 'Save note' }).click();
    await panel.getByText('Summary: loops repeat work').waitFor();
    assert.equal(await panel.getByRole('button', { name: 'Bookmark this page' }).count(), 1);

    // All pages, then the first note's time: back to the video page, at 0:03.
    await panel.getByRole('button', { name: 'All pages' }).click();
    await panel.getByRole('region', { name: 'The video', exact: true }).waitFor();
    await panel.getByRole('button', { name: 'Play from 0:03, on “The video”' }).click();
    await p.waitForURL(new RegExp(`page=${PAGES.video}`));
    const back = frame.locator('figure.qv[data-player="qademy"] video');
    await back.waitFor();
    await frame.waitForFunction(() => { const v = document.querySelector('figure.qv video'); return v && v.readyState > 0 && Math.abs(v.currentTime - 3) < 1.2; });
    await settle(p);
    const onAll = await axeViolations(p);
    assert.deepEqual(onAll, [], describeViolations(onAll));
    await j.step('All pages: the notes page by page; the time 0:03 opened the video page at 0:03');

    const saved = await prisma.note.findMany({ where: { userId: ids.other }, orderBy: { createdAt: 'asc' }, select: { kind: true, timestampSeconds: true, body: true } });
    assert.deepEqual(saved, [
      { kind: 'NOTE', timestampSeconds: 3, body: 'The output appears here' },
      { kind: 'BOOKMARK', timestampSeconds: 1, body: '' },
      { kind: 'NOTE', timestampSeconds: null, body: 'Summary: loops repeat work' },
    ]);
  });
});
