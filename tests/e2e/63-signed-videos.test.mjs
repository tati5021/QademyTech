/**
 * Signed, expiring addresses of uploaded videos (NFR-002, FR-LRN-001): suite API-SIG and UI-123. A course with an uploaded
 * video on its free page, another on its second page and an uploaded promo video. The streams are made here with ffmpeg,
 * straight into the uploads folder as the worker leaves them; without ffmpeg these tests are skipped.
 *
 * Uses the seeded test instructor and moderator. The courses are named tb-sig-…; everything is removed afterwards.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { SESSION_COOKIE, uploadedVideoUrl } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { ALL_OK, API, api, assertStackUp, cleanUp, createAccount, login, prisma, sleep, WEB } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const UPLOADS_DIR = resolve(process.env.UPLOADS_DIR || fileURLToPath(new URL('../../apps/api/uploads', import.meta.url)));
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const hasFfmpeg = spawnSync(FFMPEG, ['-hide_banner', '-version'], { stdio: 'ignore' }).status === 0;
const skip = !hasFfmpeg ? 'ffmpeg is not installed (set FFMPEG_PATH): the videos cannot be made' : !COURSES_DIR ? 'COURSES_DIR is not set, so a course cannot be published' : false;

const SLUG = 'tb-sig-course';
const SECONDS = 60;
const rid = () => randomBytes(6).toString('hex');
const s = {};
const videos = Object.fromEntries(['free', 'paid', 'promo', 'unused'].map((k) => [k, randomBytes(12).toString('hex')]));
const pages = { free: rid(), paid: rid() };
let draftId, sub;
const call = (who, method, path, body) => api(method, path, { session: s[who], body });

const get = async (url, who) => {
  const res = await fetch(url, { headers: s[who] ? { cookie: `${SESSION_COOKIE}=${encodeURIComponent(s[who])}` } : {} });
  return { status: res.status, headers: res.headers, text: await res.text() };
};
/** What the player asks for: a video's address, as this person. */
const addressAs = async (who, id, player = `${WEB}/learn-player/${SLUG}`) => {
  const r = await get(`${player}/videos/${id}`, who);
  return { status: r.status, headers: r.headers, ...(r.status === 200 ? JSON.parse(r.text) : {}) };
};

async function removeTestData() {
  const where = { slug: { startsWith: 'tb-sig' } };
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
  rmSync(join(COURSES_DIR, 'tb-sig-topic'), { recursive: true, force: true });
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

before(async () => {
  await assertStackUp();
  if (skip) return;
  await removeTestData();
  for (const [who, account] of [['teacher', TEST_INSTRUCTOR], ['mod', TEST_MODERATOR]]) {
    const res = await login(account.email, account.password);
    assert.equal(res.status, 200, `log in as ${account.email}`);
    s[who] = res.session.value;
  }
  s.learner = (await createAccount('sig-in')).session;
  s.other = (await createAccount('sig-out')).session;
  const top = await prisma.category.create({ data: { name: 'Tb Sig Topic', slug: 'tb-sig-topic' } });
  sub = await prisma.category.create({ data: { name: 'Tb Sig Videos', slug: 'tb-sig-videos', parentId: top.id } });

  const created = await call('teacher', 'POST', '/studio/drafts', { title: 'TB Signed Videos' });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  draftId = created.body.id;
  await prisma.courseDraft.update({ where: { id: draftId }, data: { slug: SLUG } });
  const { id: ownerId } = await prisma.user.findUniqueOrThrow({ where: { email: TEST_INSTRUCTOR.email } });
  for (const id of Object.values(videos)) {
    await prisma.videoAsset.create({ data: { id, ownerId, draftId, originalName: 'lesson.mp4', sizeBytes: 10, receivedBytes: 10, status: 'READY', progress: 100, durationSeconds: SECONDS, renditions: [360], readyAt: new Date() } });
    makeStream(id);
  }
  const saved = await call('teacher', 'PUT', `/studio/drafts/${draftId}`, {
    details: {
      slug: SLUG, title: 'TB Signed Videos', subtitle: 'A course with uploaded videos.', description: 'A course made by the tests, with two uploaded lesson videos and a promo video.',
      level: 'BEGINNER', outcomes: ['Watch the videos'], requirements: [], priceMinor: 0, codeLanguage: 'NONE', previewPages: 1, categoryId: sub.id, promoVideoUrl: uploadedVideoUrl(videos.promo),
    },
    content: {
      modules: [{ id: rid(), title: 'Module 1', lessons: [{ id: rid(), title: 'Lesson 1', pages: [
        { id: pages.free, title: 'Free video', kind: 'text', markdown: 'Watch this.', videoUrl: uploadedVideoUrl(videos.free) },
        { id: pages.paid, title: 'Second video', kind: 'text', markdown: 'And this.', videoUrl: uploadedVideoUrl(videos.paid) },
      ] }] }],
    },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  const sent = await call('teacher', 'POST', `/studio/drafts/${draftId}/submit`);
  assert.equal(sent.status, 200, JSON.stringify(sent.body));
  const approved = await call('mod', 'POST', `/admin/review/drafts/${draftId}/approve`, { checklist: ALL_OK, categoryId: sub.id });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  assert.equal((await call('learner', 'POST', '/learning/enrollments', { slug: SLUG })).status, 200);
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  if (!skip) await removeTestData();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-SIG-01', async () => {
  // The address a page keeps plays nothing, for anyone.
  for (const who of [undefined, 'learner', 'teacher']) for (const base of [WEB, API]) assert.equal((await get(`${base}${uploadedVideoUrl(videos.free)}`, who)).status, 404);

  const signed = await addressAs('learner', videos.free);
  assert.equal(signed.status, 200);
  assert.match(signed.headers.get('cache-control'), /no-store/);
  assert.ok(signed.expiresInSeconds > 3590 && signed.expiresInSeconds <= 7200, `${signed.expiresInSeconds} s`);
  const folder = signed.url.replace(/master\.m3u8$/, '');
  const master = await get(`${WEB}${signed.url}`);
  assert.equal(master.status, 200);
  assert.match(master.headers.get('content-type'), /mpegurl/i);
  // The playlists name their files relative to themselves, so the signature carries over.
  const playlist = await get(`${WEB}${folder}${/^360p\.m3u8$/m.exec(master.text)[0]}`);
  const piece = await get(`${WEB}${folder}${/^360p_\d{5}\.ts$/m.exec(playlist.text)[0]}`);
  assert.deepEqual([piece.status, piece.headers.get('content-type')], [200, 'video/mp2t']);
  const kept = Number(/^public, max-age=(\d+)$/.exec(piece.headers.get('cache-control'))?.[1]);
  assert.ok(kept > 0 && kept <= signed.expiresInSeconds, 'kept no longer than the address works');

  // Expired, for another video, or changed.
  const { signedVideo } = await import('../../apps/api/dist/modules/media/video-address.js');
  assert.equal(signedVideo(videos.free).url.split('/')[4].length, signed.url.split('/')[4].length);
  const expired = signedVideo(videos.free, Date.now() - 2 * 3_600_000).url;
  for (const url of [expired, expired.replace('master.m3u8', '360p_00000.ts'), signed.url.replace(videos.free, videos.paid), signed.url.replace(/.(?=\/master)/, (c) => (c === 'A' ? 'E' : 'A'))]) {
    const r = await get(`${WEB}${url}`, 'learner');
    assert.deepEqual([r.status, JSON.parse(r.text).code], [403, 'VIDEO_ADDRESS_EXPIRED'], url);
  }
  // Only a stream's own files.
  for (const file of ['source.mp4', '720p.txt', '..%2F..%2F..%2F.env']) assert.equal((await get(`${API}${folder}${file}`)).status, 404, file);
}, { skip });

tc('API-SIG-02', async () => {
  const statuses = async (who) => Promise.all(['free', 'paid', 'promo', 'unused'].map(async (k) => (await addressAs(who, videos[k])).status));
  assert.deepEqual(await statuses(undefined), [200, 404, 404, 404], 'a guest: the free page only');
  assert.deepEqual(await statuses('other'), [200, 404, 404, 404], 'signed in, not enrolled');
  assert.deepEqual(await statuses('learner'), [200, 200, 404, 404], 'enrolled: every page of this course');
  assert.equal((await addressAs('learner', 'not-an-id')).status, 404);
  assert.equal((await addressAs('learner', videos.free, `${WEB}/learn-player/tb-sig-none`)).status, 404);
  // The page itself has only the plain address, and nothing a browser would try to load.
  const js = (await get(`${WEB}/learn-player/${SLUG}/content.js`, 'learner')).text;
  assert.ok(js.includes(uploadedVideoUrl(videos.paid)));
  assert.doesNotMatch(js, /<source src=\\"\/media\/videos\//);
  assert.doesNotMatch((await get(`${WEB}/learn-player/${SLUG}/content.js`)).text, new RegExp(videos.paid), 'a guest never sees the other video’s id');
  // Enrolment ended, as after a refund: no more addresses.
  const { id: userId } = (await call('learner', 'GET', '/auth/me')).body.user;
  const course = await prisma.course.findUniqueOrThrow({ where: { slug: SLUG } });
  const kept = await prisma.enrollment.findFirstOrThrow({ where: { userId, courseId: course.id } });
  await prisma.enrollment.delete({ where: { id: kept.id } });
  assert.equal((await addressAs('learner', videos.paid)).status, 404);
  assert.equal((await call('learner', 'POST', '/learning/enrollments', { slug: SLUG })).status, 200);
}, { skip });

tc('API-SIG-03', async () => {
  // Anyone may watch the promo video of a published course.
  const promo = await api('GET', `/catalog/courses/${SLUG}/promo-video`);
  assert.equal(promo.status, 200);
  assert.ok(promo.body.url.startsWith(`/media/videos/${videos.promo}/`));
  assert.equal((await get(`${WEB}${promo.body.url}`)).status, 200);
  assert.equal((await api('GET', '/catalog/courses/tb-sig-none/promo-video')).status, 404);

  // A draft's videos: for its author and a reviewer, in the preview and beside the promo video's field.
  const draft = await call('teacher', 'POST', '/studio/drafts', { title: 'TB Sig Draft' });
  await prisma.courseDraft.update({ where: { id: draft.body.id }, data: { slug: 'tb-sig-draft' } });
  const own = (who, id = draftId, video = videos.unused) => call(who, 'GET', `/studio/drafts/${id}/videos/${video}/address`);
  for (const who of ['teacher', 'mod']) {
    assert.equal((await own(who)).status, 200, who);
    assert.equal((await addressAs(who, videos.paid, `${WEB}/course-preview/${draftId}`)).status, 200, who);
  }
  for (const who of ['learner', 'other']) {
    assert.ok([403, 404].includes((await own(who)).status), who);
    assert.ok([403, 404].includes((await addressAs(who, videos.paid, `${WEB}/course-preview/${draftId}`)).status), who);
  }
  assert.equal((await own('nobody')).status, 401);
  assert.equal((await own('teacher', draftId, 'f'.repeat(24))).status, 404);

  // Writing the address of someone else's video in a draft doesn't open it.
  const { id: someone } = (await call('other', 'GET', '/auth/me')).body.user;
  const theirs = randomBytes(12).toString('hex');
  await prisma.videoAsset.create({ data: { id: theirs, ownerId: someone, originalName: 'theirs.mp4', sizeBytes: 10, receivedBytes: 10, status: 'READY', progress: 100, durationSeconds: 5, renditions: [360], readyAt: new Date() } });
  try {
    const content = { modules: [{ id: rid(), title: 'M', lessons: [{ id: rid(), title: 'L', pages: [{ id: rid(), title: 'P', kind: 'text', markdown: 'x', videoUrl: uploadedVideoUrl(theirs) }] }] }] };
    await prisma.courseDraft.update({ where: { id: draft.body.id }, data: { content } });
    assert.equal((await own('teacher', draft.body.id, theirs)).status, 404);
    assert.equal((await addressAs('teacher', theirs, `${WEB}/course-preview/${draft.body.id}`)).status, 404);
  } finally {
    await prisma.videoAsset.delete({ where: { id: theirs } });
  }
}, { skip });

const playsPast = async (video, seconds) => {
  for (let i = 0; i < 75; i++) {
    if ((await video.evaluate((v) => v.currentTime)) > seconds) return true;
    await sleep(200);
  }
  return false;
};

tc('UI-123', async () => {
  const j = await journey('UI-123', { session: s.learner });
  try {
    const { page } = j;
    // The first address counts as ended right after the first playlist, as it would after an hour or two. (The clip is
    // small enough to load whole within a second, so nothing later than that would need a new address.)
    let asked = 0;
    await page.route(`**/learn-player/${SLUG}/videos/*`, async (route) => {
      const res = await route.fetch();
      const body = await res.json();
      asked += 1;
      await route.fulfill({ response: res, json: asked === 1 ? { ...body, expiresInSeconds: 60 } : body });
    });
    const loads = [];
    page.on('response', (r) => r.url().includes('/media/videos/') && loads.push([r.status(), new URL(r.url()).pathname]));
    await j.go(`/learn/${SLUG}?page=${pages.paid}`);
    let frame;
    for (let i = 0; i < 100 && !frame; i++, await sleep(100)) frame = page.frames().find((f) => f.url().includes(`/learn-player/${SLUG}/`));
    const fig = frame.locator('figure.qv[data-player="qademy"]');
    await fig.waitFor();
    const video = fig.locator('video');
    await fig.locator('.qv-play').click();
    assert.ok(await playsPast(video, 1), 'the video plays');
    await j.step('An enrolled learner opens a lesson and plays its uploaded video');

    await video.evaluate((v) => (v.currentTime = 50));
    assert.ok(await playsPast(video, 51), 'and plays on');
    assert.ok(asked >= 2, `a new address was asked for (${asked})`);
    await j.step('The address ends while they watch: the player asks for a new one, and the video plays on');
    assert.ok(loads.length >= 4, 'the pieces were loaded');
    for (const [status, path] of loads) {
      assert.ok(status < 400, `${status} ${path}`);
      assert.match(path, /^\/media\/videos\/[a-f0-9]{24}\/[0-9a-z]+-[\w-]{43}\//, 'only signed addresses are loaded');
    }
    // The place is kept under the video's own name, not the address of the day.
    await video.evaluate((v) => v.pause());
    await sleep(1000);
    const state = (await call('learner', 'GET', `/learning/courses/${SLUG}/state`)).body;
    assert.equal(state.watched[pages.paid].video, uploadedVideoUrl(videos.paid));
    assert.ok(state.videoPositions[pages.paid] !== undefined, 'the place is kept');

    // A visitor plays the promo video.
    await page.context().clearCookies();
    await j.go(`/courses/${SLUG}`);
    await settle(page);
    await page.getByRole('button', { name: 'Watch the promo video of TB Signed Videos' }).click();
    assert.ok(await playsPast(page.getByRole('dialog').locator('video'), 0.5), 'the promo video plays');
    await j.step('A visitor who is not signed in plays the uploaded promo video on the course page');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
}, { skip });
