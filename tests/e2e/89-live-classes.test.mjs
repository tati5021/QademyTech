/**
 * Live classes and webinars (FR-ADV-004) (API-LIVE-01 to 03, UI-173, UI-174).
 *
 * Zoom is a stand-in started here; a second API is told to use it, with a Redis database of its own, so nothing it
 * queues reaches the real worker. The seeded test instructor publishes a course (tb-live-course); everything is deleted
 * afterwards.
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { pickerTime } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence } from './browser.mjs';
import { ALL_OK, API, api, assertStackUp, cleanUp, createAccount, login, prisma, sleep } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const UPLOADS_DIR = resolve(process.env.UPLOADS_DIR || join(import.meta.dirname, '..', '..', 'apps', 'api', 'uploads'));
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const hasFfmpeg = spawnSync(FFMPEG, ['-version']).status === 0;
const SLUG = 'tb-live-course';
const LINK = 'https://meet.google.com/abc-defg-hij';
const SECRET = 'tb-live-webhook';
const REDIS = `${(process.env.REDIS_URL ?? 'redis://localhost:6379').replace(/\/\d*$/, '')}/9`;
const s = {};
const ids = {};
const zoom = { calls: [], fail: false };
let server;
let second;
let base;
let clip;

const inMinutes = (n) => new Date(Date.now() + n * 60_000).toISOString();
const wanted = (over = {}) => ({ course: SLUG, kind: 'CLASS', title: 'Questions and answers', about: 'Bring your questions.', startsAt: inMinutes(3 * 24 * 60), minutes: 60, provider: 'LINK', meetingUrl: LINK, ...over });
const call = (who, method, path, body) => api(method, path, { session: s[who], body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
/** The same at the second API, which has the made-up Zoom. */
const there = async (who, method, path, body, headers = {}) => {
  const res = await fetch(`${base}${path}`, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(who ? { cookie: `qademy_session=${encodeURIComponent(s[who])}` } : {}), ...headers }, body: typeof body === 'string' || !body ? body : JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const until = async (what, get, ms = 20_000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(250)) {
    const value = await get();
    if (value) return value;
  }
  assert.fail(`waited for ${what}`);
};
const told = async (who, type) => prisma.notification.findMany({ where: { userId: ids[who], type }, orderBy: { createdAt: 'asc' } });
const named = (data, title) => data.classes.find((c) => c.title === title);
const seen = async (who, title) => named(await ok(who, 'GET', `/learning/courses/${SLUG}/live-classes`), title);
const move = (id, minutes, more = {}) => prisma.liveClass.update({ where: { id }, data: { startsAt: new Date(inMinutes(minutes)), ...more } });

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-live' } }, select: { id: true } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: drafts.map((d) => d.id) } } });
  const courses = await prisma.course.findMany({ where: { slug: { startsWith: 'tb-live' } }, select: { id: true, liveClasses: { select: { recordingUrl: true } } } });
  const videos = courses.flatMap((c) => c.liveClasses.flatMap((l) => /[a-f0-9]{24}/.exec(l.recordingUrl ?? '')?.[0] ?? []));
  await prisma.videoAsset.deleteMany({ where: { id: { in: videos } } });
  for (const id of videos) rmSync(join(UPLOADS_DIR, 'videos', id), { recursive: true, force: true });
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...courses, ...drafts].map((c) => c.id) } } });
  await prisma.enrollment.deleteMany({ where: { courseId: { in: courses.map((c) => c.id) } } });
  await prisma.course.deleteMany({ where: { id: { in: courses.map((c) => c.id) } } });
  await prisma.notification.deleteMany({ where: { link: { contains: 'tb-live' } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-live' }, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-live' } } });
  if (COURSES_DIR) rmSync(join(COURSES_DIR, 'tb-live-topic'), { recursive: true, force: true });
  if (PREVIEWS_DIR && existsSync(PREVIEWS_DIR)) for (const { id } of drafts) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
}

before(async () => {
  await assertStackUp();
  await removeTestData();
  for (const [who, email, password] of [['teacher', TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password], ['mod', TEST_MODERATOR.email, TEST_MODERATOR.password]]) {
    const res = await login(email, password);
    assert.equal(res.status, 200, `log in as ${email}`);
    s[who] = res.session.value;
  }
  for (const who of ['learner', 'guest', 'stranger']) {
    const account = await createAccount(`live-${who}`);
    s[who] = account.session;
    ids[who] = (await prisma.user.findUniqueOrThrow({ where: { email: account.email } })).id;
  }
  const top = await prisma.category.create({ data: { name: 'Tb Live Topic', slug: 'tb-live-topic' } });
  const sub = await prisma.category.create({ data: { name: 'Tb Live Courses', slug: 'tb-live-courses', parentId: top.id } });
  const draft = await ok('teacher', 'POST', '/studio/drafts', { title: 'TB Live Course' });
  await ok('teacher', 'PUT', `/studio/drafts/${draft.id}`, {
    details: { slug: SLUG, title: 'TB Live Course', subtitle: 'A course made by the tests.', description: 'A course made by the tests, to schedule live classes for its learners.', level: 'BEGINNER', outcomes: ['Join a class'], requirements: [], priceMinor: 0, codeLanguage: 'NONE', previewPages: 1, categoryId: null, language: 'en' },
    content: { modules: [{ id: 'tblivemodul1', title: 'Module 1', lessons: [{ id: 'tblivelesson', title: 'Lesson 1', pages: [{ id: 'tblivepage01', title: 'Welcome', kind: 'text', markdown: 'Hello.' }] }] }] },
  });
  await ok('teacher', 'POST', `/studio/drafts/${draft.id}/submit`);
  await ok('mod', 'POST', `/admin/review/drafts/${draft.id}/approve`, { checklist: ALL_OK, categoryId: sub.id });
  await ok('learner', 'POST', '/learning/enrollments', { slug: SLUG });

  if (hasFfmpeg) {
    const dir = mkdtempSync(join(tmpdir(), 'tb-live-'));
    const made = spawnSync(FFMPEG, ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=320x180:r=10:d=3', '-pix_fmt', 'yuv420p', join(dir, 'a.mp4')]);
    assert.equal(made.status, 0, String(made.stderr));
    clip = readFileSync(join(dir, 'a.mp4'));
    rmSync(dir, { recursive: true, force: true });
  }
  server = createServer((req, res) => {
    let text = '';
    req.on('data', (d) => (text += d));
    req.on('end', () => {
      zoom.calls.push({ method: req.method, path: req.url, auth: req.headers.authorization, body: text ? JSON.parse(text) : null });
      const reply = (status, body) => res.writeHead(status, { 'content-type': 'application/json' }).end(body ? JSON.stringify(body) : undefined);
      if (req.url.startsWith('/oauth/token')) return reply(200, { access_token: 'tb-token', expires_in: 3600 });
      if (req.url.startsWith('/rec/')) return req.headers.authorization === 'Bearer tb-download' ? res.writeHead(200, { 'content-type': 'video/mp4' }).end(clip) : reply(401, {});
      if (zoom.fail) return reply(500, { message: 'broken' });
      if (req.method === 'POST') return reply(201, { id: 85000000000 + zoom.calls.length, join_url: 'https://us02web.zoom.us/j/85?pwd=x' });
      if (req.method === 'GET') return reply(200, { start_url: 'https://us02web.zoom.us/s/85?zak=host' });
      return reply(204);
    });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  zoom.url = `http://127.0.0.1:${server.address().port}`;
  const port = 4096;
  second = spawn(process.execPath, ['dist/main.js'], {
    cwd: join(import.meta.dirname, '..', '..', 'apps', 'api'),
    stdio: 'ignore',
    env: { ...process.env, API_PORT: String(port), REDIS_URL: REDIS, LIVE_CHECK_EVERY_MS: '500', ZOOM_ACCOUNT_ID: 'a', ZOOM_CLIENT_ID: 'b', ZOOM_CLIENT_SECRET: 'c', ZOOM_WEBHOOK_SECRET: SECRET, ZOOM_HOSTS: 'one@qademy.test,two@qademy.test', ZOOM_OAUTH_URL: zoom.url, ZOOM_API_URL: zoom.url },
  });
  base = `http://localhost:${port}/api`;
  await until('the second API', () => fetch(`${base}/health`).then((r) => r.ok, () => false), 60_000);
});

after(async () => {
  saveEvidence();
  await closeBrowser();
  if (second && second.exitCode === null) {
    const gone = new Promise((done) => second.once('exit', done));
    second.kill();
    await gone;
  }
  server?.closeAllConnections();
  server?.close();
  await removeTestData();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-LIVE-01', async () => {
  for (const [bad, field] of [[{ title: 'Hi' }, 'title'], [{ startsAt: inMinutes(-1) }, 'startsAt'], [{ minutes: 1000 }, 'minutes'], [{ meetingUrl: 'https://evil.example/j/1' }, 'meetingUrl']]) {
    const res = await call('teacher', 'POST', '/studio/live-classes', wanted(bad));
    assert.equal(res.status, 400);
    assert.ok(res.body.fields[field], field);
  }
  assert.equal((await call('learner', 'POST', '/studio/live-classes', wanted())).status, 403);
  assert.equal((await call('teacher', 'POST', '/studio/live-classes', wanted({ course: 'nothing-here' }))).status, 404);
  const c = named(await ok('teacher', 'POST', '/studio/live-classes', wanted()), 'Questions and answers');
  assert.equal(c.people, 1);
  const [scheduled] = await until('the notification', async () => ((await told('learner', 'live.scheduled')).length ? told('learner', 'live.scheduled') : null));
  assert.match(scheduled.title, /New live class: Questions and answers/);
  assert.equal((await told('stranger', 'live.scheduled')).length, 0);

  const view = await seen('learner', c.title);
  assert.ok(view.mine && view.state === 'UPCOMING' && !('meetingUrl' in view), 'the link is not given away');
  assert.equal(await seen('stranger', c.title), undefined, 'a class is only for the course');
  const join = `/learning/live-classes/${c.id}/join`;
  assert.equal((await call('learner', 'POST', join)).body.code, 'LIVE_EARLY');
  assert.equal((await call('stranger', 'POST', join)).status, 403);
  assert.equal((await api('POST', join)).status, 401);
  await ok('teacher', 'PATCH', `/studio/live-classes/${c.id}`, wanted({ startsAt: inMinutes(5 * 24 * 60) }));
  await until('news of the new time', async () => (await told('learner', 'live.changed')).length === 1);
  await ok('teacher', 'PATCH', `/studio/live-classes/${c.id}`, wanted({ startsAt: (await prisma.liveClass.findUnique({ where: { id: c.id } })).startsAt.toISOString(), about: 'Changed.' }));
  assert.equal((await told('learner', 'live.changed')).length, 1, 'another description is no news');

  // An hour ahead a reminder goes out, once.
  await move(c.id, 50, { createdAt: new Date(Date.now() - 86_400_000) });
  await until('the reminder', async () => (await told('learner', 'live.reminder')).length === 1);
  await sleep(1200);
  assert.equal((await told('learner', 'live.reminder')).length, 1);
  await move(c.id, 5);
  assert.deepEqual(await ok('learner', 'POST', join), { url: LINK });
  assert.equal((await call('teacher', 'PATCH', `/studio/live-classes/${c.id}`, wanted())).body.code, 'LIVE_STARTED');
  assert.ok((await ok('learner', 'GET', '/learning/live-classes')).some((x) => x.id === c.id));
  await move(c.id, -120);
  assert.equal((await call('learner', 'POST', join)).body.code, 'LIVE_ENDED');

  const recording = `/studio/live-classes/${c.id}/recording`;
  assert.equal((await call('teacher', 'PUT', recording, { url: 'https://evil.example/a.mp4' })).status, 400);
  assert.equal((await call('teacher', 'PUT', recording, { url: `/media/videos/${'a'.repeat(24)}/master.m3u8` })).status, 400, 'someone else’s or no video');
  await ok('teacher', 'PUT', recording, { url: 'https://youtu.be/dQw4w9WgXcQ' });
  assert.equal((await seen('learner', c.title)).recordingUrl, 'https://youtu.be/dQw4w9WgXcQ');
  await until('news of the recording', async () => (await told('learner', 'live.recording')).length === 1);
});

tc('API-LIVE-02', async () => {
  const title = 'Open evening';
  const c = named(await ok('teacher', 'POST', '/studio/live-classes', wanted({ kind: 'WEBINAR', title })), title);
  assert.equal((await api('GET', `/learning/courses/${SLUG}/live-classes`)).body.classes[0].title, title, 'visitors see it');
  assert.equal((await seen('guest', title)).mine, false);
  await move(c.id, 5);
  const join = `/learning/live-classes/${c.id}/join`;
  assert.equal((await call('guest', 'POST', join)).status, 403, 'no place yet');
  await ok('guest', 'PUT', `/learning/live-classes/${c.id}/place`);
  await ok('guest', 'PUT', `/learning/live-classes/${c.id}/place`);
  assert.deepEqual(await ok('guest', 'POST', join), { url: LINK });
  assert.deepEqual(await ok('learner', 'POST', join), { url: LINK }, 'learners of the course have a place');
  assert.equal(named(await ok('teacher', 'GET', '/studio/live-classes'), title).people, 1);
  await ok('guest', 'DELETE', `/learning/live-classes/${c.id}/place`);
  assert.equal((await call('guest', 'POST', join)).status, 403);
  await ok('guest', 'PUT', `/learning/live-classes/${c.id}/place`);
  await ok('teacher', 'POST', `/studio/live-classes/${c.id}/cancel`);
  await until('news for the guest', async () => (await told('guest', 'live.canceled')).length === 1);
  assert.equal((await call('guest', 'POST', join)).body.code, 'LIVE_CANCELED');
  assert.equal((await seen('guest', title)).state, 'CANCELED');
  assert.equal((await call('stranger', 'PUT', `/learning/live-classes/${c.id}/place`)).status, 409);
});

tc('API-LIVE-03', async () => {
  const make = (title, over = {}) => there('teacher', 'POST', '/studio/live-classes', wanted({ title, provider: 'ZOOM', meetingUrl: null, startsAt: inMinutes(7 * 24 * 60), ...over }));
  const first = named((await make('With Zoom one')).body, 'With Zoom one');
  const made = zoom.calls.find((k) => k.path.includes('/meetings'));
  assert.equal(made.path, '/users/one%40qademy.test/meetings');
  assert.equal(made.auth, 'Bearer tb-token');
  assert.equal(made.body.topic, 'With Zoom one');
  assert.equal(made.body.settings.auto_recording, 'cloud');
  assert.equal((await make('With Zoom two', { startsAt: inMinutes(7 * 24 * 60 + 30) })).status, 201);
  assert.match(zoom.calls.at(-1).path, /two%40/, 'the other host, as the first is busy');
  assert.equal((await make('With Zoom three')).body.code, 'ZOOM_BUSY');
  assert.equal((await make('With Zoom later', { startsAt: inMinutes(7 * 24 * 60 + 200) })).status, 201);
  assert.equal((await there('teacher', 'POST', `/studio/live-classes/${first.id}/start`)).body.url, 'https://us02web.zoom.us/s/85?zak=host');
  zoom.fail = true;
  assert.equal((await make('Broken', { startsAt: inMinutes(9 * 24 * 60) })).status, 502);
  assert.equal((await there('teacher', 'PATCH', `/studio/live-classes/${first.id}`, wanted({ title: 'Not at Zoom', startsAt: first.startsAt }))).status, 502);
  zoom.fail = false;
  const after = await ok('teacher', 'GET', '/studio/live-classes');
  assert.ok(!named(after, 'Broken') && named(after, 'With Zoom one'), 'nothing is kept that Zoom doesn’t have');
  await there('teacher', 'PATCH', `/studio/live-classes/${first.id}`, wanted({ title: 'With Zoom new', startsAt: first.startsAt }));
  assert.deepEqual([zoom.calls.at(-1).method, zoom.calls.at(-1).body.topic], ['PATCH', 'With Zoom new']);

  const { meetingId } = await prisma.liveClass.findUnique({ where: { id: first.id } });
  await move(first.id, -120);
  const hook = (body, key = SECRET) => {
    const text = JSON.stringify(body);
    const at = String(Math.floor(Date.now() / 1000));
    return there(null, 'POST', '/webhooks/zoom', text, { 'x-zm-request-timestamp': at, 'x-zm-signature': `v0=${createHmac('sha256', key).update(`v0:${at}:${text}`).digest('hex')}` });
  };
  const event = { event: 'recording.completed', download_token: 'tb-download', payload: { object: { id: Number(meetingId), recording_files: [{ file_type: 'MP4', recording_type: 'active_speaker', status: 'completed', download_url: `${zoom.url}/rec/1`, file_size: 10 }] } } };
  assert.equal((await hook(event, 'wrong')).status, 400);
  assert.equal((await seen('learner', 'With Zoom new')).recordingUrl, null);
  assert.equal((await hook({ event: 'endpoint.url_validation', payload: { plainToken: 'abc' } })).body.encryptedToken, createHmac('sha256', SECRET).update('abc').digest('hex'));
  assert.equal((await hook(event)).status, 200);
  assert.equal((await hook(event)).status, 200, 'sent again');
  const redis = new IORedis(REDIS, { maxRetriesPerRequest: null });
  const queue = new Queue('live-recording', { connection: redis });
  try {
    const jobs = await queue.getJobs(['waiting', 'delayed']);
    assert.equal(jobs.length, 1, 'fetched once');
    if (!hasFfmpeg) return;
    process.env.ZOOM_API_URL = zoom.url;
    const require = createRequire(import.meta.url);
    const { fetchRecording, fromZoom } = require('../../apps/worker/dist/jobs/live-recording.js');
    const { transcodeVideo } = require('../../apps/worker/dist/jobs/video-transcode.js');
    assert.ok(fromZoom('https://us02web.zoom.us/rec/x') && !fromZoom('https://zoom.us.evil.example/x') && !fromZoom('http://169.254.169.254/'));
    await fetchRecording(jobs[0].data, (job) => transcodeVideo(job, async () => {}), true);
    const { recordingUrl } = await seen('learner', 'With Zoom new');
    assert.match(recordingUrl, /^\/media\/videos\/[a-f0-9]{24}\/master\.m3u8$/);
    const { url } = await ok('learner', 'GET', `/learning/live-classes/${first.id}/recording`);
    assert.equal((await fetch(`${API}${url}`)).status, 200, 'it plays at a signed address');
    assert.equal((await call('stranger', 'GET', `/learning/live-classes/${first.id}/recording`)).status, 404);
  } finally {
    delete process.env.ZOOM_API_URL;
    await queue.obliterate({ force: true });
    await queue.close();
    redis.disconnect();
  }
});

tc('UI-173', async () => {
  const j = await journey('UI-173', { session: s.teacher });
  const { page: p } = j;
  p.setDefaultTimeout(12_000);
  try {
    await j.go('/instructor/live');
    await p.getByRole('button', { name: 'Schedule a live class' }).click();
    const form = p.getByRole('form', { name: 'Schedule a live class' });
    await form.getByRole('combobox', { name: 'Course' }).selectOption(SLUG);
    await form.getByRole('radio', { name: /^Webinar/ }).check();
    await form.getByRole('button', { name: 'Schedule it' }).click();
    await form.getByText('Give it a title of 5 to 120 characters.').waitFor();
    await form.getByLabel('Title', { exact: true }).fill('Webinar in the browser');
    await form.getByLabel('Starts', { exact: true }).fill(pickerTime(new Date(Date.now() + 26 * 3_600_000), 'Asia/Kolkata'));
    await form.getByLabel('Meeting link').fill(LINK);
    await j.step('Scheduling a webinar');
    let found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await form.getByRole('button', { name: 'Schedule it' }).click();
    await p.getByText('Scheduled. The learners are being told.').waitFor();
    const item = p.getByRole('listitem').filter({ has: p.getByRole('heading', { name: 'Webinar in the browser' }) });
    await item.getByRole('button', { name: /^Change/ }).click();
    await p.getByRole('form', { name: /^Change/ }).getByLabel('Minutes').fill('45');
    await p.getByRole('button', { name: 'Save', exact: true }).click();
    await item.getByText('45 min').waitFor();
    await j.step('The instructor’s live classes');
    found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
  } finally {
    await j.close();
  }
});

tc('UI-174', async () => {
  const j = await journey('UI-174', { session: s.stranger });
  const { page: p } = j;
  p.setDefaultTimeout(12_000);
  await p.context().route('https://meet.google.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>The meeting</h1>' }));
  const { id } = await prisma.liveClass.findFirstOrThrow({ where: { title: 'Webinar in the browser' } });
  try {
    await j.go(`/courses/${SLUG}`);
    await p.getByRole('link', { name: 'Webinar in the browser' }).click();
    await p.getByRole('button', { name: /^Take a place/ }).click();
    await p.getByText('You can go in from 10 minutes before it starts.').waitFor();
    await j.step('A place in the webinar');
    await move(id, 5);
    await p.reload({ waitUntil: 'load' });
    const [meeting] = await Promise.all([p.context().waitForEvent('page'), p.getByRole('button', { name: /^Go in/ }).click()]);
    await meeting.getByRole('heading', { name: 'The meeting' }).waitFor();
    await meeting.close();
    await j.step('Open: learners go in');
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.go('/my-learning');
    await p.getByRole('link', { name: 'Webinar in the browser' }).waitFor();
  } finally {
    await j.close();
  }
});
