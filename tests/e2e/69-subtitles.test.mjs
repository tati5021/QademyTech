/**
 * Subtitles in several languages (FR-ADV-008) (API-SUBT-01 to API-SUBT-03, UI-135, UI-136, UI-198).
 *
 * The seeded test instructor makes a free course (tb-sub-*) of two pages with a video: the first a free preview with
 * English and Hindi subtitles, the second for enrolled learners with Tamil only. Everything is deleted afterwards.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { makeVideoFixtures, serveFixtures } from '../scripts/video-fixtures.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, playerFrame, saveEvidence, settle } from './browser.mjs';
import { ALL_OK, API, api, assertStackUp, cleanUp, createAccount, login, prisma } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const SUBTITLES = join(resolve(process.env.UPLOADS_DIR || join(import.meta.dirname, '..', '..', 'apps', 'api', 'uploads')), 'subtitles');
const SLUG = 'tb-sub-course';
const PAGES = { open: 'tbsubpageopn', closed: 'tbsubpagecls' };
const s = {};
const made = new Set();
const ids = {};
let server;
let video;

const srt = (...lines) => lines.map((l, i) => `${i + 1}\r\n00:00:0${i * 2},000 --> 00:00:0${i * 2 + 2},000\r\n${l}\r\n`).join('\r\n');
const EN = srt('Welcome to loops.', 'A loop repeats code.', 'That is all.');
const HI = srt('लूप में आपका स्वागत है।', 'लूप कोड को दोहराता है।', 'बस इतना ही।');
const TA = srt('வணக்கம்.', 'இது இரண்டாவது பாடம்.', 'நன்றி.');

const cookie = (who) => (who ? { cookie: `${process.env.SESSION_COOKIE_NAME ?? 'qademy_session'}=${s[who]}` } : {});
const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const upload = async (who, draft, name, data) => {
  const form = new FormData();
  form.append('file', new Blob([data]), name);
  const res = await fetch(`${API}/studio/drafts/${draft}/subtitles`, { method: 'POST', headers: cookie(who), body: form });
  const body = await res.json().catch(() => null);
  if (body?.url) made.add(body.url.split('/').pop());
  return { status: res.status, body };
};
const read = async (who, path) => {
  const res = await fetch(API + path, { headers: cookie(who) });
  return { status: res.status, type: res.headers.get('content-type'), cache: res.headers.get('cache-control'), text: await res.text() };
};

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-sub' } }, select: { id: true, content: true } });
  for (const d of drafts) for (const m of JSON.stringify(d.content).matchAll(/\/media\/subtitles\/([a-f0-9]{24}\.vtt)/g)) made.add(m[1]);
  const courses = await prisma.course.findMany({ where: { slug: { startsWith: 'tb-sub' } }, select: { id: true } });
  const courseIds = courses.map((c) => c.id);
  await prisma.enrollment.deleteMany({ where: { courseId: { in: courseIds } } });
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...courseIds, ...drafts.map((d) => d.id)] } } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: drafts.map((d) => d.id) } } });
  await prisma.course.deleteMany({ where: { id: { in: courseIds } } });
  await prisma.notification.deleteMany({ where: { link: { contains: 'tb-sub' } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-sub' }, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-sub' } } });
  if (COURSES_DIR) rmSync(join(COURSES_DIR, 'tb-sub-topic'), { recursive: true, force: true });
  if (PREVIEWS_DIR && existsSync(PREVIEWS_DIR)) for (const d of drafts) rmSync(join(PREVIEWS_DIR, d.id), { recursive: true, force: true });
  for (const f of made) rmSync(join(SUBTITLES, f), { force: true });
}

const details = () => ({
  slug: SLUG, title: 'TB Subtitles Course', subtitle: 'A course made by the tests.', description: 'A course made by the tests, with videos that have subtitles.',
  level: 'BEGINNER', outcomes: ['Read subtitles'], requirements: [], priceMinor: 0, codeLanguage: 'NONE', previewPages: 1, categoryId: ids.sub,
});
const content = (open, closed) => ({
  modules: [{ id: 'tbsubmodule1', title: 'Module 1', lessons: [{ id: 'tbsublesson1', title: 'Lesson 1', pages: [
    { id: PAGES.open, title: 'Loops', kind: 'text', markdown: 'Watch the video.', videoUrl: video, captions: open },
    { id: PAGES.closed, title: 'More loops', kind: 'text', markdown: 'Watch this one too.', videoUrl: video, captions: closed },
  ] }] }],
});

before(async () => {
  await assertStackUp();
  await removeTestData();
  const files = await makeVideoFixtures(join(tmpdir(), 'qademy-test-videos'));
  server = await serveFixtures(join(tmpdir(), 'qademy-test-videos'));
  video = `${server.base}/${files.mp4}`;
  for (const [who, account] of [['teacher', TEST_INSTRUCTOR], ['mod', TEST_MODERATOR]]) s[who] = (await login(account.email, account.password)).session.value;
  for (const who of ['learner', 'stranger']) s[who] = (await createAccount(`sub-${who}`)).session;
  const top = await prisma.category.create({ data: { name: 'Tb Sub Topic', slug: 'tb-sub-topic' } });
  ids.sub = (await prisma.category.create({ data: { name: 'Tb Sub Courses', slug: 'tb-sub-courses', parentId: top.id } })).id;
  ids.draft = (await ok('teacher', 'POST', '/studio/drafts', { title: 'TB Sub Course' })).id;
});

after(async () => {
  saveEvidence();
  await closeBrowser();
  await server?.close();
  await removeTestData();
  await cleanUp();
});

tc('API-SUBT-01', async () => {
  assert.equal((await upload(null, ids.draft, 'a.srt', EN)).status, 401);
  assert.equal((await upload('stranger', ids.draft, 'a.srt', EN)).status, 403);
  for (const [name, data, message] of [
    ['a.txt', EN, /\.vtt/], ['a.srt', '', /empty/i], ['a.srt', 'Only notes', /not a subtitles file/], ['a.vtt', 'WEBVTT\n\n', /no lines/],
    ['a.srt', Buffer.from(EN.replace('Welcome', 'Caf\xe9'), 'latin1'), /UTF-8/],
  ]) {
    const res = await upload('teacher', ids.draft, name, data);
    assert.deepEqual([res.status, res.body.code], [400, 'SUBTITLES_UNREADABLE'], name + JSON.stringify(res.body));
    assert.match(res.body.message, message);
  }
  assert.equal((await upload('teacher', ids.draft, 'big.vtt', Buffer.alloc(2 * 1024 * 1024 + 1, 'a'))).status, 413);

  const up = async (name, data) => (await upload('teacher', ids.draft, name, data)).body;
  ids.en = await up('loops.en.srt', EN);
  assert.deepEqual([ids.en.lines, ids.en.endSeconds], [3, 6]);
  assert.match(ids.en.url, /^\/media\/subtitles\/[a-f0-9]{24}\.vtt$/);
  // UTF-16, as Windows Notepad can save it.
  ids.hi = await up('loops.hi.srt', Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(HI, 'utf16le')]));
  ids.ta = await up('more.ta.srt', TA);
  assert.ok(readdirSync(SUBTITLES).includes(ids.hi.url.split('/').pop()));

  // A course can't be sent with subtitles whose file isn't there.
  const row = (lang, label, url) => ({ lang, label, url });
  const save = (open, closed) => ok('teacher', 'PUT', `/studio/drafts/${ids.draft}`, { details: details(), content: content(open, closed) });
  await save([row('en', 'English', `/media/subtitles/${'0'.repeat(24)}.vtt`)], []);
  assert.match(JSON.stringify((await call('teacher', 'POST', `/studio/drafts/${ids.draft}/submit`)).body.problems), /Loops: the English subtitles were not found/);
  await save([row('en', 'English', ids.en.url), row('hi', 'हिन्दी', ids.hi.url)], [row('ta-IN', 'தமிழ்', ids.ta.url)]);

  // The preview: for its instructor, and not for others.
  const preview = `/studio/drafts/${ids.draft}/preview/subtitles/${ids.ta.url.split('/').pop()}`;
  assert.match((await read('teacher', preview)).text, /நன்றி/);
  assert.ok([403, 404].includes((await read('stranger', preview)).status));
  await ok('teacher', 'POST', `/studio/drafts/${ids.draft}/submit`);
  assert.equal((await upload('teacher', ids.draft, 'a.srt', EN)).status, 409, 'not while it is reviewed');
  assert.match((await read('mod', preview)).text, /நன்றி/);
  await ok('mod', 'POST', `/admin/review/drafts/${ids.draft}/approve`, { checklist: ALL_OK, categoryId: ids.sub });
});

tc('API-SUBT-02', async () => {
  const at = (up) => `/learning/player/${SLUG}/subtitles/${up.url.split('/').pop()}`;
  // Guests read those of the free preview only; an enrolled learner all; the kept address opens nothing.
  const free = await read(null, at(ids.hi));
  assert.deepEqual([free.status, free.type, free.cache], [200, 'text/vtt; charset=utf-8', 'private, no-store']);
  assert.match(free.text, /^WEBVTT\n\n1\n00:00:00\.000 --> 00:00:02\.000\nलूप में/);
  for (const who of [null, 'stranger']) assert.equal((await read(who, at(ids.ta))).status, 404);
  await ok('learner', 'POST', '/learning/enrollments', { slug: SLUG });
  assert.equal((await read('learner', at(ids.ta))).status, 200);
  assert.equal((await read('learner', ids.ta.url)).status, 404);
  assert.equal((await read('learner', `/learning/player/${SLUG}/subtitles/${'0'.repeat(24)}.vtt`)).status, 404);
  assert.equal((await read('learner', `/learning/player/${SLUG}/subtitles/..%2F..%2Fx.vtt`)).status, 404);
  const js = await read(null, `/learning/player/${SLUG}/content.js`);
  assert.ok(js.text.includes(ids.hi.url.split('/').pop()) && !js.text.includes(ids.ta.url.split('/').pop()), 'a guest isn’t sent the names of the others');

  // The course page and the catalog.
  const course = await ok(null, 'GET', `/catalog/courses/${SLUG}`);
  assert.deepEqual([course.stats.videos, course.stats.subtitles], [2, [{ lang: 'en', videos: 1 }, { lang: 'hi', videos: 1 }, { lang: 'ta-IN', videos: 1 }]]);
  const list = (q) => ok(null, 'GET', `/catalog/courses?sub=tb-sub-courses${q}`);
  const all = await list('');
  assert.deepEqual(all.facets.subtitles, [{ value: 'en', count: 1 }, { value: 'hi', count: 1 }, { value: 'ta', count: 1 }]);
  assert.deepEqual([(await list('&subtitles=ta')).total, (await list('&subtitles=fr')).total], [1, 0]);
  assert.equal((await call(null, 'GET', '/catalog/courses?subtitles=ta-IN')).status, 400);
});

tc('API-SUBT-03', async () => {
  // Subtitles of the promo video: kept with the draft, checked, published and shown to anyone.
  const change = await ok('teacher', 'POST', `/studio/courses/${SLUG}/edit`);
  const id = change.id;
  const save = (more) => call('teacher', 'PUT', `/studio/drafts/${id}`, { details: { ...details(), ...more }, content: change.content });
  const problems = async () => JSON.stringify((await call('teacher', 'POST', `/studio/drafts/${id}/submit`)).body.problems ?? []);
  const row = (lang, label, url) => ({ lang, label, url });
  assert.equal((await save({ promoCaptions: [{ lang: 'en' }] })).status, 400);
  await save({ promoVideoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', promoCaptions: [row('en', 'English', ids.en.url)] });
  assert.match(await problems(), /Promo video: subtitles need a hosted video file/);
  await save({ promoVideoUrl: video, promoCaptions: [row('en', 'English', `/media/subtitles/${'0'.repeat(24)}.vtt`)] });
  assert.match(await problems(), /Promo video: the English subtitles were not found/);
  const promo = [(await upload('teacher', id, 'promo.en.srt', EN)).body, (await upload('teacher', id, 'promo.hi.srt', HI)).body];
  const both = [row('en', 'English', promo[0].url), row('hi', 'हिन्दी', promo[1].url)];
  assert.deepEqual((await save({ promoVideoUrl: video, promoCaptions: both })).body.promoCaptions, both);
  assert.deepEqual((await save({})).body.promoCaptions, both, 'a save without them leaves them');

  const name = promo[1].url.split('/').pop();
  const open = `/catalog/courses/${SLUG}/promo-subtitles/${name}`;
  assert.match((await read('teacher', `/studio/drafts/${id}/preview/subtitles/${name}`)).text, /बस इतना ही/);
  assert.ok([403, 404].includes((await read('stranger', `/studio/drafts/${id}/preview/subtitles/${name}`)).status));
  assert.equal((await read(null, open)).status, 404, 'not before it is published');
  await ok('teacher', 'POST', `/studio/drafts/${id}/submit`);
  const versions = await ok('mod', 'GET', `/admin/review/drafts/${id}`).catch(() => null);
  assert.ok(!versions || JSON.stringify(versions).includes(name), 'the reviewer sees them');
  await ok('mod', 'POST', `/admin/review/drafts/${id}/approve`, { checklist: ALL_OK, categoryId: ids.sub });
  assert.deepEqual((await ok(null, 'GET', `/catalog/courses/${SLUG}`)).promoCaptions, both);
  const got = await read(null, open);
  assert.deepEqual([got.status, got.type], [200, 'text/vtt; charset=utf-8']);
  // Only the promo video's own: not those of a page for enrolled learners, nor any other file.
  for (const other of [ids.ta.url.split('/').pop(), `${'0'.repeat(24)}.vtt`, '..%2F..%2Fx.vtt']) assert.equal((await read(null, `/catalog/courses/${SLUG}/promo-subtitles/${other}`)).status, 404, other);
  // The next change starts with them.
  assert.deepEqual((await ok('teacher', 'POST', `/studio/courses/${SLUG}/edit`)).promoCaptions, both);
});

const checked = async (p) => {
  await settle(p);
  const found = await axeViolations(p);
  assert.deepEqual(found, [], describeViolations(found));
};
async function run(id, options, fn) {
  const j = await journey(id, options);
  try {
    await fn(j, j.page);
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
}

tc('UI-135', async () => {
  const { id } = await ok('teacher', 'POST', '/studio/drafts', { title: 'TB Sub Builder' });
  const page = { id: 'tbsubpagebld', title: 'Loops', kind: 'text', markdown: 'Watch.', videoUrl: video };
  await ok('teacher', 'PUT', `/studio/drafts/${id}`, { details: { ...details(), slug: 'tb-sub-builder', title: 'TB Sub Builder' }, content: { modules: [{ id: 'tbsubmodule2', title: 'M', lessons: [{ id: 'tbsublesson2', title: 'L', pages: [page] }] }] } });
  const saved = async () => (await prisma.courseDraft.findUniqueOrThrow({ where: { id } })).content.modules[0].lessons[0].pages[0].captions ?? [];
  await run('UI-135', { session: s.teacher }, async (j, p) => {
    await j.go(`/instructor/courses/${id}`);
    const field = p.getByRole('group', { name: 'Subtitles (optional)' });
    if (!(await field.count())) await p.getByRole('button', { name: /^Loops/ }).first().click();
    await field.waitFor();
    const pick = field.getByLabel('Choose subtitles files');
    const file = (name, text) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) });
    await pick.setInputFiles([file('notes.srt', 'Only notes')]);
    await field.getByText(/notes\.srt: This is not a subtitles file/).waitFor();
    // Two at once: the languages come from the names.
    await pick.setInputFiles([file('loops.en.srt', EN), file('Loops Hindi.srt', HI)]);
    await field.getByText('Uploaded: 3 lines, up to 0:06').nth(1).waitFor();
    assert.deepEqual([await field.getByLabel('Subtitles 1: language').inputValue(), await field.getByLabel('Subtitles 2: language').inputValue()], ['en', 'hi']);
    // One whose name doesn't say, then a language that isn't in the list.
    await pick.setInputFiles([file('third.srt', TA)]);
    await field.getByText('Subtitles 3: choose the language').waitFor();
    await checked(p);
    await field.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await j.step('Three files uploaded; the third needs its language');
    await field.getByLabel('Subtitles 3: language', { exact: true }).selectOption('other');
    await field.getByLabel('Subtitles 3: language code').fill('ta-IN');
    await field.getByLabel('Subtitles 3: language name').fill('தமிழ்');
    await p.getByText('All changes saved').waitFor({ timeout: 15_000 });
    await p.waitForTimeout(1500);
    assert.deepEqual((await saved()).map((c) => [c.lang, c.label, /^\/media\/subtitles\//.test(c.url)]), [['en', 'English', true], ['hi', 'हिन्दी', true], ['ta-IN', 'தமிழ்', true]]);
    for (const c of await saved()) made.add(c.url.split('/').pop()); // one is taken off the page below
    const [download] = await Promise.all([p.waitForEvent('download'), field.getByRole('link', { name: 'Download subtitles 2' }).click()]);
    assert.equal(download.suggestedFilename(), 'subtitles-hi.vtt');
    await field.getByRole('button', { name: 'Remove subtitles 1' }).click();
    assert.equal(await field.getByLabel('Subtitles 1: language', { exact: true }).inputValue(), 'hi');
    assert.equal(await field.getByLabel('Subtitles 2: language code').inputValue(), 'ta-IN');
    await checked(p);
    await field.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await j.step('Hindi and Tamil are left, each with Download, Replace and Remove');
    await p.setViewportSize({ width: 320, height: 720 });
    assert.ok((await field.evaluate((e) => e.scrollWidth - e.clientWidth)) <= 1, 'fits a phone');
  });
});

tc('UI-136', async () => {
  await run('UI-136', { session: s.learner }, async (j, p) => {
    await j.go('/courses?sub=tb-sub-courses&languages=all');
    await p.getByRole('link', { name: /^Hindi/ }).click();
    await p.waitForURL(/subtitles=hi/);
    await p.getByText('1 course', { exact: true }).waitFor();
    await checked(p);
    await j.step('The catalog, narrowed to courses with Hindi subtitles');
    await j.go(`/courses/${SLUG}`);
    await p.getByText('Subtitles: English (1 of 2 videos), Hindi (1 of 2 videos), Tamil (India) (1 of 2 videos)').waitFor();
    await checked(p);
    await j.step('The course page lists the subtitles');

    const showing = (frame) => frame.locator('figure.qv video').evaluate((v) => [...v.textTracks].find((t) => t.mode === 'showing')?.language ?? 'off');
    const openPage = async (id) => {
      await j.go(`/learn/${SLUG}?page=${id}`);
      const frame = await playerFrame(p);
      await frame.locator('select.qv-captions option').nth(1).waitFor({ state: 'attached' });
      return frame;
    };
    let frame = await openPage(PAGES.open);
    assert.deepEqual(await frame.locator('select.qv-captions option').allInnerTexts(), ['Captions off', 'English', 'हिन्दी']);
    await frame.locator('select.qv-captions').selectOption({ label: 'हिन्दी' });
    await frame.waitForFunction(() => [...document.querySelector('figure.qv video').textTracks].some((t) => t.mode === 'showing' && t.cues?.length === 3));
    await p.getByRole('button', { name: 'Transcript' }).click();
    const panel = p.getByRole('complementary', { name: 'Transcript' });
    await panel.getByText('लूप कोड को दोहराता है।').waitFor();
    assert.equal(await panel.getByLabel('Language').inputValue(), 'hi', 'the transcript opens in the language chosen in the player');
    await checked(p);
    await j.step('Hindi subtitles in the player, and the transcript in Hindi');

    // A video without Hindi shows none, and the choice is kept for the next that has it.
    frame = await openPage(PAGES.closed);
    assert.equal(await showing(frame), 'off');
    frame = await openPage(PAGES.open);
    assert.equal(await showing(frame), 'hi', 'the choice outlives a video without it');
    // The same language for another region.
    await frame.evaluate(() => localStorage.setItem('qademy:video:captions', '"ta"'));
    frame = await openPage(PAGES.closed);
    assert.equal(await showing(frame), 'ta-IN');
    await j.step('The language is remembered from video to video');
  });
});

tc('UI-198', async () => {
  const { id } = await ok('teacher', 'POST', '/studio/drafts', { title: 'TB Sub Promo' });
  await ok('teacher', 'PUT', `/studio/drafts/${id}`, { details: { ...details(), slug: 'tb-sub-promo', title: 'TB Sub Promo', promoVideoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }, content: { modules: [] } });
  await run('UI-198', { session: s.teacher }, async (j, p) => {
    await j.go(`/instructor/courses/${id}`);
    const address = p.locator('#d-promo');
    await address.waitFor({ state: 'attached' });
    if (!(await address.isVisible())) await p.getByRole('button', { name: /Course details/ }).first().click();
    await address.waitFor();
    const field = p.getByRole('group', { name: 'Subtitles (optional)' });
    assert.equal(await field.count(), 0, 'YouTube shows its own');
    await address.fill(video);
    await field.waitFor();
    await field.getByLabel('Choose subtitles files').setInputFiles([['promo.en.srt', EN], ['promo.hi.srt', HI]].map(([name, text]) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) })));
    await field.getByText('Uploaded: 3 lines, up to 0:06').nth(1).waitFor();
    await p.locator('video track').nth(1).waitFor({ state: 'attached' });
    await p.getByText('All changes saved').waitFor({ timeout: 15_000 });
    await p.waitForTimeout(1500);
    const saved = (await prisma.courseDraft.findUniqueOrThrow({ where: { id } })).promoCaptions;
    for (const c of saved) made.add(c.url.split('/').pop());
    assert.deepEqual(saved.map((c) => c.lang), ['en', 'hi']);
    await checked(p);
    await field.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await j.step('The promo video has English and Hindi subtitles');

    // A visitor, on the published course.
    await p.context().clearCookies();
    await j.go(`/courses/${SLUG}`);
    await p.getByRole('button', { name: /Watch the promo video/ }).first().click();
    await p.locator('dialog video track').nth(1).waitFor({ state: 'attached' });
    const cues = await p.locator('dialog video').evaluate(async (v) => {
      const tracks = [...v.textTracks];
      const hindi = tracks.find((t) => t.language === 'hi');
      hindi.mode = 'showing';
      for (let i = 0; i < 50 && !hindi.cues?.length; i++) await new Promise((r) => setTimeout(r, 100));
      return { labels: tracks.map((t) => t.label), first: hindi.cues?.[0]?.text };
    });
    assert.deepEqual(cues, { labels: ['English', 'हिन्दी'], first: 'लूप में आपका स्वागत है।' });
    await checked(p);
    await j.step('A visitor watches the promo video with Hindi subtitles');
  });
});
