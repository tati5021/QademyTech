/**
 * Qademy's video player (FR-LRN-001): suite API-VID, UI-27, UI-28, UI-60, and the place in each video (FR-LRN-002): API-VID-02, UI-61 and UI-62,
 * and completing a page at 90% watched or by hand (FR-LRN-003): API-VID-03, UI-63 and UI-64;
 * and the length of pages with a video (FR-LRN-004): API-VID-04.
 *
 * A course made here through the API has three pages: an HLS stream with 360p, 720p and 1080p and captions in
 * English and Hindi; a plain MP4 file; and a YouTube link, which keeps YouTube's own player. The videos are recorded
 * by Chrome (scripts/video-fixtures.mjs, no ffmpeg needed) into a folder in the system's temp directory, kept
 * between runs, and served from 127.0.0.1 with CORS like a CDN. Everything else made here is named tb-vid… and removed
 * afterwards.
 */
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { CAPTION_TEXT, makeVideoFixtures, serveFixtures } from '../scripts/video-fixtures.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, playerFrame, saveEvidence, settle } from './browser.mjs';
import { ALL_OK, API, api, assertStackUp, cleanUp, createAccount, login, prisma, WEB } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const FIXTURES = join(tmpdir(), 'qademy-test-videos');
const SLUG = 'tb-vid-player';
const YOUTUBE = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const rid = () => Math.random().toString(36).slice(2, 14).padEnd(12, 'v');

const s = {};
let server; // the fixture server
let files; // fixture file names
let learner;
let draftId;
const pages = { hls: rid(), mp4: rid(), youtube: rid() };
const call = (who, method, path, body) => api(method, path, { session: s[who], body });

const details = (sub) => ({
  slug: SLUG,
  title: 'TB Video Player',
  subtitle: 'Lessons with videos in every format.',
  description: 'A course made by the tests: an HLS stream with three qualities and captions, a plain MP4 file and a YouTube video.',
  level: 'BEGINNER',
  outcomes: ['Watch lesson videos'],
  requirements: [],
  priceMinor: 0,
  codeLanguage: 'NONE',
  previewPages: 1, // guests can watch the stream (UI-60)
  categoryId: sub,
});
const content = (base, over = {}) => ({
  modules: [
    {
      id: rid(),
      title: 'Videos',
      lessons: [
        {
          id: rid(),
          title: 'Watching',
          pages: [
            {
              id: pages.hls,
              title: 'A stream in three qualities',
              kind: 'text',
              markdown: 'The stream below has 360p, 720p and 1080p, and captions in English and Hindi.',
              videoUrl: `${base}/${files.master}`,
              captions: [
                { lang: 'en', label: 'English', url: `${base}/${files.captions}` },
                { lang: 'hi', label: 'हिन्दी', url: `${base}/${files.captionsHi}` },
              ],
              ...over,
            },
            { id: pages.mp4, title: 'A single file', kind: 'text', markdown: 'A plain MP4 file.', videoUrl: `${base}/${files.mp4}` },
            { id: pages.youtube, title: 'From YouTube', kind: 'text', markdown: 'YouTube keeps its own player.', videoUrl: YOUTUBE },
          ],
        },
      ],
    },
  ],
});

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-vid' } }, select: { id: true } });
  const courses = await prisma.course.findMany({ where: { slug: { startsWith: 'tb-vid' } }, select: { id: true } });
  const ids = courses.map((c) => c.id);
  await prisma.order.deleteMany({ where: { items: { some: { courseId: { in: ids } } } } });
  await prisma.enrollment.deleteMany({ where: { courseId: { in: ids } } });
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...ids, ...drafts.map((d) => d.id)] } } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: drafts.map((d) => d.id) } } });
  await prisma.course.deleteMany({ where: { id: { in: ids } } });
  await prisma.notification.deleteMany({ where: { type: { startsWith: 'course.' }, user: { email: { in: [TEST_INSTRUCTOR.email, TEST_MODERATOR.email] } } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-vid' }, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-vid' } } });
  if (COURSES_DIR) rmSync(join(COURSES_DIR, 'tb-vid-topic'), { recursive: true, force: true });
  if (PREVIEWS_DIR) for (const d of drafts) rmSync(join(PREVIEWS_DIR, d.id), { recursive: true, force: true });
}

before(async () => {
  await assertStackUp();
  await removeTestData();
  files = await makeVideoFixtures(FIXTURES);
  server = await serveFixtures(FIXTURES);
  for (const [who, email, password] of [
    ['teacher', TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password],
    ['mod', TEST_MODERATOR.email, TEST_MODERATOR.password],
  ]) {
    const res = await login(email, password);
    assert.equal(res.status, 200, `log in as ${email}`);
    s[who] = res.session.value;
  }
  learner = await createAccount('vid');
  s.learner = learner.session;
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await server?.close();
  await removeTestData();
  await cleanUp();
  await prisma.$disconnect();
});

const playerUrl = (file) => `${API}/learning/player/${SLUG}/${file}`;
const get = async (url, session) => {
  const res = await fetch(url, { headers: session ? { cookie: `qademy_session=${encodeURIComponent(session)}` } : {} });
  return { status: res.status, type: res.headers.get('content-type'), cache: res.headers.get('cache-control'), text: await res.text() };
};

tc('API-VID-01', async (t) => {
  if (!COURSES_DIR) return t.skip('COURSES_DIR is not set, so a course cannot be published');
  const top = await prisma.category.create({ data: { name: 'Tb Vid Topic', slug: 'tb-vid-topic' } });
  const sub = await prisma.category.create({ data: { name: 'Tb Vid Videos', slug: 'tb-vid-videos', parentId: top.id } });
  const draft = (await call('teacher', 'POST', '/studio/drafts', { title: 'TB Video Player' })).body;
  draftId = draft.id;
  const save = (c) => call('teacher', 'PUT', `/studio/drafts/${draft.id}`, { details: details(sub.id), content: c });

  // Addresses that are not a video, or not https, are refused when saving.
  for (const bad of ['http://videos.example.com/a.mp4', 'https://videos.example.com/a.mov', 'javascript:alert(1)//a.mp4', 'https://user:pw@videos.example.com/a.m3u8']) {
    const res = await save(content(server.base, { videoUrl: bad, captions: [] }));
    assert.equal(res.status, 400, `${bad} is refused`);
    assert.match(JSON.stringify(res.body), /YouTube or Vimeo link, or an https address/);
  }
  // A half-filled captions row saves (the builder saves as you type), but the course cannot be submitted with it.
  const half = await save(content(server.base, { captions: [{ lang: 'en', label: '', url: '' }] }));
  assert.equal(half.status, 200, JSON.stringify(half.body));
  const refused = await call('teacher', 'POST', `/studio/drafts/${draft.id}/submit`);
  assert.equal(refused.status, 400);
  assert.match(JSON.stringify(refused.body), /captions 1: the captions must be a \.vtt file/);
  // Captions on a YouTube page are refused at submit too: YouTube shows its own.
  await save({ ...content(server.base), modules: [{ ...content(server.base).modules[0], lessons: [{ id: rid(), title: 'L', pages: [{ id: rid(), title: 'Y', kind: 'text', markdown: 'x', videoUrl: YOUTUBE, captions: [{ lang: 'en', label: 'English', url: `${server.base}/${files.captions}` }] }] }] }] });
  assert.match(JSON.stringify((await call('teacher', 'POST', `/studio/drafts/${draft.id}/submit`)).body), /captions need a hosted video/);

  // The real course: saved, previewed, submitted and approved.
  assert.equal((await save(content(server.base))).status, 200);
  const preview = await get(`${API}/studio/drafts/${draft.id}/preview/index.html`, s.teacher);
  assert.equal(preview.status, 200);
  assert.match(preview.text, /<script src="js\/player\.js"><\/script>\s*<script src="qademy-video\.js"><\/script>/, 'the preview loads the video player after the course player');
  assert.equal((await get(`${API}/studio/drafts/${draft.id}/preview/qademy-video.js`, s.teacher)).status, 200);
  assert.equal((await call('teacher', 'POST', `/studio/drafts/${draft.id}/submit`)).status, 200);
  const approved = await call('mod', 'POST', `/admin/review/drafts/${draft.id}/approve`, { checklist: ALL_OK, categoryId: sub.id });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  assert.equal((await call('learner', 'POST', '/learning/enrollments', { slug: SLUG })).status, 200);

  // The published player loads the video player, and serves it and hls.js.
  const index = await get(playerUrl('index.html'), s.learner);
  assert.equal(index.status, 200);
  assert.match(index.text, /<script src="js\/player\.js"><\/script>\s*<script src="qademy-video\.js"><\/script>/);
  const script = await get(playerUrl('qademy-video.js'), s.learner);
  assert.equal(script.status, 200);
  assert.match(script.type, /javascript/);
  assert.match(script.text, /Qademy video player/);
  const hls = await get(playerUrl('qademy-hls.js'), s.learner);
  assert.equal(hls.status, 200);
  assert.match(hls.text, /Hls/);
  assert.match(hls.cache, /max-age/);
  assert.ok(hls.text.length > 100_000, 'the whole of hls.js');

  // The pages: the stream with both captions files; the file without CORS; YouTube embedded as before.
  const js = (await get(playerUrl('content.js'), s.learner)).text;
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  assert.match(js, new RegExp(`<figure class=\\\\"qv\\\\" data-kind=\\\\"hls\\\\" data-src=\\\\"${esc(`${server.base}/${files.master}`)}`));
  assert.match(js, /<track kind=\\"subtitles\\" src=\\"[^"\\]+en\.vtt\\" srclang=\\"en\\" label=\\"English\\" data-default>/);
  assert.match(js, /srclang=\\"hi\\" label=\\"हिन्दी\\"/);
  assert.match(js, new RegExp(`data-kind=\\\\"mp4\\\\" data-src=\\\\"${esc(`${server.base}/${files.mp4}`)}\\\\"[^>]*><video controls preload=\\\\"metadata\\\\" playsinline aria-label`), 'a plain file is not asked for with CORS');
  assert.match(js, /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
});

/** Open a page of the course in the player, as the learner; returns the player frame and the video figure. */
async function openPage(j, pageId) {
  await j.go(`/learn/${SLUG}?page=${pageId}`);
  const frame = await playerFrame(j.page);
  const fig = frame.locator('figure.qv[data-player="qademy"]');
  await fig.waitFor();
  return { frame, fig };
}
const videoState = (fig) =>
  fig.evaluate((f) => {
    const v = f.querySelector('video');
    const shown = Array.from(v.textTracks).find((t) => t.mode === 'showing');
    return {
      paused: v.paused,
      time: v.currentTime,
      duration: v.duration,
      rate: v.playbackRate,
      muted: v.muted,
      volume: v.volume,
      controls: v.hasAttribute('controls'),
      height: v.videoHeight,
      captions: shown ? shown.language : 'off',
      cue: shown && shown.activeCues && shown.activeCues[0] ? shown.activeCues[0].text : null,
      full: document.fullscreenElement === f,
      playing: f.dataset.playing || '',
      quality: f.dataset.quality || '',
      level: f.__hls ? f.__hls.currentLevel : null,
      auto: f.__hls ? f.__hls.autoLevelEnabled : null,
    };
  });
async function until(fig, check, what, ms = 15_000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    last = await videoState(fig);
    if (check(last)) return last;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`${what}: still ${JSON.stringify(last)}`);
}

tc('UI-27', async (t) => {
  if (!draftId) return t.skip('needs the course published by API-VID-01');
  const j = await journey('UI-27', { session: learner.session });
  try {
    const { frame, fig } = await openPage(j, pages.hls);
    await fig.locator('select.qv-quality:not([hidden])').waitFor(); // once hls.js has read the stream
    const st = await videoState(fig);
    assert.equal(st.controls, false, "Qademy's controls replace the browser's");
    const levels = await fig.locator('select.qv-quality option').allInnerTexts();
    assert.match(levels[0], /^Auto( \(\d+p\))?$/, 'Auto, with the quality it is playing');
    assert.deepEqual(levels.slice(1), ['1080p', '720p', '360p']);
    assert.deepEqual(await fig.locator('select.qv-captions option').allInnerTexts(), ['Captions off', 'English', 'हिन्दी']);
    assert.deepEqual(await fig.locator('select.qv-speed option').allInnerTexts(), ['0.5x', '0.75x', '1x', '1.25x', '1.5x', '1.75x', '2x']);
    const rows = await fig.locator('.qv-bar > :not(.qv-seek):not([hidden])').evaluateAll((els) => new Set(els.filter((e) => e.offsetParent).map((e) => Math.round((e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2) / 8))).size);
    assert.equal(rows, 1, 'the controls fit on one row under the seek bar');
    await j.step('Open a lesson with an HLS video: Qademy\'s player with speed, quality (Auto, 1080p, 720p, 360p), captions and full screen');

    // Play, then pause.
    await fig.locator('.qv-big').click();
    await until(fig, (x) => !x.paused && x.time > 1, 'playing');
    await j.step('Click play: the video plays, and the bar hides while the mouse rests');
    await fig.locator('.qv-play').click();
    const paused = await until(fig, (x) => x.paused, 'paused');
    assert.ok(paused.time > 1);

    // Quality: 1080p, then 360p, then Auto.
    // The test clip is 6 seconds long, so each switch starts from the beginning to see a frame of the new quality.
    const switchTo = async (h) => {
      await fig.locator('select.qv-quality').selectOption({ label: `${h}p` });
      await fig.evaluate((f) => {
        const v = f.querySelector('video');
        v.currentTime = 0;
        return v.play();
      });
      await until(fig, (x) => x.playing === `${h}p` && x.height === h, `switch to ${h}p`);
      await fig.evaluate((f) => f.querySelector('video').pause());
    };
    await switchTo(1080);
    await j.step('Choose 1080p: the stream switches to the 1080p picture');
    await switchTo(360);
    await fig.locator('select.qv-quality').selectOption('-1'); // Auto (its label names the quality it plays)
    assert.equal((await videoState(fig)).auto, true, 'Auto lets the player choose');

    // Speed: the menu and the < > keys, kept for the next video.
    await fig.locator('select.qv-speed').selectOption('2');
    assert.equal((await videoState(fig)).rate, 2);
    await fig.focus();
    await j.page.keyboard.press('<');
    assert.equal((await videoState(fig)).rate, 1.75, '< slows down one step');
    await fig.locator('select.qv-speed').selectOption('0.5');
    assert.equal((await videoState(fig)).rate, 0.5);
    await j.step('Speed: 2x from the menu, 1.75x with <, then 0.5x');

    // Captions: English, Hindi, and C to turn them off and on again.
    await fig.locator('select.qv-captions').selectOption({ label: 'English' });
    await fig.evaluate((f) => (f.querySelector('video').currentTime = 1));
    const en = await until(fig, (x) => x.captions === 'en' && x.cue === CAPTION_TEXT, 'English captions');
    assert.equal(en.cue, CAPTION_TEXT);
    await j.step(`Captions in English: "${CAPTION_TEXT}" over the picture`);
    await fig.locator('select.qv-captions').selectOption({ label: 'हिन्दी' });
    await until(fig, (x) => x.captions === 'hi' && x.cue, 'Hindi captions');
    await fig.focus();
    await j.page.keyboard.press('c');
    assert.equal((await videoState(fig)).captions, 'off', 'C turns captions off');
    await j.page.keyboard.press('c');
    assert.equal((await videoState(fig)).captions, 'hi', 'and C brings back the last language');

    // Seeking with the keyboard, and the volume.
    await j.page.keyboard.press('0');
    assert.equal(Math.round((await videoState(fig)).time), 0, '0 goes to the start');
    await j.page.keyboard.press('ArrowRight');
    await until(fig, (x) => Math.abs(x.time - 5) < 0.6, '→ skips 5 seconds');
    await j.page.keyboard.press('ArrowLeft');
    await until(fig, (x) => x.time < 0.6, '← goes back 5 seconds');
    await j.page.keyboard.press('5');
    await until(fig, (x) => Math.abs(x.time - x.duration / 2) < 0.6, '5 goes half way');
    await j.page.keyboard.press('m');
    assert.equal((await videoState(fig)).muted, true, 'M mutes');
    await j.page.keyboard.press('m');
    await j.page.keyboard.press('ArrowDown');
    assert.equal((await videoState(fig)).volume, 0.9, '↓ lowers the volume');
    await j.page.keyboard.press(' ');
    await until(fig, (x) => !x.paused, 'Space plays');
    await j.page.keyboard.press(' ');
    await until(fig, (x) => x.paused, 'Space pauses');
    await j.step('Keyboard: 0, →, ←, 5 seek; M mutes; ↓ lowers the volume; Space plays and pauses; C toggles captions');

    // Full screen: the button and F.
    await fig.locator('.qv-full').click();
    await until(fig, (x) => x.full, 'full screen');
    assert.equal(await fig.locator('.qv-full').getAttribute('aria-label'), 'Exit full screen');
    await j.step('Full screen: the player fills the screen with its controls');
    await j.page.keyboard.press('f');
    await until(fig, (x) => !x.full, 'F leaves full screen');

    // The choices are kept: another video starts at 0.5x with captions in the same language where it has them.
    assert.equal(await frame.evaluate(() => JSON.parse(localStorage.getItem('qademy:video:speed'))), 0.5);
    assert.equal(await frame.evaluate(() => JSON.parse(localStorage.getItem('qademy:video:captions'))), 'hi');
    assert.equal(j.evidence.consoleErrors.length, 0, j.evidence.consoleErrors.join('; '));
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});

tc('UI-28', async (t) => {
  if (!draftId) return t.skip('needs the course published by API-VID-01');
  const j = await journey('UI-28', { session: learner.session });
  try {
    let { fig } = await openPage(j, pages.mp4);
    assert.equal(await fig.locator('select.qv-quality').isHidden(), true, 'one file: no quality menu');
    assert.equal(await fig.locator('select.qv-captions').isHidden(), true, 'no captions: no captions menu');
    await fig.locator('.qv-big').click();
    await until(fig, (x) => !x.paused && x.time > 0.5, 'the MP4 plays');
    await fig.locator('.qv-play').click();
    await fig.evaluate((f) => (f.querySelector('video').currentTime = 3));
    await until(fig, (x) => Math.abs(x.time - 3) < 0.3, 'seek to 0:03');
    await fig.locator('.qv-play').click();
    await fig.locator('.qv-play').click(); // pausing saves the place
    await j.step('A lesson with an MP4 file: it plays in the same player, with no quality or captions menu; stop at 0:03');

    // Reload: the video carries on where the learner stopped.
    await j.page.reload();
    await settle(j.page);
    ({ fig } = await openPage(j, pages.mp4));
    const resumed = await until(fig, (x) => x.duration > 0 && x.time >= 2.5, 'resume');
    assert.ok(resumed.time < 4.5, `resumes near 0:03 (${resumed.time})`);
    assert.match((await fig.getAttribute('data-resumed')) ?? '', /^[34]$/);
    await j.step('Reload the page: the video is back at 0:03, where the learner stopped');

    // YouTube keeps its own player.
    await j.go(`/learn/${SLUG}?page=${pages.youtube}`);
    const frame = await playerFrame(j.page);
    const yt = frame.locator('iframe[src*="youtube-nocookie.com/embed/dQw4w9WgXcQ"]');
    await yt.waitFor({ state: 'attached' });
    assert.equal(await frame.locator('figure.qv').count(), 0);
    assert.match((await yt.getAttribute('allow')) ?? '', /fullscreen/);
    await j.step('A YouTube lesson keeps YouTube\'s own player (with its own speed, quality, captions and full screen)');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});

const position = (who, body) => call(who, 'POST', `/learning/player/${SLUG}/position`, body);
const stateOf = async (who) => (await call(who, 'GET', `/learning/courses/${SLUG}/state`)).body;
/** Wait until the server has this place for the learner. */
async function serverPlace(pageId, check, what) {
  let last;
  for (let i = 0; i < 50; i++) {
    last = (await stateOf('learner')).videoPositions[pageId]?.seconds;
    if (check(last)) return last;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`${what}: the server has ${last}`);
}

tc('API-VID-02', async (t) => {
  if (!draftId) return t.skip('needs the course published by API-VID-01');
  for (const pageId of [pages.hls, pages.mp4]) assert.equal((await call('learner', 'POST', `/learning/player/${SLUG}/progress`, { pageId })).status, 200);
  const before = await stateOf('learner');
  assert.equal((await position('learner', { pageId: pages.hls, seconds: 754 })).status, 200);
  const st = await stateOf('learner');
  assert.equal(st.videoPositions[pages.hls].seconds, 754);
  assert.equal(st.resumePageId, pages.mp4, 'the course still resumes on the page opened last');
  assert.deepEqual([st.progressPct, st.completedPageIds], [before.progressPct, before.completedPageIds]);
  const siteOf = async (session) => JSON.parse(/window\.QADEMY_SITE = (.*);/.exec((await get(playerUrl('content.js'), session)).text)[1]);
  assert.equal((await siteOf(s.learner)).positions[pages.hls].seconds, 754);
  assert.deepEqual((await siteOf()).positions, {}, 'a guest gets nobody\'s places');
  assert.equal((await position('learner', { pageId: pages.hls, seconds: 0 })).status, 200);
  assert.equal((await stateOf('learner')).videoPositions[pages.hls].seconds, 0);

  for (const seconds of [-1, 1.5, 86_401, 'x']) assert.equal((await position('learner', { pageId: pages.hls, seconds })).status, 400, `${seconds} is refused`);
  assert.equal((await position('learner', { pageId: 'no-such-page', seconds: 5 })).status, 404);
  assert.equal((await position('nobody', { pageId: pages.hls, seconds: 5 })).status, 401);
  assert.equal((await position('mod', { pageId: pages.hls, seconds: 5 })).status, 403);
});

tc('UI-61', async (t) => {
  if (!draftId) return t.skip('needs the course published by API-VID-01');
  const open = [];
  const device = async () => {
    const d = await journey('UI-61', { session: learner.session, joins: open[0] }); // each journey has a browser context of its own
    open.push(d);
    return d;
  };
  const seekTo = (fig, at) => fig.evaluate((f, x) => (f.querySelector('video').currentTime = x), at);
  let j;
  try {
    // The first device: stop at 0:03.
    const first = await device();
    j = first;
    let { fig } = await openPage(j, pages.mp4);
    await until(fig, (x) => x.duration > 0, 'loaded');
    await fig.locator('.qv-play').click();
    await until(fig, (x) => !x.paused, 'plays');
    await seekTo(fig, 3);
    await fig.locator('.qv-play').click();
    const stopped = await serverPlace(pages.mp4, (x) => x >= 3, 'stopped at 0:03');

    // The second: no page in the address, nothing kept in its browser.
    const second = await device();
    await second.go(`/learn/${SLUG}`);
    const frame = await playerFrame(second.page);
    fig = frame.locator('figure.qv[data-player="qademy"]');
    await until(fig, (x) => x.time >= stopped, 'carries on on the second device');
    assert.equal(await fig.getAttribute('data-resumed'), String(stopped));
    await second.step('On a second device, open the course: the same lesson, with its video where the learner stopped it');

    // The connection fails: the place waits in the browser and is sent at the next visit.
    await second.context.route('**/position', (r) => r.abort());
    await seekTo(fig, 2);
    await fig.locator('.qv-play').click();
    await until(fig, (x) => !x.paused, 'plays again');
    await seekTo(fig, 2);
    await fig.locator('.qv-play').click();
    const offline = Math.floor((await until(fig, (x) => x.paused, 'paused')).time);
    await new Promise((r) => setTimeout(r, 500));
    assert.equal((await stateOf('learner')).videoPositions[pages.mp4].seconds, stopped, 'not sent');
    await second.context.unroute('**/position');
    j = second;
    ({ fig } = await openPage(second, pages.mp4));
    assert.equal(await serverPlace(pages.mp4, (x) => x === offline, 'sent at the next visit'), offline);
    assert.equal(await fig.getAttribute('data-resumed'), String(offline));
    await second.step('After a lost connection, reload: the place kept in the browser is sent, and the video starts there');

    // Watched to the end: it starts again, on a third device too.
    await fig.locator('.qv-play').click();
    await serverPlace(pages.mp4, (x) => x === 0, 'finished');
    const third = await device();
    j = third;
    ({ fig } = await openPage(third, pages.mp4));
    const again = await until(fig, (x) => x.duration > 0, 'loaded');
    assert.ok(again.time < 0.5, `starts again (${again.time})`);
    await third.step('Once watched to the end, the video starts from the beginning');
  } catch (err) {
    await j?.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    for (const d of open) await d.close();
  }
});

/** Stand-ins for the embedded players of YouTube and Vimeo: they answer, and post their time, as the real ones do. */
const FAKE_YOUTUBE = `<!doctype html><body style="background:#222;color:#fff">YouTube stand-in<script>
  let on = false; const send = (info) => on && parent.postMessage(JSON.stringify({ event: 'infoDelivery', info }), '*');
  addEventListener('message', (e) => { if (JSON.parse(e.data).event === 'listening') { on = true; send({ playerState: -1, currentTime: 0, duration: 100 }); } });
  window.playTo = (t) => { send({ playerState: 1 }); send({ currentTime: t }); send({ playerState: 2, currentTime: t }); };
  window.playThrough = (from, to) => { send({ playerState: 1 }); for (let x = from; x <= to; x++) send({ currentTime: x }); };
</script>`;
const FAKE_VIMEO = `<!doctype html><body style="background:#222;color:#fff">Vimeo stand-in<script>
  const on = new Set(); const send = (event, data) => parent.postMessage(JSON.stringify({ event, data }), '*');
  addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.method === 'addEventListener') on.add(m.value); });
  send('ready');
  // Vimeo calls its timeupdate "playProgress".
  const at = (listened, event, t) => on.has(listened) && send(event, { seconds: t, duration: 100, percent: t / 100 });
  window.playTo = (t) => { for (const x of [1, 2, 3, 4, 5, t]) at('timeupdate', 'playProgress', x); at('pause', 'pause', t); };
</script>`;

tc('UI-62', async (t) => {
  if (!draftId) return t.skip('needs the course published by API-VID-01');
  const open = [];
  const device = async (vimeo) => {
    const d = await journey('UI-62', { session: learner.session, joins: open[0] });
    open.push(d);
    await d.context.route('https://www.youtube-nocookie.com/**', (r) => r.fulfill({ contentType: 'text/html', body: FAKE_YOUTUBE }));
    await d.context.route('https://player.vimeo.com/**', (r) => r.fulfill({ contentType: 'text/html', body: FAKE_VIMEO }));
    // The course has a YouTube page only; for Vimeo, its address is changed on the way to the browser.
    if (vimeo)
      await d.context.route('**/content.js', async (r) => {
        const res = await r.fetch();
        await r.fulfill({ response: res, body: (await res.text()).replace('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'https://player.vimeo.com/video/76979871') });
      });
    await d.go(`/learn/${SLUG}?page=${pages.youtube}`);
    const frame = await playerFrame(d.page);
    const embed = frame.locator('iframe[data-place]');
    await embed.waitFor();
    return { d, embed, inner: await (await embed.elementHandle()).contentFrame() };
  };
  let j;
  try {
    for (const [name, vimeo, at, starts] of [['YouTube', false, 42, /[?&]start=42(&|$)/], ['Vimeo', true, 37, /#t=37s$/]]) {
      assert.equal((await position('learner', { pageId: pages.youtube, seconds: 0 })).status, 200);
      const one = await device(vimeo);
      j = one.d;
      assert.doesNotMatch(await one.embed.getAttribute('src'), /start=|#t=/, 'nothing to carry on from yet');
      let sent = 0;
      one.d.page.on('request', (r) => (sent += r.url().endsWith('/position') ? 1 : 0));
      await one.inner.evaluate((x) => window.playTo(x), at + 0.4);
      await serverPlace(pages.youtube, (x) => x === at, `${name} stopped`);
      assert.ok(sent <= 2, `not sent for every second played (${sent})`);
      const seen = (await stateOf('learner')).watched[pages.youtube];
      if (vimeo) assert.deepEqual(seen, { video: 'https://player.vimeo.com/video/76979871', parts: [[1, 5]] }, 'Vimeo: what played counts, the jump to the end does not (FR-LRN-003)');
      else assert.equal(seen, undefined, 'YouTube: a jump is not watching');
      const two = await device(vimeo);
      j = two.d;
      assert.match(await two.embed.getAttribute('src'), starts);
      assert.equal(await serverPlace(pages.youtube, (x) => x === at, 'kept'), at, 'opening it again does not lose the place');
      await j.step(`${name}: stopped at 0:${at} on one device, its player starts there on another`);
    }
  } catch (err) {
    await j?.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    for (const d of open) await d.close();
  }
});

tc('API-VID-03', async (t) => {
  if (!draftId) return t.skip('needs the course published by API-VID-01');
  const watcher = await createAccount('vidwatch');
  s.watcher = watcher.session;
  assert.equal((await call('watcher', 'POST', '/learning/enrollments', { slug: SLUG })).status, 200);
  const open = (pageId, more = {}) => call('watcher', 'POST', `/learning/player/${SLUG}/progress`, { pageId, ...more });
  const watch = (pageId, parts, over = {}) => position('watcher', { pageId, seconds: 10, watched: { video: 'a.mp4', duration: 100, parts, ...over } });
  const done = async (pageId) => (await stateOf('watcher')).completedPageIds.includes(pageId);

  // Opening a page with a video does not complete it.
  const opened = await open(pages.hls);
  assert.deepEqual([opened.status, opened.body.pageCompleted, opened.body.progressPct], [200, false, 0]);
  const st = await stateOf('watcher');
  assert.deepEqual(st.videoPageIds, [pages.hls, pages.mp4, pages.youtube]);
  assert.equal(st.resumePageId, pages.hls, 'but it is where the course resumes');

  // What is watched adds up, once; another video on the page starts from nothing.
  assert.equal((await watch(pages.hls, [[0, 50]])).body.pageCompleted, false);
  assert.equal((await watch(pages.hls, [[0, 50], [10, 60]])).body.pageCompleted, false, 'the same part twice counts once');
  assert.deepEqual((await stateOf('watcher')).watched[pages.hls], { video: 'a.mp4', parts: [[0, 60]] });
  assert.equal((await watch(pages.hls, [[60, 89]])).body.pageCompleted, false, '89% is not enough');
  assert.equal((await watch(pages.hls, [[89, 95]], { video: 'b.mp4' })).body.pageCompleted, false, 'another video');
  assert.deepEqual((await stateOf('watcher')).watched[pages.hls], { video: 'b.mp4', parts: [[89, 95]] });
  // Two devices at once: both parts are kept, and together they are 90%.
  await Promise.all([watch(pages.hls, [[0, 45]], { video: 'b.mp4' }), watch(pages.hls, [[45, 84]], { video: 'b.mp4' })]);
  assert.equal(await done(pages.hls), true, '90% completes the page');
  const after = await stateOf('watcher');
  assert.equal(after.progressPct, 33);
  assert.equal(after.watched[pages.hls], undefined, 'and the parts are not kept any longer');

  // Marking complete by hand; a place alone changes nothing.
  assert.equal((await position('watcher', { pageId: pages.mp4, seconds: 99 })).body.pageCompleted, false);
  assert.equal((await open(pages.mp4, { complete: true })).body.pageCompleted, true);
  assert.equal((await open(pages.mp4)).body.pageCompleted, true, 'it stays complete when opened again');
  const mine = (await call('watcher', 'GET', '/learning/my-courses')).body.find((c) => c.slug === SLUG);
  assert.deepEqual([mine.pagesCompleted, mine.videosToWatch, mine.completedAt], [2, 1, null]);

  for (const bad of [{ parts: [[5, 1]] }, { parts: [[0, 'x']] }, { parts: [[-1, 5]] }, { parts: 'all' }, { parts: Array(501).fill([0, 1]) }, { duration: 0 }, { video: '' }])
    assert.equal((await watch(pages.youtube, [[0, 100]], bad)).status, 400, JSON.stringify(bad).slice(0, 60));
  assert.equal((await open(pages.youtube, { complete: 'yes' })).status, 400);
  assert.equal((await call('mod', 'POST', `/learning/player/${SLUG}/progress`, { pageId: pages.youtube, complete: true })).status, 403);

  // The last page, completed by watching, completes the course and earns the certificate.
  const last = (await watch(pages.youtube, [[0, 100]])).body;
  assert.deepEqual([last.pageCompleted, last.progressPct], [true, 100]);
  assert.ok(last.completedAt);
  assert.ok((await call('watcher', 'GET', '/learning/my-courses')).body.find((c) => c.slug === SLUG).certificateCode);
});

tc('API-VID-04', async (t) => {
  if (!draftId) return t.skip('needs the course published by API-VID-01');
  const timesOf = (js) => JSON.parse(/window\.QADEMY_SITE = (.*);/.exec(js)[1]).times;
  // Videos on other sites have no known length, which the contents list says.
  const t1 = timesOf((await get(playerUrl('content.js'), s.learner)).text);
  assert.deepEqual(t1, { pages: Object.fromEntries(Object.values(pages).map((id) => [id, '1 min + video'])), modules: [{ time: '3 min + video', lessons: ['3 min + video'] }] });

  // An uploaded video's length counts: in the draft's preview, and in the catalog once published.
  const teacher = await prisma.user.findUniqueOrThrow({ where: { email: TEST_INSTRUCTOR.email } });
  const draft = (await call('teacher', 'POST', '/studio/drafts', { title: 'TB Vid Length' })).body;
  const videoId = [...Array(24)].map(() => Math.floor(Math.random() * 16).toString(16)).join('');
  await prisma.videoAsset.create({ data: { id: videoId, ownerId: teacher.id, draftId: draft.id, originalName: 'long.mp4', sizeBytes: 10, receivedBytes: 10, status: 'READY', progress: 100, durationSeconds: 1500, renditions: [360], readyAt: new Date() } });
  try {
    const sub = await prisma.category.findFirstOrThrow({ where: { slug: 'tb-vid-videos' } });
    const c = content(server.base, { videoUrl: `/media/videos/${videoId}/master.m3u8`, captions: [] });
    const saved = await call('teacher', 'PUT', `/studio/drafts/${draft.id}`, { details: { ...details(sub.id), slug: 'tb-vid-length', title: 'TB Vid Length' }, content: c });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    const preview = timesOf((await get(`${API}/studio/drafts/${draft.id}/preview/content.js`, s.teacher)).text);
    assert.equal(preview.pages[pages.hls], '25 min');
    assert.equal(preview.modules[0].time, '27 min + video');
    for (const p of c.modules[0].lessons[0].pages) p.id = rid(); // page ids are the first course's
    await call('teacher', 'PUT', `/studio/drafts/${draft.id}`, { details: { ...details(sub.id), slug: 'tb-vid-length', title: 'TB Vid Length' }, content: c });
    const submitted = await call('teacher', 'POST', `/studio/drafts/${draft.id}/submit`);
    assert.equal(submitted.status, 200, JSON.stringify(submitted.body));
    assert.equal((await call('mod', 'POST', `/admin/review/drafts/${draft.id}/approve`, { checklist: ALL_OK, categoryId: sub.id })).status, 200);
    const course = (await api('GET', '/catalog/courses/tb-vid-length')).body;
    assert.equal(course.sections[0].lectures[0].durationSeconds, 1500, 'the course page');
    assert.equal(course.stats.minutes, 27, 'and the study time of the course');
  } finally {
    await prisma.videoAsset.delete({ where: { id: videoId } });
  }
});

/** The completion row under the video, once it says what `want` matches. */
const doneRow = async (frame, want) => {
  await frame.locator('.qv-done', { hasText: want }).waitFor({ timeout: 15_000 });
  return frame.locator('.qv-done');
};

tc('UI-63', async (t) => {
  if (!draftId) return t.skip('needs the course published by API-VID-01');
  const viewer = await createAccount('vidui');
  s.viewer = viewer.session;
  await call('viewer', 'POST', '/learning/enrollments', { slug: SLUG });
  const j = await journey('UI-63', { session: viewer.session });
  const tick = (frame, id) => frame.locator(`.toc-page[data-id="${id}"] .tick`).textContent();
  try {
    let { frame, fig } = await openPage(j, pages.mp4);
    await doneRow(frame, /Watched 0%\. The page completes at 90%\./);
    assert.equal(await tick(frame, pages.mp4), '', 'no tick for opening it');
    assert.equal(await frame.locator('#course-label').textContent(), 'Course · 0%');
    await j.step('Open a lesson with a video: no tick yet; the row under the video says how much was watched');

    // Skipping to the end is not watching.
    await until(fig, (x) => x.duration > 0, 'loaded');
    await fig.locator('.qv-play').click();
    await until(fig, (x) => x.time > 1, 'plays');
    await fig.evaluate((f) => (f.querySelector('video').currentTime = f.querySelector('video').duration - 0.6));
    await until(fig, (x) => x.paused, 'ended');
    await new Promise((r) => setTimeout(r, 500));
    const skipped = Number(/Watched (\d+)%/.exec(await frame.locator('.qv-done').textContent())[1]);
    assert.ok(skipped > 10 && skipped < 70, `only what played counts (${skipped}%)`);
    assert.equal(await tick(frame, pages.mp4), '');
    await j.step('Play a second, then skip to the end: only what played counts, and the page is not complete');

    // After a reload the share is still there; watching the rest completes the page.
    ({ frame, fig } = await openPage(j, pages.mp4));
    await until(fig, (x) => x.duration > 0, 'loaded again');
    const kept = Number(/Watched (\d+)%/.exec(await (await doneRow(frame, /Watched [1-9]\d*%/)).textContent())[1]);
    assert.ok(Math.abs(kept - skipped) <= 2, `kept on the server (${kept}%, was ${skipped}%)`);
    await fig.locator('.qv-play').click();
    await doneRow(frame, /✓ Completed/);
    assert.equal(await tick(frame, pages.mp4), '✓');
    assert.equal(await frame.locator('#course-label').textContent(), 'Course · 33%');
    assert.equal(await frame.getByRole('button', { name: 'Mark as complete' }).count(), 0);
    assert.equal((await stateOf('viewer')).progressPct, 33);
    await j.step('Reload and watch the rest: at 90% the page is complete, with its tick and the course progress');

    await j.go('/my-learning');
    await j.page.getByText('Watch the 2 videos still open, or mark their pages complete.').waitFor();
    await j.step('My learning says that two videos are still open');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});

tc('UI-64', async (t) => {
  if (!s.viewer) return t.skip('needs the learner of UI-63');
  const j = await journey('UI-64', { session: s.viewer });
  try {
    await j.context.route('https://www.youtube-nocookie.com/**', (r) => r.fulfill({ contentType: 'text/html', body: FAKE_YOUTUBE }));
    let { frame } = await openPage(j, pages.hls);
    await doneRow(frame, /Watched 0%/);
    const button = frame.getByRole('button', { name: 'Mark as complete' });
    await j.context.route('**/progress', (r) => r.abort());
    await button.click();
    await doneRow(frame, /Not saved\. Check your connection and try again\./);
    await j.step('Mark as complete with the connection lost: it says the page was not saved');
    await j.context.unroute('**/progress');
    await button.focus();
    await j.page.keyboard.press('Enter');
    await doneRow(frame, /✓ Completed/);
    assert.equal(await frame.locator(`.toc-page[data-id="${pages.hls}"] .tick`).textContent(), '✓');
    assert.equal(await frame.evaluate(() => document.activeElement.className), 'qv-done-status', 'focus is not lost with the button');
    await j.step('Press it again with the keyboard: the page is complete without watching the video');

    // YouTube: a jump does not count, playing does.
    await j.go(`/learn/${SLUG}?page=${pages.youtube}`);
    frame = await playerFrame(j.page);
    const embed = frame.locator('iframe[data-place]');
    await embed.waitFor();
    const yt = await (await embed.elementHandle()).contentFrame();
    await doneRow(frame, /Watched 0%/);
    await yt.evaluate(() => window.playTo(95));
    await new Promise((r) => setTimeout(r, 500));
    await doneRow(frame, /Watched 0%/);
    await yt.evaluate(() => window.playThrough(0, 91));
    await doneRow(frame, /✓ Completed/);
    assert.ok((await stateOf('viewer')).completedAt, 'the last page completes the course');
    await j.step('A YouTube lesson: jumping to 1:35 does not count; playing 90% completes the page, and with it the course');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});

tc('UI-60', async (t) => {
  if (!draftId) return t.skip('needs the course published by API-VID-01');
  const j = await journey('UI-60'); // signed out
  try {
    const { frame, fig } = await openPage(j, pages.hls);
    await fig.locator('.qv-big').click();
    const st = await until(fig, (x) => !x.paused && x.time > 1, 'the preview video plays');
    assert.ok(st.height > 0, 'with a picture');
    await fig.locator('.qv-play').click();
    await until(fig, (x) => x.paused, 'paused');
    await j.step('Signed out, open the free preview page: its video plays');

    await frame.evaluate((id) => (location.hash = '#' + id), pages.mp4);
    await frame.getByText('This page is part of the full course.').waitFor();
    assert.equal(await frame.locator('figure.qv, video').count(), 0, 'no video on a page that is not free');
    const js = (await get(playerUrl('content.js'))).text;
    assert.ok(js.includes(files.master) && !js.includes(files.mp4) && !js.includes('dQw4w9WgXcQ'), 'only the free video is sent to a guest');
    await j.step('The next video is not a free preview: the page is locked, and its video is not sent');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});

tc('UI-29', async () => {
  const j = await journey('UI-29', { session: s.teacher });
  try {
    const { page } = j;
    await j.go('/instructor');
    await page.getByPlaceholder('Title of your new course').fill('TB Vid Builder');
    await page.getByRole('button', { name: 'New course' }).click();
    await page.waitForURL('**/instructor/courses/**');
    await settle(page);
    const id = page.url().split('/instructor/courses/')[1].split(/[?#]/)[0];
    const video = page.getByLabel('Video (optional)');

    await video.fill('http://videos.example.com/lesson.mov');
    await page.getByText('Use a YouTube or Vimeo link, or an https address ending in .m3u8, .mp4 or .webm.').waitFor();
    assert.equal(await page.getByRole('group', { name: 'Subtitles (optional)' }).count(), 0, 'no captions for an address that is not a video file');
    await j.step('Builder: a video address that is not https or not a video file is flagged');

    await video.fill(`${server.base}/${files.master}`);
    const captions = page.getByRole('group', { name: 'Subtitles (optional)' });
    await captions.waitFor();
    assert.equal(await page.getByText('Use a YouTube or Vimeo link').count(), 0);
    await captions.getByRole('button', { name: '+ Give an address' }).click();
    await captions.getByLabel('Subtitles 1: file address').fill(`${server.base}/${files.captions}`);
    await captions.getByText('Subtitles 1: choose the language').waitFor();
    await j.step('An HLS stream: the Subtitles section appears; a half-filled row says what is missing');
    await captions.getByLabel('Subtitles 1: language').selectOption('en');
    await page.getByText('All changes saved').waitFor({ timeout: 15_000 });
    assert.equal(await captions.getByText(/choose the language$/).count(), 0);
    const draft = await prisma.courseDraft.findUniqueOrThrow({ where: { id } });
    const saved = draft.content.modules[0].lessons[0].pages[0];
    assert.equal(saved.videoUrl, `${server.base}/${files.master}`);
    assert.deepEqual(saved.captions, [{ lang: 'en', label: 'English', url: `${server.base}/${files.captions}` }]);
    await j.step('Choose the language: saved with the video and its English captions');

    await video.fill(YOUTUBE);
    await page.getByText('All changes saved').waitFor({ timeout: 15_000 });
    assert.equal(await page.getByRole('group', { name: 'Subtitles (optional)' }).count(), 0, 'YouTube shows its own captions');
    await j.step('Change it to a YouTube link: the Subtitles section goes (YouTube has its own)');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});

tc('UI-147', async () => {
  // Until videos from YouTube are allowed, a lesson with one asks first, and nothing goes to YouTube (NFR-005).
  const j = await journey('UI-147', { session: learner.session, consent: 'v1' });
  const outside = [];
  await j.context.route(/youtube|vimeo/, (r) => (outside.push(r.request().url()), r.fulfill({ contentType: 'text/html', body: FAKE_YOUTUBE })));
  try {
    await j.go(`/learn/${SLUG}?page=${pages.youtube}`);
    let frame = await playerFrame(j.page);
    const ask = frame.locator('.qv-ask');
    await ask.getByText('This video is on YouTube.', { exact: false }).waitFor();
    assert.equal(await ask.getByRole('link', { name: /Cookie settings/ }).getAttribute('href'), '/cookies');
    assert.deepEqual(outside, []);
    await settle(j.page);
    const found = await axeViolations(j.page);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('A lesson with a YouTube video asks before it loads');
    await j.page.setViewportSize({ width: 320, height: 720 });
    const button = ask.getByRole('button', { name: 'Show the video' });
    await button.scrollIntoViewIfNeeded();
    assert.ok(await ask.evaluate((el) => el.scrollHeight <= el.clientHeight && el.getBoundingClientRect().right <= innerWidth), 'all of it fits');
    await j.step('The same on a small phone');
    await j.page.setViewportSize({ width: 1280, height: 800 });
    await button.click();
    const yt = frame.locator('iframe[src*="youtube-nocookie.com/embed/dQw4w9WgXcQ"]');
    await yt.waitFor();
    assert.equal(await ask.count(), 0);
    assert.equal(outside.length, 1);
    await j.step('Shown for this once, in YouTube’s own player');
    // Asked again next time, and not once they are allowed.
    await j.go(`/learn/${SLUG}?page=${pages.youtube}`);
    frame = await playerFrame(j.page);
    await frame.locator('.qv-ask').waitFor();
    await j.context.addCookies([{ name: 'qademy_consent', value: 'v1.videos', url: WEB }]);
    await j.go(`/learn/${SLUG}?page=${pages.youtube}`);
    frame = await playerFrame(j.page);
    await frame.locator('iframe[src*="youtube-nocookie.com/embed/"]').waitFor();
    assert.equal(await frame.locator('.qv-ask').count(), 0);
    // Qademy's own videos never ask.
    await j.context.addCookies([{ name: 'qademy_consent', value: 'v1', url: WEB }]);
    const { fig } = await openPage(j, pages.mp4);
    await fig.waitFor();
    assert.equal(await (await playerFrame(j.page)).locator('.qv-ask').count(), 0);
  } finally {
    await j.close();
  }
});
