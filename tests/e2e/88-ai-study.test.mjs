/**
 * The AI tutor, lecture summaries and practice (FR-ADV-001 to 003) (API-AI-01 to 03, UI-171, UI-172), with the stand-in
 * for the model (AI_STAND_IN=on), which repeats the course's sentences.
 *
 * The seeded test instructor publishes a course (tb-ais-course); everything is deleted afterwards.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { SESSION_COOKIE } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, playerFrame, saveEvidence } from './browser.mjs';
import { ALL_OK, API, api, assertStackUp, cleanUp, createAccount, login, prisma, sleep } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const UPLOADS_DIR = resolve(process.env.UPLOADS_DIR || join(import.meta.dirname, '..', '..', 'apps', 'api', 'uploads'));
const SLUG = 'tb-ais-course';
const [LECTURE, READING, QUIZ] = ['tbaispage001', 'tbaispage002', 'tbaispage003'];
const VTT = `WEBVTT

00:00:02.000 --> 00:00:08.000
A thermostat compares the measured temperature with the wanted temperature.

00:01:15.000 --> 00:01:22.000
Hysteresis keeps the heating from switching on and off too often.

00:02:30.000 --> 00:02:38.000
A sensor placed near a window measures colder air than the rest of the room.
`;
const s = {};
const ids = {};
let subtitles;
/** A real clip of 2:45, so that the player can go to a time in it. */
function clip() {
  const dir = mkdtempSync(join(tmpdir(), 'tb-ais-'));
  try {
    const made = spawnSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=teal:s=160x90:r=2:d=165', '-pix_fmt', 'yuv420p', '-g', '4', '-movflags', '+faststart', join(dir, 'a.mp4')]);
    assert.equal(made.status, 0, String(made.stderr ?? made.error));
    return readFileSync(join(dir, 'a.mp4'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const call = (who, method, path, body) => api(method, path, { session: s[who], body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const until = async (what, get, ms = 20_000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(300)) {
    const value = await get();
    if (value) return value;
  }
  assert.fail(`waited for ${what}`);
};
const aids = `/studio/courses/${SLUG}/study-aids`;
const pageOf = async (id) => (await ok('teacher', 'GET', aids)).pages.find((p) => p.pageId === id);
const ask = async (who, body) => {
  const res = await fetch(`${API}/learning/courses/${SLUG}/tutor`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: `${SESSION_COOKIE}=${encodeURIComponent(s[who])}` }, body: JSON.stringify(body) });
  const text = await res.text();
  if (res.status !== 200) return { status: res.status, body: JSON.parse(text) };
  const events = text.split('\n\n').filter(Boolean).map((e) => JSON.parse(e.slice(6)));
  return { status: 200, type: res.headers.get('content-type'), events, text: events.map((e) => e.text ?? '').join(''), sources: events.filter((e) => e.source).map((e) => e.source) };
};

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-ais' } }, select: { id: true } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: drafts.map((d) => d.id) } } });
  const courses = await prisma.course.findMany({ where: { slug: { startsWith: 'tb-ais' } }, select: { id: true } });
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...courses, ...drafts].map((c) => c.id) } } });
  await prisma.enrollment.deleteMany({ where: { courseId: { in: courses.map((c) => c.id) } } });
  await prisma.course.deleteMany({ where: { id: { in: courses.map((c) => c.id) } } });
  await prisma.notification.deleteMany({ where: { link: { contains: 'tb-ais' } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-ais' }, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-ais' } } });
  if (COURSES_DIR) rmSync(join(COURSES_DIR, 'tb-ais-topic'), { recursive: true, force: true });
  if (PREVIEWS_DIR && existsSync(PREVIEWS_DIR)) for (const { id } of drafts) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
  if (subtitles) rmSync(join(UPLOADS_DIR, 'subtitles', subtitles), { force: true });
}

before(async () => {
  await assertStackUp();
  await removeTestData();
  for (const [who, email, password] of [['teacher', TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password], ['mod', TEST_MODERATOR.email, TEST_MODERATOR.password]]) {
    const res = await login(email, password);
    assert.equal(res.status, 200, `log in as ${email}`);
    s[who] = res.session.value;
  }
  for (const who of ['learner', 'stranger']) s[who] = (await createAccount(`ais-${who}`)).session;
  const top = await prisma.category.create({ data: { name: 'Tb Ais Topic', slug: 'tb-ais-topic' } });
  const sub = await prisma.category.create({ data: { name: 'Tb Ais Courses', slug: 'tb-ais-courses', parentId: top.id } });
  ids.draft = (await ok('teacher', 'POST', '/studio/drafts', { title: 'TB AI Study' })).id;
  const form = new FormData();
  form.append('file', new Blob([VTT], { type: 'text/vtt' }), 'en.vtt');
  const { url } = await (await fetch(`${API}/studio/drafts/${ids.draft}/subtitles`, { method: 'POST', body: form, headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(s.teacher)}` } })).json();
  subtitles = url.split('/').pop();
  await ok('teacher', 'PUT', `/studio/drafts/${ids.draft}`, {
    details: { slug: SLUG, title: 'TB AI Study', subtitle: 'A course made by the tests.', description: 'A course made by the tests, for the tutor to read.', level: 'BEGINNER', outcomes: ['Ask a tutor'], requirements: [], priceMinor: 0, codeLanguage: 'NONE', previewPages: 1, categoryId: null, language: 'en' },
    content: { modules: [{ id: 'tbaismodule1', title: 'Heating', lessons: [{ id: 'tbaislesson1', title: 'Thermostats', pages: [
      { id: LECTURE, title: 'How it works', kind: 'text', markdown: 'Watch the lecture.', videoUrl: 'https://videos.example.com/thermostat.mp4', captions: [{ lang: 'en', label: 'English', url }] },
      { id: READING, title: 'Radiators', kind: 'text', markdown: 'A radiator warms the air by convection, so warm air rises to the ceiling.\n\nBleeding a radiator lets the trapped air out through a small valve near its top. Water then fills the whole radiator again, and all of it gets warm.' },
      { id: QUIZ, title: 'Check yourself', kind: 'quiz', markdown: '', quiz: { kind: 'Quiz', minutes: 5, pass: 60, intro: '', questions: [{ type: 'choice', q: 'What is Zanzibarium?', options: ['A secret', 'A metal'], answer: [0], explain: 'Zanzibarium is the secret answer of this quiz.' }] } },
    ] }] }] },
  });
  await ok('teacher', 'POST', `/studio/drafts/${ids.draft}/submit`);
  await ok('mod', 'POST', `/admin/review/drafts/${ids.draft}/approve`, { checklist: ALL_OK, categoryId: sub.id });
  await ok('learner', 'POST', '/learning/enrollments', { slug: SLUG });
});

after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeTestData();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-AI-01', async () => {
  const said = await ask('learner', { question: 'What does hysteresis do?', pageId: LECTURE });
  assert.equal(said.status, 200);
  assert.match(said.type, /event-stream/);
  assert.match(said.text, /Hysteresis keeps the heating/);
  assert.deepEqual(said.sources[0], { n: 1, pageId: LECTURE, title: 'How it works', seconds: 75 });
  assert.equal(said.events.at(-1).type, 'done');
  assert.equal(said.events.at(-1).left, 39);
  const reading = await ask('learner', { question: 'How do I bleed a radiator with a valve?' });
  assert.deepEqual([reading.sources[0].pageId, reading.sources[0].seconds], [READING, null]);
  const secret = await ask('learner', { question: 'What is Zanzibarium?' });
  assert.ok(!/secret answer/.test(secret.text), 'quizzes are never read');
  assert.equal(secret.sources.length, 0);

  assert.equal((await ask('stranger', { question: 'What does hysteresis do?' })).status, 403, 'not enrolled');
  assert.equal((await api('POST', `/learning/courses/${SLUG}/tutor`, { body: { question: 'Hi' } })).status, 401, 'signed out');
  for (const bad of [{}, { question: '  ' }, { question: 'x'.repeat(1001) }]) assert.equal((await ask('learner', bad)).status, 400);
  // The daily limit: refused questions above don't count, answered ones do.
  let last;
  for (let i = 0; i < 38; i++) last = await ask('learner', { question: 'What is a sensor?' });
  assert.equal(last.status, 429, 'the 41st question');
  assert.equal(last.body.code, 'TUTOR_LIMIT');
});

tc('API-AI-02', async () => {
  const summary = await until('the summary written after publishing', async () => (await pageOf(LECTURE)).summary);
  assert.equal(summary.status, 'APPROVED');
  assert.match(summary.data.overview, /thermostat compares/);
  assert.equal((await pageOf(READING)).summary, null, 'only video lectures get one');
  assert.ok(!(await ok('teacher', 'GET', aids)).pages.some((p) => p.pageId === QUIZ));
  const player = async () => (await (await fetch(`${API}/learning/player/${SLUG}/content.js`, { headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(s.learner)}` } })).text());
  assert.match(await player(), /qademy-summary[^]*thermostat compares/);

  const mine = { overview: 'A <b>thermostat</b> in short.', points: ['It compares.', 'It waits.'] };
  assert.equal((await call('teacher', 'PATCH', `${aids}/${summary.id}`, { data: { overview: '', points: [] } })).status, 400);
  assert.equal((await ok('teacher', 'PATCH', `${aids}/${summary.id}`, { data: mine })).edited, true);
  assert.match(await player(), /A &lt;b&gt;thermostat/, 'shown as text, never as HTML');
  await ok('teacher', 'PATCH', `${aids}/${summary.id}`, { status: 'HIDDEN' });
  assert.ok(!(await player()).includes('qademy-summary'), 'hidden');
  await ok('teacher', 'PATCH', `${aids}/${summary.id}`, { status: 'APPROVED' });
  assert.equal((await call('teacher', 'DELETE', `${aids}/${summary.id}`)).status, 400);
  await ok('teacher', 'POST', `${aids}/pages/${LECTURE}`, { what: 'summary' });
  await until('a new summary', async () => /thermostat compares/.test((await pageOf(LECTURE)).summary.data.overview));

  for (const who of ['learner', 'mod']) {
    assert.equal((await call(who, 'GET', aids)).status, 404, `${who} does not teach it`);
    assert.equal((await call(who, 'PATCH', `${aids}/${summary.id}`, { status: 'HIDDEN' })).status, 404);
  }
});

tc('API-AI-03', async () => {
  const practice = () => call('learner', 'GET', `/learning/courses/${SLUG}/practice/${LECTURE}`);
  const study = async () => (await ok('learner', 'GET', `/learning/courses/${SLUG}/study`)).practicePageIds;
  await ok('teacher', 'POST', `${aids}/pages/${LECTURE}`, { what: 'practice' });
  const items = await until('practice', async () => {
    const p = await pageOf(LECTURE);
    return p.runs.practice?.state === 'READY' && p.items;
  });
  assert.ok(items.length >= 2 && items.every((i) => i.status === 'PROPOSED'));
  assert.deepEqual((await practice()).body, { questions: [], cards: [] }, 'nothing before the instructor approves it');
  assert.deepEqual(await study(), []);

  const question = items.find((i) => i.kind === 'QUESTION');
  const card = items.find((i) => i.kind === 'CARD');
  await ok('teacher', 'PATCH', `${aids}/${question.id}`, { status: 'APPROVED' });
  await ok('teacher', 'PATCH', `${aids}/${card.id}`, { data: { front: 'Hysteresis?', back: 'A gap between on and off.' }, status: 'APPROVED' });
  const row = await prisma.studyAid.findUnique({ where: { id: question.id } });
  assert.ok(row.approvedById && row.approvedAt, 'who approved it, and when');
  const seen = (await practice()).body;
  assert.deepEqual(seen.questions.map((q) => q.id), [question.id]);
  assert.equal(seen.cards[0].front, 'Hysteresis?');
  assert.deepEqual(await study(), [LECTURE]);
  assert.equal((await call('stranger', 'GET', `/learning/courses/${SLUG}/practice/${LECTURE}`)).status, 403);

  await ok('teacher', 'POST', `${aids}/pages/${LECTURE}`, { what: 'practice' });
  await until('more practice', async () => (await pageOf(LECTURE)).runs.practice.state === 'READY');
  const after = (await pageOf(LECTURE)).items;
  assert.equal(after.filter((i) => i.status === 'APPROVED').length, 2, 'approved ones stay');
  assert.ok(!after.some((i) => i.status === 'PROPOSED' && items.some((o) => o.id === i.id)), 'the ones waiting are replaced');
  await ok('teacher', 'PATCH', `${aids}/${question.id}`, { status: 'HIDDEN' });
  await call('teacher', 'DELETE', `${aids}/${card.id}`);
  assert.deepEqual((await practice()).body, { questions: [], cards: [] });
  assert.equal((await call('teacher', 'POST', `${aids}/pages/nothing`, { what: 'practice' })).status, 404);
  assert.equal((await call('teacher', 'POST', `${aids}/pages/${LECTURE}`, { what: 'poem' })).status, 400);
});

tc('UI-171', async () => {
  const j = await journey('UI-171', { session: s.teacher });
  const { page: p } = j;
  p.setDefaultTimeout(15_000);
  try {
    await j.go(`/instructor/study-aids/${SLUG}`);
    const box = p.locator('details', { hasText: 'Radiators' });
    await box.locator('summary').click();
    await box.getByRole('button', { name: 'Write practice' }).click();
    await box.getByText('Waits for your approval').first().waitFor();
    await j.step('Practice waits for the instructor’s approval');
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    const card = box.locator('li', { hasText: 'Flashcard' }).first();
    await card.getByRole('button', { name: 'Edit' }).click();
    await box.getByLabel('Front').fill('What warms a room?');
    await box.getByLabel('Back').fill('Convection from the radiator.');
    await box.getByRole('button', { name: 'Save and approve' }).click();
    await box.getByText('Edited by you').waitFor();
    await box.getByRole('button', { name: /^Approve all/ }).click();
    await box.getByText('Waits for your approval').first().waitFor({ state: 'detached' });
    await j.step('Approved: learners see it now');
  } finally {
    await j.close();
  }
});

tc('UI-172', async () => {
  s.asker = (await createAccount('ais-asker')).session;
  await ok('asker', 'POST', '/learning/enrollments', { slug: SLUG });
  const j = await journey('UI-172', { session: s.asker });
  const { page: p } = j;
  p.setDefaultTimeout(15_000);
  const video = clip();
  await p.route('https://videos.example.com/thermostat.mp4', (route) => {
    const [, from = '0', to] = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range ?? '') ?? [];
    const end = to ? Math.min(Number(to), video.length - 1) : video.length - 1;
    return route.fulfill({ status: 206, body: video.subarray(Number(from), end + 1), headers: { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'access-control-allow-origin': '*', 'content-range': `bytes ${from}-${end}/${video.length}` } });
  });
  try {
    await j.go(`/learn/${SLUG}?page=${READING}`);
    const player = await playerFrame(p);
    await p.getByRole('button', { name: 'Practice', exact: true }).click();
    const practice = p.getByRole('complementary', { name: 'Practice' });
    await practice.getByRole('radio').first().check();
    await practice.getByText(/^(Right|Not quite)\.$/).waitFor();
    await practice.getByText('What warms a room?').waitFor();
    await practice.getByRole('button', { name: 'Show the answer' }).click();
    await practice.getByText('Convection from the radiator.').waitFor();
    await j.step('Practice beside the lesson');
    let found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));

    await p.getByRole('button', { name: 'AI tutor', exact: true }).click();
    const tutor = p.getByRole('complementary', { name: 'AI tutor' });
    await tutor.getByLabel('Your question').fill('What does hysteresis do?');
    await tutor.getByRole('button', { name: 'Ask', exact: true }).click();
    const source = tutor.getByRole('button', { name: '1. How it works, 1:15' });
    await source.waitFor();
    await j.step('The tutor’s answer, with the lecture and time it comes from');
    found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await source.click();
    await player.locator('.qademy-summary').waitFor();
    assert.match(await player.locator('.qademy-summary').innerText(), /thermostat compares/);
    await player.waitForFunction(() => Math.round(document.querySelector('.qv video')?.currentTime ?? 0) === 75);
    await tutor.getByText('Hysteresis keeps the heating').first().waitFor();
    await j.step('The source opens the lecture there, with its summary under the video');
  } finally {
    await j.close();
  }
});
