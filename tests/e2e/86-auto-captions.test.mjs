/**
 * Automatic captions (FR-INS-008) (API-CAP-01, UI-168).
 *
 * The seeded test instructor uploads a video whose sound ffmpeg speaks itself (flite); the worker transcodes it and
 * writes down what is said with Whisper. Needs ffmpeg with flite and whisper, and WHISPER_MODEL; skipped without.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR } from '@qademy/db/dist/test-fixtures.js';
import { parseVtt, SESSION_COOKIE } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence } from './browser.mjs';
import { API, api, assertStackUp, cleanUp, createAccount, login, prisma, sleep } from './helpers.mjs';

const UPLOADS_DIR = resolve(process.env.UPLOADS_DIR || join(import.meta.dirname, '..', '..', 'apps', 'api', 'uploads'));
const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const filters = spawnSync(FFMPEG, ['-hide_banner', '-filters'], { encoding: 'utf8' }).stdout ?? '';
const skip = !/ whisper /.test(filters) || !/ flite /.test(filters) ? 'ffmpeg with whisper and flite is not installed' : !existsSync(process.env.WHISPER_MODEL || '') ? 'WHISPER_MODEL is not set, so no captions are made' : false;

const s = {};
const v = {};
let draft;
const subtitles = new Set();
const work = mkdtempSync(join(tmpdir(), 'qademy-cap-'));
const call = (who, method, path, body) => api(method, path, { session: s[who], body });
const PAGE = 'tbcappage001';

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-cap' } }, select: { id: true } });
  const all = [...drafts.map((d) => d.id), ...(draft ? [draft] : [])];
  const videos = await prisma.videoAsset.findMany({ where: { draftId: { in: all } }, select: { id: true, captionsUrl: true } });
  for (const x of videos) {
    rmSync(join(UPLOADS_DIR, 'videos', x.id), { recursive: true, force: true });
    if (x.captionsUrl) subtitles.add(x.captionsUrl);
  }
  for (const url of subtitles) rmSync(join(UPLOADS_DIR, 'subtitles', url.split('/').pop()), { force: true });
  await prisma.videoAsset.deleteMany({ where: { id: { in: videos.map((x) => x.id) } } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: all } } });
  if (PREVIEWS_DIR) for (const id of all) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
}

async function upload(name) {
  const data = readFileSync(join(work, name));
  const start = await call('teacher', 'POST', `/studio/drafts/${draft}/videos`, { name, size: data.length });
  assert.equal(start.status, 201, JSON.stringify(start.body));
  const res = await fetch(`${API}/studio/videos/${start.body.id}/content?offset=0`, { method: 'PUT', headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(s.teacher)}`, 'content-type': 'application/octet-stream' }, body: data });
  assert.equal(res.status, 200);
  return start.body;
}

/** The video once its captions are settled. */
async function captioned(id, seconds = 100) {
  for (const end = Date.now() + seconds * 1000; ; await sleep(500)) {
    const { body } = await call('teacher', 'GET', `/studio/videos/${id}`);
    if (body.status === 'FAILED' || ['READY', 'FAILED'].includes(body.captions?.status) || (body.status === 'READY' && body.captions?.status === 'NONE' && Date.now() > end - (seconds - 15) * 1000)) return body;
    if (Date.now() > end) assert.fail(`no captions after ${seconds} s: ${JSON.stringify(body)}`);
  }
}

const save = (captions) =>
  call('teacher', 'PUT', `/studio/drafts/${draft}`, {
    details: { slug: 'tb-cap-course', title: 'TB Captions', subtitle: 'A course made by the tests.', description: 'A course made by the tests, whose video is captioned from what is said.', level: 'BEGINNER', outcomes: ['Read captions'], requirements: [], priceMinor: 0, codeLanguage: 'NONE', previewPages: 1, categoryId: null, language: 'en' },
    content: { modules: [{ id: 'tbcapmodule1', title: 'Module 1', lessons: [{ id: 'tbcaplesson1', title: 'Lesson 1', pages: [{ id: PAGE, title: 'Watch', kind: 'text', markdown: 'Watch.', videoUrl: v.spoken.url, ...(captions ? { captions } : {}) }] }] }] },
  });

before(async () => {
  await assertStackUp();
  await removeTestData();
  const res = await login(TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password);
  s.teacher = res.session.value;
  s.learner = (await createAccount('cap')).session;
  const made = await call('teacher', 'POST', '/studio/drafts', { title: 'TB Captions' });
  assert.equal(made.status, 201);
  draft = made.body.id;
  if (skip) return;
  const video = ['-f', 'lavfi', '-i', 'color=c=0x0d6b63:size=640x360:rate=10', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-shortest', '-y'];
  // Two sentences with six silent seconds between them.
  const speech = ['-f', 'lavfi', '-i', "flite=text='Welcome to this lesson about computers.':voice=slt", '-f', 'lavfi', '-i', "flite=text='Thank you for watching the lesson.':voice=slt"];
  for (const args of [
    ['-hide_banner', '-loglevel', 'error', ...speech, '-f', 'lavfi', '-i', 'color=c=0x0d6b63:size=640x360:rate=10', '-filter_complex', '[0:a]apad=pad_dur=6[a];[a][1:a]concat=n=2:v=0:a=1[s]', '-map', '2:v', '-map', '[s]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', '-y', join(work, 'spoken.mp4')],
    ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=16000:cl=mono:d=3', ...video, join(work, 'silent.mp4')],
    ['-hide_banner', '-loglevel', 'error', '-t', '3', ...video, join(work, 'mute.mp4')],
  ]) {
    const run = spawnSync(FFMPEG, args, { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
  }
});

after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeTestData();
  await cleanUp();
  await prisma.$disconnect();
  rmSync(work, { recursive: true, force: true });
});

tc('API-CAP-01', async () => {
  v.spoken = await upload('spoken.mp4');
  const early = await call('teacher', 'POST', `/studio/videos/${v.spoken.id}/captions`, { language: 'en' });
  assert.ok([202, 409].includes(early.status));
  [v.silent, v.mute] = [await upload('silent.mp4'), await upload('mute.mp4')];

  const done = await captioned(v.spoken.id);
  assert.equal(done.status, 'READY');
  assert.deepEqual([done.captions.status, done.captions.language, done.captions.error], ['READY', 'en', null], 'made without being asked for, in the course’s language');
  subtitles.add(done.captions.url);
  assert.match(done.captions.url, /^\/media\/subtitles\/[a-f0-9]{24}\.vtt$/);
  const lines = parseVtt(readFileSync(join(UPLOADS_DIR, 'subtitles', done.captions.url.split('/').pop()), 'utf8'));
  const said = lines.map((l) => l.text).join(' ').toLowerCase();
  for (const word of ['welcome', 'lesson', 'thank you']) assert.ok(said.includes(word), `“${word}” in “${said}”`);
  const last = lines.find((l) => /thank/i.test(l.text));
  assert.ok(last.start > 6 && last.start < done.durationSeconds, `the second sentence is at its own time: ${last.start}`);
  assert.ok(!existsSync(join(UPLOADS_DIR, 'videos', v.spoken.id, 'captions.tmp')), 'nothing is left behind');

  const silent = await captioned(v.silent.id);
  assert.deepEqual([silent.status, silent.captions.status, silent.captions.error], ['READY', 'FAILED', 'No speech was heard in the video.'], 'the video itself is fine');
  assert.equal((await captioned(v.mute.id)).captions.status, 'NONE', 'a video without sound has nothing to write down');

  const ask = (who, id, language) => call(who, 'POST', `/studio/videos/${id}/captions`, { language });
  for (const bad of ['or', 'xx', '', 5, 'en:queue=1']) assert.equal((await ask('teacher', v.spoken.id, bad)).status, 400, String(bad));
  assert.equal((await ask('learner', v.spoken.id, 'en')).status, 403);
  assert.equal((await ask('nobody', v.spoken.id, 'en')).status, 401);
  assert.equal((await ask('teacher', 'f'.repeat(24), 'en')).status, 404);
  const again = await ask('teacher', v.spoken.id, 'en-IN');
  assert.deepEqual([again.status, again.body.captions.status, again.body.captions.language], [202, 'QUEUED', 'en'], 'made again when asked');
  const second = await captioned(v.spoken.id);
  assert.equal(second.captions.status, 'READY');
  assert.notEqual(second.captions.url, done.captions.url, 'as a new file: a page that uses the first keeps it');
}, { skip });

tc('UI-168', async () => {
  assert.equal((await save()).status, 200);
  const j = await journey('UI-168', { session: s.teacher });
  const { page: p } = j;
  p.setDefaultTimeout(10_000);
  try {
    await j.go(`/instructor/courses/${draft}`);
    const auto = p.getByRole('group', { name: 'Automatic captions' });
    await auto.getByText('Ready in English').waitFor();
    await j.step('The captions Qademy made for an uploaded video');
    await auto.getByRole('button', { name: 'Add these captions' }).click();
    await auto.getByText('Added to this video.').waitFor();
    assert.equal(await p.getByLabel('Subtitles 1: language', { exact: true }).inputValue(), 'en');

    await p.getByRole('button', { name: 'Correct the lines of subtitles 1' }).click();
    const editor = p.getByRole('region', { name: 'Correct the lines' });
    const first = editor.getByLabel('Line 1: text');
    await first.waitFor();
    const count = await editor.getByRole('listitem').count();
    await first.fill('Welcome to this lesson about Qademy.');
    await editor.getByRole('button', { name: 'Add a line after line 1' }).click();
    const added = editor.getByLabel('Line 2: text');
    assert.ok(await added.evaluate((el) => el === document.activeElement), 'the new line is ready to type in');
    await added.fill('A pause for thought');
    await editor.getByLabel('Line 2: ends at').fill('soon');
    await editor.getByRole('button', { name: 'Save the lines' }).click();
    await editor.getByRole('alert').getByText('Line 2: write each time as minutes and seconds, such as 1:15.50.').waitFor();
    await editor.getByLabel('Line 2: starts at').fill('0:04');
    await editor.getByLabel('Line 2: ends at').fill('0:05.5');
    assert.equal(await editor.getByRole('alert').count(), 0, 'the message goes once the line is being corrected');
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('Correcting the lines');
    await editor.getByRole('button', { name: 'Save the lines' }).click();
    await editor.waitFor({ state: 'detached' });
    await p.getByText('All changes saved').waitFor();

    const stored = await prisma.courseDraft.findUnique({ where: { id: draft }, select: { content: true } });
    const [captions] = stored.content.modules[0].lessons[0].pages[0].captions;
    subtitles.add(captions.url);
    const lines = parseVtt(readFileSync(join(UPLOADS_DIR, 'subtitles', captions.url.split('/').pop()), 'utf8'));
    assert.equal(lines.length, count + 1);
    assert.equal(lines[0].text, 'Welcome to this lesson about Qademy.');
    assert.deepEqual(lines[1], { start: 4, end: 5.5, text: 'A pause for thought' });

    // Learners get them in the player.
    await j.go(`/course-preview/${draft}/index.html`);
    const video = p.locator('figure.qv video');
    await video.waitFor();
    await p.locator('.qv-captions').selectOption('en');
    await p.waitForFunction(() => [...document.querySelector('figure.qv video').textTracks].some((t) => [...(t.cues ?? [])].some((c) => c.text.includes('about Qademy'))));
  } finally {
    await j.close();
  }
}, { skip });
