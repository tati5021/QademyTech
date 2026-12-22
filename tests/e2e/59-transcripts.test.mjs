/**
 * Transcripts (FR-LRN-010): UI-118.
 *
 * The seeded test instructor publishes a free course of two pages (tb-trn-*): a plain MP4 video with an English
 * captions file of four lines, and a reading page. The video is recorded by Chrome (scripts/video-fixtures.mjs) and the
 * captions file is written next to it; both are served from 127.0.0.1 with CORS like a CDN. A throwaway learner enrols.
 * Everything is deleted afterwards.
 */
import assert from 'node:assert/strict';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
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
const SLUG = 'tb-trn-course';
const PAGES = { video: 'tbtrnpagevid', reading: 'tbtrnpagerd1' };
const CAPTIONS = 'captions/tb-transcript.vtt';
const VTT = `WEBVTT

00:00:00.000 --> 00:00:01.500
Welcome to the lesson on loops.

00:00:01.500 --> 00:00:03.000
A loop repeats a block of code.

00:00:03.000 --> 00:00:04.500
<v Teacher>Here the Café menu prints &amp; repeats.</v>

00:00:04.500 --> 00:00:06.000
That is all for now.
`;
const s = {};
let server;

const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-trn' } }, select: { id: true } });
  const courses = await prisma.course.findMany({ where: { slug: { startsWith: 'tb-trn' } }, select: { id: true } });
  const courseIds = courses.map((c) => c.id);
  await prisma.enrollment.deleteMany({ where: { courseId: { in: courseIds } } });
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...courseIds, ...drafts.map((d) => d.id)] } } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: drafts.map((d) => d.id) } } });
  await prisma.course.deleteMany({ where: { id: { in: courseIds } } });
  await prisma.notification.deleteMany({ where: { link: { contains: 'tb-trn' } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-trn' }, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-trn' } } });
  if (COURSES_DIR) rmSync(join(COURSES_DIR, 'tb-trn-topic'), { recursive: true, force: true });
  if (PREVIEWS_DIR && existsSync(PREVIEWS_DIR)) for (const d of drafts) rmSync(join(PREVIEWS_DIR, d.id), { recursive: true, force: true });
}

before(async () => {
  await assertStackUp();
  await removeTestData();
  const files = await makeVideoFixtures(FIXTURES);
  writeFileSync(join(FIXTURES, CAPTIONS), VTT);
  server = await serveFixtures(FIXTURES);
  for (const [who, email, password] of [['teacher', TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password], ['mod', TEST_MODERATOR.email, TEST_MODERATOR.password]]) {
    const res = await login(email, password);
    assert.equal(res.status, 200, `log in as ${email}`);
    s[who] = res.session.value;
  }
  const top = await prisma.category.create({ data: { name: 'Tb Trn Topic', slug: 'tb-trn-topic' } });
  const sub = await prisma.category.create({ data: { name: 'Tb Trn Courses', slug: 'tb-trn-courses', parentId: top.id } });

  const draft = await ok('teacher', 'POST', '/studio/drafts', { title: 'TB Transcript Course' });
  await ok('teacher', 'PUT', `/studio/drafts/${draft.id}`, {
    details: {
      slug: SLUG,
      title: 'TB Transcript Course',
      subtitle: 'A course made by the tests.',
      description: 'A course made by the tests, with a video that has a transcript.',
      level: 'BEGINNER',
      outcomes: ['Read a lesson’s transcript'],
      requirements: [],
      priceMinor: 0,
      codeLanguage: 'NONE',
      previewPages: 0,
      categoryId: null,
    },
    content: {
      modules: [{ id: 'tbtrnmodule1', title: 'Module 1', lessons: [{ id: 'tbtrnlesson1', title: 'Lesson 1', pages: [
        { id: PAGES.video, title: 'Loops on video', kind: 'text', markdown: 'Watch the video.', videoUrl: `${server.base}/${files.mp4}`, captions: [{ lang: 'en', label: 'English', url: `${server.base}/${CAPTIONS}` }] },
        { id: PAGES.reading, title: 'Reading', kind: 'text', markdown: 'No video here.' },
      ] }] }],
    },
  });
  await ok('teacher', 'POST', `/studio/drafts/${draft.id}/submit`);
  await ok('mod', 'POST', `/admin/review/drafts/${draft.id}/approve`, { checklist: ALL_OK, categoryId: sub.id });
  s.learner = (await createAccount('trn-learner')).session;
  await ok('learner', 'POST', '/learning/enrollments', { slug: SLUG });
});

after(async () => {
  saveEvidence();
  await closeBrowser();
  await server?.close();
  rmSync(join(FIXTURES, CAPTIONS), { force: true });
  await removeTestData();
  await cleanUp();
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

tc('UI-118', async () => {
  await run('UI-118', { session: s.learner }, async (j) => {
    const { page: p } = j;
    await j.go(`/learn/${SLUG}?page=${PAGES.video}`);
    const frame = await playerFrame(p);
    await frame.locator('figure.qv[data-player="qademy"] video').waitFor();
    await p.getByRole('button', { name: 'Transcript' }).click();
    const panel = p.getByRole('complementary', { name: 'Transcript' });
    const lines = panel.getByRole('list', { name: 'Transcript of Loops on video' }).getByRole('button');
    await lines.filter({ hasText: 'That is all for now.' }).waitFor();
    assert.deepEqual(
      (await lines.allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()),
      ['0:00 Welcome to the lesson on loops.', '0:01 A loop repeats a block of code.', '0:03 Here the Café menu prints & repeats.', '0:04 That is all for now.'],
    );

    // A line plays the video from its time, and is marked as the one spoken.
    await lines.filter({ hasText: 'Café menu' }).click();
    await frame.waitForFunction(() => { const v = document.querySelector('figure.qv video'); return v && Math.abs(v.currentTime - 3) < 0.6; });
    await frame.locator('figure.qv video').evaluate((v) => v.pause());
    await panel.locator('button[aria-current="true"]', { hasText: 'Café menu' }).waitFor();
    await settle(p);
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('The transcript: four lines with their times; 0:03 played the video from there and is the line spoken');

    // Search, without the accent.
    await panel.getByRole('searchbox', { name: 'Search the transcript' }).fill('cafe');
    await panel.getByText('1 line found').waitFor();
    assert.equal(await lines.count(), 1);
    assert.equal(await panel.locator('mark').innerText(), 'Café');
    await settle(p);
    const searched = await axeViolations(p);
    assert.deepEqual(searched, [], describeViolations(searched));
    await j.step('Search for “cafe”: 1 line found, with “Café” marked');
    await panel.getByRole('searchbox', { name: 'Search the transcript' }).fill('');
    await lines.filter({ hasText: 'Welcome to the lesson' }).waitFor();

    // A page without a video has no transcript.
    await frame.locator('body').evaluate((_, id) => { location.hash = id; }, PAGES.reading);
    await p.waitForURL(new RegExp(`page=${PAGES.reading}`));
    await panel.waitFor({ state: 'detached' });
    assert.equal(await p.getByRole('button', { name: 'Transcript' }).count(), 0);
    await j.step('A page without a video: no Transcript button');
  });
});
