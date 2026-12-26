/**
 * The mobile app's side of the API (NFR-014, FR-LRN-012, FR-NOT-006) (API-APP-01 to 03, UI-169, UI-170).
 *
 * The seeded test instructor publishes a course (tb-app-course) with an uploaded video, whose stream is made here with
 * ffmpeg as the worker leaves it. The push service is a stand-in at EXPO_PUSH_URL, which must be on this computer: nothing
 * is sent to Expo. UI-170 shows the app itself in a browser, built from mobile/ (after npm install there); what only a phone
 * has, such as its files and its keychain, is replaced by the *.web.ts files. Everything is deleted afterwards.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { SESSION_COOKIE, uploadedVideoUrl } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence } from './browser.mjs';
import { ALL_OK, API, api, assertStackUp, cleanUp, createAccount, login, prisma, sleep, WEB } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const UPLOADS_DIR = resolve(process.env.UPLOADS_DIR || fileURLToPath(new URL('../../apps/api/uploads', import.meta.url)));
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const hasFfmpeg = spawnSync(FFMPEG, ['-hide_banner', '-version'], { stdio: 'ignore' }).status === 0;
const skip = !hasFfmpeg ? 'ffmpeg is not installed (set FFMPEG_PATH): the videos cannot be made' : !COURSES_DIR ? 'COURSES_DIR is not set, so a course cannot be published' : false;

const SLUG = 'tb-app-course';
const SECONDS = 40;
const rid = () => randomBytes(6).toString('hex');
const s = {};
const videos = Object.fromEntries(['lecture'].map((k) => [k, randomBytes(12).toString('hex')]));
const pages = { lecture: rid(), youtube: rid(), quiz: rid() };
let draftId, sub, subtitlesFile;
const call = (who, method, path, body) => api(method, path, { session: s[who], body });

async function removeTestData() {
  const where = { slug: { startsWith: 'tb-app' } };
  const drafts = (await prisma.courseDraft.findMany({ where, select: { id: true } })).map((d) => d.id);
  const courses = (await prisma.course.findMany({ where, select: { id: true } })).map((c) => c.id);
  const assets = (await prisma.videoAsset.findMany({ where: { draftId: { in: drafts } }, select: { id: true } })).map((v) => v.id);
  for (const id of assets) rmSync(join(UPLOADS_DIR, 'videos', id), { recursive: true, force: true });
  await prisma.videoAsset.deleteMany({ where: { id: { in: assets } } });
  await prisma.enrollment.deleteMany({ where: { courseId: { in: courses } } });
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...courses, ...drafts] } } });
  await prisma.notification.deleteMany({ where: { type: 'course.submitted', link: { in: drafts.map((id) => `/admin/review/${id}`) } } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: drafts } } });
  await prisma.course.deleteMany({ where: { id: { in: courses } } });
  await prisma.category.deleteMany({ where: { ...where, parentId: { not: null } } });
  await prisma.category.deleteMany({ where });
  rmSync(join(COURSES_DIR, 'tb-app-topic'), { recursive: true, force: true });
  for (const id of drafts) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
}

/** A stream as the worker leaves it: 360p in pieces of 5 seconds, and a master playlist. */
function makeStream(id) {
  const dir = join(UPLOADS_DIR, 'videos', id, 'hls');
  mkdirSync(dir, { recursive: true });
  const made = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `testsrc2=size=640x360:rate=10:duration=${SECONDS}`, '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-g', '50',
    '-f', 'hls', '-hls_time', '5', '-hls_playlist_type', 'vod', '-hls_segment_filename', join(dir, '360p_%05d.ts'), join(dir, '360p.m3u8')], { stdio: 'inherit' });
  assert.equal(made.status, 0, 'make the stream');
  writeFileSync(join(dir, 'master.m3u8'), '#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-STREAM-INF:BANDWIDTH=900000,RESOLUTION=640x360\n360p.m3u8\n');
}

/** As the app asks: with its session's token, not a cookie. */
const app = (token, method, path, body, headers = {}) => api(method, path, { body, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers } });
const secret = () => {
  const verifier = randomBytes(32).toString('base64url');
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
};
/** Sign the app in as this person; returns its token. */
async function appFor(who) {
  const { verifier, challenge } = secret();
  const { body } = await call(who, 'POST', '/app/authorize', { challenge });
  const res = await app(null, 'POST', '/app/token', { code: body.code, verifier });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.token;
}

/** The stand-in for Expo's push service: what it was sent, and what it answers for each phone. */
const pushUrl = process.env.EXPO_PUSH_URL ? new URL(process.env.EXPO_PUSH_URL) : null;
const noPush = pushUrl && ['localhost', '127.0.0.1'].includes(pushUrl.hostname) ? false : 'EXPO_PUSH_URL is not an address on this computer, so pushes would go to Expo';
const pushed = [];
const gone = new Set();
let pushService;

before(async () => {
  await assertStackUp();
  if (skip) return;
  await removeTestData();
  for (const [who, account] of [['teacher', TEST_INSTRUCTOR], ['mod', TEST_MODERATOR]]) {
    const res = await login(account.email, account.password);
    assert.equal(res.status, 200, `log in as ${account.email}`);
    s[who] = res.session.value;
  }
  s.learner = (await createAccount('app-in')).session;
  s.other = (await createAccount('app-out')).session;
  if (!noPush) {
    pushService = createServer((req, res) => {
      let text = '';
      req.on('data', (d) => (text += d));
      req.on('end', () => {
        const messages = JSON.parse(text);
        res.setHeader('content-type', 'application/json');
        if (!Array.isArray(messages)) return res.end(JSON.stringify({ data: {} }));
        pushed.push(...messages);
        res.end(JSON.stringify({ data: messages.map((m) => (gone.has(m.to) ? { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } } : { status: 'ok' })) }));
      });
    });
    await new Promise((done, failed) => pushService.once('error', failed).listen(Number(pushUrl.port || 80), done));
  }
  const top = await prisma.category.create({ data: { name: 'Tb App Topic', slug: 'tb-app-topic' } });
  sub = await prisma.category.create({ data: { name: 'Tb App Videos', slug: 'tb-app-videos', parentId: top.id } });
  const created = await call('teacher', 'POST', '/studio/drafts', { title: 'TB App Course' });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  draftId = created.body.id;
  const { id: ownerId } = await prisma.user.findUniqueOrThrow({ where: { email: TEST_INSTRUCTOR.email } });
  await prisma.videoAsset.create({ data: { id: videos.lecture, ownerId, draftId, originalName: 'lesson.mp4', sizeBytes: 10, receivedBytes: 10, status: 'READY', progress: 100, durationSeconds: SECONDS, renditions: [360], readyAt: new Date() } });
  makeStream(videos.lecture);
  const form = new FormData();
  form.append('file', new Blob(['WEBVTT\n\n00:01.000 --> 00:03.000\nHello from the lecture\n']), 'lesson.en.vtt');
  const subtitles = await (await fetch(`${API}/studio/drafts/${draftId}/subtitles`, { method: 'POST', body: form, headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(s.teacher)}` } })).json();
  subtitlesFile = subtitles.url.split('/').pop();
  const saved = await call('teacher', 'PUT', `/studio/drafts/${draftId}`, {
    details: { slug: SLUG, title: 'TB App Course', subtitle: 'A course for the app.', description: 'A course made by the tests, with a lecture that the mobile app keeps.', level: 'BEGINNER', outcomes: ['Watch on a train'], requirements: [], priceMinor: 0, codeLanguage: 'NONE', previewPages: 1, categoryId: sub.id },
    content: {
      modules: [{ id: rid(), title: 'Module 1', lessons: [{ id: rid(), title: 'Lesson 1', pages: [
        { id: pages.lecture, title: 'The lecture', kind: 'text', markdown: 'Read **this** too.', videoUrl: uploadedVideoUrl(videos.lecture), captions: [{ lang: 'en', label: 'English', url: subtitles.url }] },
        { id: pages.youtube, title: 'Elsewhere', kind: 'text', markdown: 'On YouTube.', videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
        { id: pages.quiz, title: 'Quiz', kind: 'quiz', markdown: '', quiz: { kind: 'Quiz', minutes: 0, pass: 50, intro: '', questions: [{ q: 'Ready?', options: ['Yes', 'No'], answer: [0] }] } },
      ] }] }],
    },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.equal((await call('teacher', 'POST', `/studio/drafts/${draftId}/submit`)).status, 200);
  const approved = await call('mod', 'POST', `/admin/review/drafts/${draftId}/approve`, { checklist: ALL_OK, categoryId: sub.id });
  assert.ok(approved.status < 300, JSON.stringify(approved.body));
  assert.ok((await call('learner', 'POST', '/learning/enrollments', { slug: SLUG })).status < 300);
});

after(async () => {
  saveEvidence();
  await closeBrowser();
  pushService?.close();
  if (!skip) await removeTestData();
  if (subtitlesFile) rmSync(join(UPLOADS_DIR, 'subtitles', subtitlesFile), { force: true });
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-APP-01', async () => {
  const { verifier, challenge } = secret();
  assert.equal((await api('POST', '/app/authorize', { body: { challenge } })).status, 401, 'signed out');
  for (const bad of [undefined, 'short', 'x'.repeat(200), 5]) assert.equal((await call('learner', 'POST', '/app/authorize', { challenge: bad })).status, 400);
  const { code } = (await call('learner', 'POST', '/app/authorize', { challenge })).body;
  const token = (given, v) => app(null, 'POST', '/app/token', { code: given, verifier: v });
  assert.equal((await token(code, secret().verifier)).status, 401, 'another app picked the code up');
  assert.equal((await token(`${code.slice(0, -2)}xx`, verifier)).status, 401, 'made up');
  assert.equal((await token(undefined, undefined)).status, 401);
  const signedIn = await token(code, verifier);
  assert.equal(signedIn.status, 200, JSON.stringify(signedIn.body));
  assert.equal((await token(code, verifier)).status, 401, 'a code works once');
  const mine = signedIn.body.token;
  assert.equal((await app(mine, 'GET', '/auth/me')).body.user.id, signedIn.body.user.id);
  assert.equal((await app('A'.repeat(43), 'GET', '/auth/me')).body.user, null);

  // A page inside the app.
  const enter = (c, to, agent = 'Mozilla/5.0 QademyApp/1.0') => fetch(`${WEB}/app/enter?${new URLSearchParams({ code: c, to })}`, { redirect: 'manual', headers: { 'user-agent': agent } });
  const pageCode = async () => (await app(mine, 'POST', '/app/page-code')).body.code;
  const first = await pageCode();
  assert.equal((await enter(first, '/my-learning', 'Mozilla/5.0 Chrome/140')).status, 403, 'a link sent to someone signs nobody in');
  const opened = await enter(first, `/learn/${SLUG}`);
  assert.deepEqual([opened.status, new URL(opened.headers.get('location'), WEB).href], [303, `${WEB}/learn/${SLUG}`]);
  assert.match(opened.headers.get('set-cookie') ?? '', /HttpOnly/i);
  assert.equal((await enter(first, '/my-learning')).status, 401, 'once');
  assert.equal((await enter(code, '/my-learning')).status, 401, 'a sign-in code is not a page code');
  for (const to of ['https://example.com', '//example.com', '/\\example.com', '']) assert.equal(new URL((await enter(await pageCode(), to)).headers.get('location'), WEB).href, `${WEB}/my-learning`, to);

  assert.equal((await app(mine, 'POST', '/auth/logout')).status, 200);
  assert.equal((await app(mine, 'GET', '/auth/me')).body.user, null, 'signed out');
}, { skip });

tc('API-APP-02', async () => {
  const token = await appFor('learner');
  const course = await app(token, 'GET', `/app/courses/${SLUG}`);
  assert.equal(course.status, 200, JSON.stringify(course.body));
  assert.deepEqual(course.body.modules[0].lessons[0].pages.map(({ id, title, kind, video, offline, completed }) => ({ id, title, kind, video, offline, completed })), [
    { id: pages.lecture, title: 'The lecture', kind: 'text', video: 'offline', offline: true, completed: false },
    { id: pages.youtube, title: 'Elsewhere', kind: 'text', video: 'online', offline: false, completed: false },
    { id: pages.quiz, title: 'Quiz', kind: 'quiz', video: null, offline: false, completed: false },
  ]);
  const at = (id) => `/app/courses/${SLUG}/pages/${id}`;
  const page = (await app(token, 'GET', at(pages.lecture))).body;
  assert.match(page.html, /Read <strong>this<\/strong> too/);
  assert.ok(!/<figure|<video|<source/.test(page.html), 'its text only');
  assert.deepEqual(page.captions.map((c) => [c.lang, c.label, c.vtt.includes('Hello from the lecture')]), [['en', 'English', true]]);
  for (const id of [pages.youtube, pages.quiz, 'nothing']) assert.equal((await app(token, 'GET', at(id))).status, 404, id);

  let video;
  for (const end = Date.now() + 30_000; ; await sleep(300)) {
    video = await app(token, 'GET', `${at(pages.lecture)}/video`);
    assert.equal(video.status, 200, JSON.stringify(video.body));
    if (video.body.status !== 'preparing') break;
    assert.ok(Date.now() < end, 'the worker makes the file');
  }
  assert.equal(video.body.status, 'ready');
  const url = `${WEB}${video.body.url}`;
  const half = Math.floor(video.body.bytes / 2);
  const part = async (range) => {
    const res = await fetch(url, { headers: { range } });
    assert.equal(res.status, 206);
    return Buffer.from(await res.arrayBuffer());
  };
  const file = Buffer.concat([await part(`bytes=0-${half - 1}`), await part(`bytes=${half}-`)]);
  assert.equal(file.length, video.body.bytes);
  const saved = join(UPLOADS_DIR, 'videos', videos.lecture, 'test.mp4');
  writeFileSync(saved, file);
  const probe = spawnSync(FFMPEG, ['-hide_banner', '-v', 'error', '-i', saved, '-f', 'null', '-'], { encoding: 'utf8' });
  assert.deepEqual([probe.status, probe.stderr.trim()], [0, ''], 'it plays from start to end');
  assert.match(spawnSync(FFMPEG, ['-hide_banner', '-i', saved], { encoding: 'utf8' }).stderr, /Duration: 00:00:40/);
  assert.ok(!existsSync(join(UPLOADS_DIR, 'videos', videos.lecture, 'offline.mp4.tmp')));

  assert.equal((await fetch(url.replace(/-[\w-]{8}/, '-AAAAAAAA'))).status, 403, 'a changed address');
  const other = await appFor('other');
  for (const [who, status] of [[other, 403], [null, 401]]) for (const path of [`/app/courses/${SLUG}`, at(pages.lecture), `${at(pages.lecture)}/video`]) assert.equal((await app(who, 'GET', path)).status, status, `${path}: ${status}`);
  assert.equal((await app(token, 'GET', '/app/courses/tb-app-none')).status, 404);
  // What was read without a connection is reported later through the player's own address.
  const done = await app(token, 'POST', `/learning/player/${SLUG}/progress`, { pageId: pages.lecture, complete: true });
  assert.equal(done.status, 200, JSON.stringify(done.body));
  assert.equal((await app(token, 'GET', `/app/courses/${SLUG}`)).body.modules[0].lessons[0].pages[0].completed, true);
}, { skip });

tc('API-APP-03', async () => {
  const token = await appFor('learner');
  const phone = 'ExponentPushToken[tb-app-phone-0001]';
  for (const bad of [{ token: 'x', platform: 'ios' }, { token: phone, platform: 'web' }, {}]) assert.equal((await app(token, 'POST', '/app/devices', bad)).status, 400);
  assert.equal((await app(null, 'POST', '/app/devices', { token: phone, platform: 'ios' })).status, 401);
  assert.equal((await app(token, 'POST', '/app/devices', { token: phone, platform: 'android' })).status, 204);

  const Q = `/learning/courses/${SLUG}/questions`;
  const question = await call('learner', 'POST', Q, { lectureId: pages.lecture, pageId: pages.lecture, title: 'Does it work on a train?', body: 'Without a connection, I mean.' });
  assert.ok(question.status < 300, JSON.stringify(question.body));
  const answer = async (body) => {
    const res = await call('teacher', 'POST', `${Q}/${question.body.id}/answers`, { body });
    assert.ok(res.status < 300, JSON.stringify(res.body));
  };
  const arrived = async (n) => {
    for (const end = Date.now() + 10_000; pushed.length < n && Date.now() < end; ) await sleep(100);
    return pushed.length;
  };
  const quiet = async (why) => {
    const n = pushed.length;
    await sleep(1500);
    assert.equal(pushed.length, n, why);
  };
  await answer('Yes, it does.');
  assert.equal(await arrived(1), 1);
  assert.equal(pushed[0].to, phone);
  assert.ok(pushed[0].title && pushed[0].data.link.startsWith('/'), JSON.stringify(pushed[0]));

  const choose = (on) => call('learner', 'PATCH', '/account/notifications', { topics: { 'qa-replies': { push: on } } });
  assert.equal((await choose(false)).body.topics.find((t) => t.key === 'qa-replies').channels.push, false);
  await answer('Tunnels too.');
  await quiet('turned off');
  await choose(true);

  gone.add(phone);
  await answer('And planes.');
  assert.equal(await arrived(2), 2);
  for (const end = Date.now() + 5000; (await prisma.pushDevice.count({ where: { token: phone } })) && Date.now() < end; ) await sleep(100);
  assert.equal(await prisma.pushDevice.count({ where: { token: phone } }), 0, 'the app was removed from the phone');
  gone.clear();

  await app(token, 'POST', '/app/devices', { token: phone, platform: 'android' });
  const other = await appFor('other');
  assert.equal((await app(other, 'POST', '/app/devices', { token: phone, platform: 'android' })).status, 204);
  await answer('Boats.');
  await quiet('the phone belongs to someone else now');
  assert.equal((await app(token, 'DELETE', '/app/devices', { token: phone })).status, 204);
  assert.equal(await prisma.pushDevice.count({ where: { token: phone } }), 1, 'nobody else can remove it');
  await app(token, 'POST', '/app/devices', { token: phone, platform: 'android' });
  await app(token, 'POST', '/auth/logout');
  assert.equal(await prisma.pushDevice.count({ where: { token: phone } }), 0, 'signing out ends it');
}, { skip: skip || noPush });

tc('UI-169', async () => {
  const { verifier, challenge } = secret();
  const address = `/app/sign-in?${new URLSearchParams({ challenge, state: 'state-1234', back: 'qademy://signed-in' })}`;
  const out = await journey('UI-169');
  try {
    await out.go(address);
    await out.step('The app’s sign-in page, signed out');
    const login = await out.page.getByRole('main').getByRole('link', { name: 'Log in' }).getAttribute('href');
    assert.equal(login, `/login?next=${encodeURIComponent(address)}`, 'back here after logging in');
    for (const wrong of ['/app/sign-in', address.replace('qademy%3A%2F%2Fsigned-in', 'https%3A%2F%2Fexample.com')]) {
      await out.go(wrong);
      await out.page.getByText('Open this page from the Qademy app on your phone').waitFor();
    }
  } finally {
    await out.close();
  }
  const j = await journey('UI-169', { session: s.learner });
  try {
    await j.go(address);
    const button = j.page.getByRole('button', { name: 'Continue in the app' });
    await button.waitFor();
    const found = await axeViolations(j.page);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('Signed in: continue in the app');
    // A computer has no Qademy app: the address the page goes to is read from the attempt.
    const session = await j.context.newCDPSession(j.page);
    await session.send('Page.enable');
    const back = new Promise((done) => session.on('Page.frameRequestedNavigation', (e) => e.url.startsWith('qademy:') && done(e.url)));
    await button.click();
    const params = new URL(await Promise.race([back, sleep(8000).then(() => assert.fail('nothing was handed to the app'))])).searchParams;
    assert.equal(params.get('state'), 'state-1234');
    const res = await app(null, 'POST', '/app/token', { code: params.get('code'), verifier });
    assert.equal(res.status, 200, 'the code signs the app in');
  } finally {
    await j.close();
  }
}, { skip });

const MOBILE = fileURLToPath(new URL('../../mobile', import.meta.url));
const noApp = existsSync(join(MOBILE, 'node_modules')) ? false : 'the mobile app is not installed (npm install in mobile/)';

tc('UI-170', async () => {
  const token = await appFor('learner');
  const { user } = (await app(token, 'GET', '/auth/me')).body;
  await prisma.lectureProgress.deleteMany({ where: { userId: user.id } }); // API-APP-02 completed the lecture
  const built = spawnSync(process.execPath, [join(MOBILE, 'node_modules/expo/bin/cli'), 'export', '--platform', 'web', '--output-dir', 'dist-web'], { cwd: MOBILE, encoding: 'utf8', env: { ...process.env, CI: '1', EXPO_NO_TELEMETRY: '1', EXPO_PUBLIC_SITE_URL: WEB, EXPO_PUBLIC_API_URL: API } });
  assert.equal(built.status, 0, built.stderr);
  const types = { '.js': 'text/javascript', '.html': 'text/html', '.png': 'image/png', '.ttf': 'font/ttf', '.ico': 'image/x-icon' };
  const server = createServer((req, res) => {
    const file = join(MOBILE, 'dist-web', decodeURIComponent(new URL(req.url, 'http://x').pathname));
    const found = extname(file) && existsSync(file) ? file : join(MOBILE, 'dist-web', 'index.html');
    res.setHeader('content-type', types[extname(found)] ?? 'application/octet-stream');
    res.end(readFileSync(found));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const home = `http://127.0.0.1:${server.address().port}`;
  const j = await journey('UI-170', { viewport: { width: 390, height: 844 } });
  const { page: p } = j;
  let offline = false;
  // A phone's app is no web page: its requests carry no Origin, and no browser rules apply to their answers.
  await p.route(`${API}/**`, async (route) => {
    if (offline) return route.abort('internetdisconnected');
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const { origin: _, referer: __, ...headers } = route.request().headers();
    const res = await fetch(route.request().url(), { method: route.request().method(), headers, body: route.request().postData() ?? undefined });
    await route.fulfill({ status: res.status, headers: { ...cors, 'content-type': res.headers.get('content-type') ?? '' }, body: Buffer.from(await res.arrayBuffer()) });
  });
  const clean = async (what) => {
    const found = await axeViolations(p);
    assert.deepEqual(found, [], `${what}: ${describeViolations(found)}`);
  };
  const tab = (name) => p.getByRole('tab', { name }).click();
  try {
    await p.goto(home);
    await p.getByRole('button', { name: 'Log in' }).waitFor();
    await clean('Welcome');
    await j.step('Before logging in');
    await p.evaluate(([t, u]) => (sessionStorage.setItem('qademy.session', t), sessionStorage.setItem('qademy.user', u)), [token, JSON.stringify({ id: user.id, name: user.name, email: user.email })]);
    await p.goto(home);
    await p.getByRole('button', { name: /TB App Course/ }).click();
    await p.getByRole('heading', { name: 'Lesson 1' }).waitFor();
    await p.getByRole('button', { name: /Quiz.*Needs a connection/ }).waitFor();
    assert.equal(await p.getByRole('button', { name: 'Download Quiz' }).count(), 0);
    await clean('A course');
    await j.step('A course');
    await p.getByRole('button', { name: 'Download The lecture' }).click();
    await p.getByRole('button', { name: 'Remove The lecture from this phone' }).waitFor({ timeout: 40_000 });
    await j.step('The lecture is on the phone');

    offline = true;
    await p.goBack();
    await tab('Downloads');
    await p.getByText('Open without a connection for 30 more days').waitFor();
    await clean('Downloads');
    await j.step('Downloads, without a connection');
    await p.getByRole('button', { name: /The lecture.*Downloaded/ }).click();
    await p.frameLocator('iframe').getByText('Read this too.').waitFor();
    await p.locator('video').evaluate((v) => new Promise((done) => ((v.onseeked = done), (v.currentTime = 2))));
    await p.getByText('Hello from the lecture').waitFor();
    await j.step('The lecture, without a connection');
    await p.getByRole('button', { name: 'Mark as complete' }).click();
    await p.getByText('Completed', { exact: true }).last().waitFor();
    const completed = async () => (await app(token, 'GET', `/app/courses/${SLUG}`)).body.modules[0].lessons[0].pages[0].completed;
    offline = false;
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    for (const end = Date.now() + 10_000; !(await completed()) && Date.now() < end; ) await sleep(300);
    assert.equal(await completed(), true, 'told to Qademy once connected');

    await p.goBack();
    await tab('Notifications');
    await p.getByText('Yes, it does.').first().waitFor();
    await clean('Notifications');
    await j.step('Notifications');
    await tab('Account');
    await p.getByRole('button', { name: 'हिन्दी' }).click();
    await p.getByRole('heading', { name: 'इस फ़ोन पर सूचनाएँ' }).waitFor();
    await clean('Account');
    await j.step('The account, in Hindi');
    await p.getByRole('button', { name: 'लॉग आउट करें' }).click();
    await p.getByText('आपके डाउनलोड किए लेक्चर इस फ़ोन से हट जाएँगे').waitFor();
    await p.getByRole('button', { name: 'लॉग आउट करें' }).click();
    await p.getByRole('button', { name: 'लॉग इन करें' }).waitFor();
    assert.equal((await app(token, 'GET', '/auth/me')).body.user, null, 'the session is over');
  } finally {
    await j.close();
    server.close();
  }
}, { skip: skip || noApp });
