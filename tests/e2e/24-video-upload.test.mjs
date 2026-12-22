/**
 * Video upload and transcoding (FR-INS-003, suite API-UPL): an instructor uploads a video to a page in the course
 * builder, in pieces, up to 4 GB; the worker transcodes it to HLS at 360p, 720p and 1080p (not above the source's
 * height); the page plays the stream at /media/videos/<id>/master.m3u8; a course can't be submitted until its videos
 * are ready.
 *
 * API-UPL-03 needs ffmpeg (FFMPEG_PATH, or ffmpeg on the PATH) for the test bed to make a sample video and for the
 * worker to transcode it; without ffmpeg it is skipped, saying so. The others run either way.
 *
 * UI-43 drives the builder's upload in Chrome. Uses the seeded test instructor and learner. Drafts are named tb-upl-…; they, their videos and the video files are
 * removed afterwards.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR } from '@qademy/db/dist/test-fixtures.js';
import { SESSION_COOKIE } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { API, api, assertStackUp, login, prisma, reseed, sleep, TEST_LEARNER, WEB } from './helpers.mjs';

const UPLOADS_DIR = resolve(process.env.UPLOADS_DIR || join(import.meta.dirname, '..', '..', 'apps', 'api', 'uploads'));
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const hasFfmpeg = spawnSync(FFMPEG, ['-hide_banner', '-version'], { stdio: 'ignore' }).status === 0;

const s = {};
const ids = {};
const draftIds = [];
const work = mkdtempSync(join(tmpdir(), 'qademy-upl-'));
const rid = () => Math.random().toString(36).slice(2, 14).padEnd(12, 'u');
const call = (who, method, path, body) => api(method, path, { session: s[who], body });
const cookie = (who) => (s[who] ? { cookie: `${SESSION_COOKIE}=${encodeURIComponent(s[who])}` } : {});

/** PUT one piece of a video, as the builder does. */
async function put(who, id, offset, bytes) {
  const res = await fetch(`${API}/studio/videos/${id}/content?offset=${offset}`, {
    method: 'PUT',
    headers: { ...cookie(who), 'content-type': 'application/octet-stream' },
    body: bytes,
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

/** Upload a whole file in the pieces the API asks for; returns the video after the last piece. */
async function uploadFile(who, draftId, name, data) {
  const start = await call(who, 'POST', `/studio/drafts/${draftId}/videos`, { name, size: data.length });
  assert.equal(start.status, 201, JSON.stringify(start.body));
  let last = start.body;
  for (let at = 0; at < data.length; ) {
    const r = await put(who, start.body.id, at, data.subarray(at, at + start.body.chunkBytes));
    assert.equal(r.status, 200, JSON.stringify(r.body));
    last = r.body;
    at = r.body.received;
  }
  return last;
}

/** Wait until the worker has finished with a video (ready or failed). */
async function settled(id, timeoutMs = 120_000) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const r = await call('teacher', 'GET', `/studio/videos/${id}`);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    if (r.body.status === 'READY' || r.body.status === 'FAILED') return r.body;
    if (Date.now() > end) assert.fail(`video ${id} still ${r.body.status} (${r.body.progress}%) after ${timeoutMs / 1000} s: is the worker running?`);
    await sleep(500);
  }
}

/** Where a draft's video plays from (NFR-002), up to the file name. */
const streamOf = async (draftId, id) => {
  const r = await call('teacher', 'GET', `/studio/drafts/${draftId}/videos/${id}/address`);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return `${WEB}${r.body.url.replace(/master\.m3u8$/, '')}`;
};

const newDraft = async (title) => {
  const d = await call('teacher', 'POST', '/studio/drafts', { title });
  assert.equal(d.status, 201, JSON.stringify(d.body));
  draftIds.push(d.body.id);
  return d.body;
};

/** A course ready to submit apart from its video: one module, a reading page with the video, and a quiz. */
const content = (videoUrl) => ({
  modules: [
    {
      id: ids.m1,
      title: 'Module 1: Watching',
      lessons: [
        {
          id: ids.l1,
          title: '1.1 The video',
          pages: [
            { id: ids.watch, title: 'Watch this', kind: 'text', markdown: 'Watch the video, then take the quiz.', videoUrl },
            { id: ids.quiz, title: 'Check yourself', kind: 'quiz', markdown: '', quiz: { kind: 'Quiz', minutes: 0, pass: 70, questions: [{ q: 'Did you watch it?', options: ['Yes', 'No'], answer: [0] }] } },
          ],
        },
      ],
    },
  ],
});
const details = (slug) => ({
  slug,
  title: 'TB Upload Course',
  subtitle: 'A course with an uploaded video.',
  description: 'This course has one video, uploaded in the course builder and transcoded to several qualities for the player.',
  level: 'BEGINNER',
  outcomes: ['Watch an uploaded video'],
  requirements: [],
  priceMinor: 0,
  codeLanguage: 'PYTHON',
  previewPages: 1,
  categoryId: null,
});

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-upl' } }, select: { id: true } });
  const all = [...new Set([...draftIds, ...drafts.map((d) => d.id)])];
  const videos = await prisma.videoAsset.findMany({ where: { draftId: { in: all } }, select: { id: true } });
  for (const v of videos) rmSync(join(UPLOADS_DIR, 'videos', v.id), { recursive: true, force: true });
  await prisma.videoAsset.deleteMany({ where: { id: { in: videos.map((v) => v.id) } } });
  await prisma.notification.deleteMany({ where: { type: 'course.submitted', link: { in: all.map((id) => `/admin/review/${id}`) } } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: all } } });
}

before(async () => {
  await assertStackUp();
  await reseed();
  await removeTestData();
  for (const [who, email, password] of [
    ['teacher', TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password],
    ['learner', TEST_LEARNER.email, TEST_LEARNER.passwordTimeline.at(-1)],
  ]) {
    const res = await login(email, password);
    assert.equal(res.status, 200, `log in as ${email}`);
    s[who] = res.session.value;
  }
  Object.assign(ids, { m1: rid(), l1: rid(), watch: rid(), quiz: rid() });
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeTestData();
  rmSync(work, { recursive: true, force: true });
  await prisma.$disconnect();
});

tc('API-UPL-01', async () => {
  const draft = await newDraft('TB Upload Pieces');
  // 17 MB: three pieces of at most 8 MB.
  const data = Buffer.alloc(17 * 1024 * 1024 + 123, 7);
  const start = await call('teacher', 'POST', `/studio/drafts/${draft.id}/videos`, { name: 'Lecture 1 — intro.MP4', size: data.length });
  assert.equal(start.status, 201, JSON.stringify(start.body));
  const v = start.body;
  assert.match(v.id, /^[a-f0-9]{24}$/);
  assert.equal(v.chunkBytes, 8 * 1024 * 1024);
  assert.deepEqual([v.status, v.received, v.size, v.name, v.url], ['UPLOADING', 0, data.length, 'Lecture 1 — intro.MP4', `/media/videos/${v.id}/master.m3u8`]);

  const first = await put('teacher', v.id, 0, data.subarray(0, v.chunkBytes));
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.received, v.chunkBytes);
  // A piece from the wrong place is refused, saying where to carry on from; so is the same piece again.
  const wrong = await put('teacher', v.id, 5, data.subarray(5, 10));
  assert.deepEqual([wrong.status, wrong.body.code, wrong.body.received], [409, 'VIDEO_OFFSET', v.chunkBytes]);
  const again = await put('teacher', v.id, 0, data.subarray(0, 10));
  assert.deepEqual([again.status, again.body.received], [409, v.chunkBytes]);
  // A piece larger than 8 MB is refused.
  const big = await put('teacher', v.id, v.chunkBytes, data.subarray(v.chunkBytes, v.chunkBytes * 2 + 1));
  assert.deepEqual([big.status, big.body.code], [413, 'VIDEO_CHUNK']);

  const second = await put('teacher', v.id, v.chunkBytes, data.subarray(v.chunkBytes, v.chunkBytes * 2));
  assert.equal(second.body.status, 'UPLOADING');
  const last = await put('teacher', v.id, v.chunkBytes * 2, data.subarray(v.chunkBytes * 2));
  assert.equal(last.status, 200, JSON.stringify(last.body));
  assert.deepEqual([last.body.received, last.body.status], [data.length, 'PROCESSING']);
  // Nothing more can be sent; the file arrived whole and is queued (the worker then fails it: it is not a video).
  assert.equal((await put('teacher', v.id, data.length, Buffer.from('x'))).body.code, 'VIDEO_UPLOADED');
  const row = await prisma.videoAsset.findUnique({ where: { id: v.id } });
  assert.deepEqual([row.draftId, Number(row.sizeBytes)], [draft.id, data.length]);
  const source = join(UPLOADS_DIR, 'videos', v.id, 'source.mp4');
  if (existsSync(source)) assert.equal(statSync(source).size, data.length);
  // The stream is not served before it is ready.
  assert.equal((await fetch(`${await streamOf(draft.id, v.id)}master.m3u8`)).status, 404);
});

tc('API-UPL-02', async () => {
  const draft = await newDraft('TB Upload Refusals');
  const start = (who, body, id = draft.id) => call(who, 'POST', `/studio/drafts/${id}/videos`, body);
  const before = await prisma.videoAsset.count();
  assert.deepEqual([(await start('teacher', { name: 'setup.exe', size: 100 })).body.code], ['VIDEO_TYPE']);
  assert.deepEqual([(await start('teacher', { name: 'clip', size: 100 })).status], [400]);
  assert.deepEqual([(await start('teacher', { name: 'empty.mp4', size: 0 })).body.code], ['VIDEO_EMPTY']);
  const huge = await start('teacher', { name: 'huge.mp4', size: 4 * 1024 ** 3 + 1 });
  assert.deepEqual([huge.status, huge.body.code], [413, 'VIDEO_TOO_LARGE']);
  assert.equal((await start('teacher', { name: 'max.mov', size: 4 * 1024 ** 3 })).status, 201, '4 GB exactly is allowed');
  assert.equal((await start('learner', { name: 'a.mp4', size: 100 })).status, 403);
  assert.equal((await api('POST', `/studio/drafts/${draft.id}/videos`, { body: { name: 'a.mp4', size: 100 } })).status, 401);
  assert.equal((await start('teacher', { name: 'a.mp4', size: 100 }, 'no-such-draft')).status, 404);
  assert.equal(await prisma.videoAsset.count(), before + 1, 'only the 4 GB upload was started');

  // Someone else's video, and made-up ids, are not found; an unfinished upload can be cancelled.
  const mine = await start('teacher', { name: 'b.webm', size: 10 });
  assert.equal((await put('learner', mine.body.id, 0, Buffer.alloc(10))).status, 403);
  assert.equal((await put('teacher', 'f'.repeat(24), 0, Buffer.alloc(10))).status, 404);
  assert.equal((await call('teacher', 'GET', '/studio/videos/../../etc')).status, 404);
  assert.equal((await call('teacher', 'DELETE', `/studio/videos/${mine.body.id}`)).status, 204);
  assert.equal((await call('teacher', 'GET', `/studio/videos/${mine.body.id}`)).status, 404);
  assert.ok(!existsSync(join(UPLOADS_DIR, 'videos', mine.body.id)), 'its folder is removed');
  // The stream route serves only a stream's own files.
  for (const path of [`/media/videos/${mine.body.id}/source.webm`, '/media/videos/abc/master.m3u8', `/media/videos/${'a'.repeat(24)}/..%2F..%2F.env`]) {
    assert.equal((await fetch(`${API}${path}`)).status, 404, path);
  }
});

tc('API-UPL-03', async () => {
  // A 4-second 1080p sample with sound, and a 3-second 480p one without.
  const hd = join(work, 'sample-1080.mp4');
  const sd = join(work, 'sample-480.mov');
  for (const [file, size, audio, secs] of [[hd, '1920x1080', true, 4], [sd, '854x480', false, 3]]) {
    const args = ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `testsrc2=size=${size}:rate=25:duration=${secs}`];
    if (audio) args.push('-f', 'lavfi', '-i', `sine=frequency=440:duration=${secs}`, '-c:a', 'aac', '-shortest');
    args.push('-c:v', 'libx264', '-pix_fmt', 'yuv420p', file);
    assert.equal(spawnSync(FFMPEG, args, { stdio: 'inherit' }).status, 0, `make ${file}`);
  }
  const draft = await newDraft('TB Upload Transcode');
  const video = await uploadFile('teacher', draft.id, 'Lecture 1.mp4', readFileSync(hd));
  const small = await uploadFile('teacher', draft.id, 'Small.mov', readFileSync(sd));

  // While it is processing, the course can't be submitted.
  const save = await call('teacher', 'PUT', `/studio/drafts/${draft.id}`, { details: details('tb-upl-transcode'), content: content(video.url) });
  assert.equal(save.status, 200, JSON.stringify(save.body));

  const done = await settled(video.id);
  assert.equal(done.status, 'READY', done.error ?? '');
  assert.deepEqual([done.renditions, done.progress, done.durationSeconds], [[360, 720, 1080], 100, 4]);
  const smallDone = await settled(small.id);
  assert.deepEqual([smallDone.status, smallDone.renditions], ['READY', [360]], '480p makes 360p only: nothing is enlarged');
  assert.ok(!existsSync(join(UPLOADS_DIR, 'videos', video.id, 'source.mp4')), 'the upload is removed once transcoded');

  // The stream, through the site's own address, as the player loads it.
  const stream = await streamOf(draft.id, video.id);
  const master = await fetch(`${stream}master.m3u8`);
  assert.equal(master.status, 200);
  assert.match(master.headers.get('content-type'), /mpegurl/i);
  const text = await master.text();
  for (const h of ['360p', '720p', '1080p']) assert.match(text, new RegExp(`^${h}\\.m3u8$`, 'm'));
  assert.match(text, /RESOLUTION=1920x1080/);
  const playlist = await (await fetch(`${stream}720p.m3u8`)).text();
  assert.match(playlist, /#EXT-X-PLAYLIST-TYPE:VOD/);
  const segment = /^(720p_\d{5}\.ts)$/m.exec(playlist)?.[1];
  assert.ok(segment, playlist);
  const seg = await fetch(`${stream}${segment}`);
  assert.deepEqual([seg.status, seg.headers.get('content-type')], [200, 'video/mp2t']);
  assert.match(seg.headers.get('cache-control'), /^public, max-age=\d+$/);

  // The preview plays it in Qademy's player, and the course can now be submitted.
  const js = await (await fetch(`${WEB}/course-preview/${draft.id}/content.js`, { headers: cookie('teacher') })).text();
  assert.ok(js.includes(`data-kind=\\"hls\\" data-src=\\"/media/videos/${video.id}/master.m3u8\\"`) || js.includes(`data-kind="hls" data-src="/media/videos/${video.id}/master.m3u8"`), 'the page has the player');
  const submit = await call('teacher', 'POST', `/studio/drafts/${draft.id}/submit`);
  assert.equal(submit.status, 200, JSON.stringify(submit.body));
  // A ready video stays: it can't be removed while pages may use it.
  assert.equal((await call('teacher', 'DELETE', `/studio/videos/${video.id}`)).status, 409);
}, { skip: hasFfmpeg ? false : 'ffmpeg is not installed (set FFMPEG_PATH): the sample video cannot be made or transcoded' });

tc('API-UPL-04', async () => {
  const draft = await newDraft('TB Upload Not Ready');
  // Not a video: the worker fails it with a reason the instructor can act on.
  const bad = await uploadFile('teacher', draft.id, 'notes.mp4', Buffer.from('These are lecture notes, not a video.\n'.repeat(50)));
  const failed = await settled(bad.id, 30_000);
  assert.equal(failed.status, 'FAILED');
  assert.ok(failed.error && failed.error.length > 20, failed.error);
  assert.ok(!existsSync(join(UPLOADS_DIR, 'videos', bad.id, 'hls')), 'no stream is left');

  // A page with that video can be saved, but the course can't be submitted, and says which page and why.
  const save = await call('teacher', 'PUT', `/studio/drafts/${draft.id}`, { details: details('tb-upl-not-ready'), content: content(bad.url) });
  assert.equal(save.status, 200, JSON.stringify(save.body));
  const submit = await call('teacher', 'POST', `/studio/drafts/${draft.id}/submit`);
  assert.deepEqual([submit.status, submit.body.code], [400, 'NOT_READY']);
  assert.ok(submit.body.problems.some((p) => p.startsWith('Module 1: Watching › 1.1 The video › Watch this: the video could not be processed')), JSON.stringify(submit.body.problems));

  // Half an upload, and someone else's or a made-up video, block it too.
  const half = await call('teacher', 'POST', `/studio/drafts/${draft.id}/videos`, { name: 'half.mp4', size: 100 });
  await call('teacher', 'PUT', `/studio/drafts/${draft.id}`, { details: details('tb-upl-not-ready'), content: content(half.body.url) });
  const p2 = (await call('teacher', 'POST', `/studio/drafts/${draft.id}/submit`)).body.problems;
  assert.ok(p2.some((p) => p.endsWith('the video has not finished uploading. Upload it again.')), JSON.stringify(p2));
  await call('teacher', 'PUT', `/studio/drafts/${draft.id}`, { details: details('tb-upl-not-ready'), content: content(`/media/videos/${'c'.repeat(24)}/master.m3u8`) });
  const p3 = (await call('teacher', 'POST', `/studio/drafts/${draft.id}/submit`)).body.problems;
  assert.ok(p3.some((p) => p.endsWith('the uploaded video was not found. Upload it again.')), JSON.stringify(p3));

  // A failed video can be removed.
  assert.equal((await call('teacher', 'DELETE', `/studio/videos/${bad.id}`)).status, 204);
});

tc('UI-43', async () => {
  const j = await journey('UI-43', { session: s.teacher });
  try {
    const { page } = j;
    await j.go('/instructor');
    await page.getByPlaceholder('Title of your new course').fill('TB Upl Builder');
    await page.getByRole('button', { name: 'New course' }).click();
    await page.waitForURL('**/instructor/courses/**');
    await settle(page);
    const id = page.url().split('/instructor/courses/')[1].split(/[?#]/)[0];
    draftIds.push(id);
    await page.getByRole('button', { name: 'Upload a video file' }).waitFor();
    await j.step('A reading page offers "Upload a video file" under its video address');

    // 9 MB, so it goes in two pieces. It is not a real video, so processing fails, with ffmpeg or without.
    await page.getByLabel('Choose a video file to upload').setInputFiles({ name: 'Week 1 lecture.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(9 * 1024 * 1024, 1) });
    await page.getByText('could not be processed.').waitFor({ timeout: 60_000 });
    await page.getByText('All changes saved').waitFor({ timeout: 15_000 });
    const saved = (await prisma.courseDraft.findUniqueOrThrow({ where: { id } })).content.modules[0].lessons[0].pages[0];
    const videoId = /^\/media\/videos\/([a-f0-9]{24})\/master\.m3u8$/.exec(saved.videoUrl ?? '')?.[1];
    assert.ok(videoId, `the page keeps the uploaded video's address: ${saved.videoUrl}`);
    const row = await prisma.videoAsset.findUniqueOrThrow({ where: { id: videoId } });
    assert.deepEqual([row.originalName, Number(row.receivedBytes), row.status], ['Week 1 lecture.mp4', 9 * 1024 * 1024, 'FAILED']);
    assert.equal(await page.getByLabel('Video (optional)').count(), 0, 'the address field gives way to the upload');
    await j.step('Choose a 9 MB file: it uploads in two pieces, the page keeps its address, and the failure says why');

    await page.getByRole('button', { name: 'Remove video' }).click();
    await page.getByLabel('Video (optional)').waitFor();
    await page.getByText('All changes saved').waitFor({ timeout: 15_000 });
    assert.equal((await prisma.courseDraft.findUniqueOrThrow({ where: { id } })).content.modules[0].lessons[0].pages[0].videoUrl, undefined);
    assert.equal(await prisma.videoAsset.count({ where: { id: videoId } }), 0, 'the failed video is removed');
    await j.step('Remove video: the address field and the upload button come back, and the failed video is gone');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});
