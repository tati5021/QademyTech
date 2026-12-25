/**
 * A course's thumbnail, promo video and teaching language (FR-INS-005): uploading and checking the picture, carrying
 * all three from the draft through review to the published course, and what instructors, reviewers and visitors see
 * (API-INS-26, API-INS-27, UI-69 and UI-70).
 *
 * Uses the seeded test instructor and moderator. Courses are named tb-med-… and are removed afterwards, with their
 * pictures. The videos come from a local server (scripts/video-fixtures.mjs).
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { COURSE_THUMBNAIL, THUMBNAIL } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { makeVideoFixtures, serveFixtures } from '../scripts/video-fixtures.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { ALL_OK, API, api, assertStackUp, cleanUp, createAccount, login, prisma, WEB } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const UPLOADS_DIR = resolve(process.env.UPLOADS_DIR ?? fileURLToPath(new URL('../../apps/api/uploads', import.meta.url)));
const FIXTURES = join(tmpdir(), 'qademy-test-videos');
const SLUG = 'tb-med-course';
const YOUTUBE = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const rid = () => Math.random().toString(36).slice(2, 14).padEnd(12, 'm');

const s = {};
let server, files, sub;
const call = (who, method, path, body) => api(method, path, { session: s[who], body });

const details = (over = {}) => ({
  slug: SLUG, title: 'TB Media Course', subtitle: 'A course with a picture and a promo video.',
  description: 'A course made by the tests, with a thumbnail, a promo video and a teaching language.',
  level: 'BEGINNER', outcomes: ['See the picture'], requirements: [], priceMinor: 0, codeLanguage: 'NONE', previewPages: 1, categoryId: sub.id, ...over,
});
const content = () => ({ modules: [{ id: rid(), title: 'Module 1', lessons: [{ id: rid(), title: 'Lesson 1', pages: [{ id: rid(), title: 'Page 1', kind: 'text', markdown: 'Some text.' }] }] }] });

/** A picture with a big circle in it, in any format and size. */
const picture = (width = 1600, height = 1200, format = 'jpeg') =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#7c3aed"/><circle cx="50%" cy="50%" r="${Math.min(width, height) / 4}" fill="#fde047"/></svg>`))
    .withMetadata({ exif: { IFD0: { Copyright: 'secret-place' } } })
    .toFormat(format)
    .toBuffer();

async function upload(who, draftId, buffer, name = 'cover.jpg') {
  const form = new FormData();
  if (buffer) form.append('image', new Blob([buffer]), name);
  const headers = { Origin: WEB, ...(s[who] ? { Cookie: `qademy_session=${encodeURIComponent(s[who])}` } : {}) };
  const res = await fetch(`${API}/studio/drafts/${draftId}/thumbnail`, { method: 'POST', headers, body: form });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
async function newDraft() {
  const res = await call('teacher', 'POST', '/studio/drafts', { title: 'TB Media Course' });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  await prisma.courseDraft.update({ where: { id: res.body.id }, data: { slug: `tb-med-${rid()}` } });
  return res.body.id;
}
const save = (id, d, c = content()) => call('teacher', 'PUT', `/studio/drafts/${id}`, { details: d, content: c });
async function publish(id) {
  const sent = await call('teacher', 'POST', `/studio/drafts/${id}/submit`);
  assert.equal(sent.status, 200, JSON.stringify(sent.body));
  const approved = await call('mod', 'POST', `/admin/review/drafts/${id}/approve`, { checklist: ALL_OK, categoryId: sub.id });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
}

async function removeTestData() {
  const where = { slug: { startsWith: 'tb-med' } };
  const drafts = (await prisma.courseDraft.findMany({ where, select: { id: true } })).map((d) => d.id);
  const courses = (await prisma.course.findMany({ where, select: { id: true } })).map((c) => c.id);
  await prisma.enrollment.deleteMany({ where: { courseId: { in: courses } } });
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...courses, ...drafts] } } });
  await prisma.videoAsset.deleteMany({ where: { draftId: { in: drafts } } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: drafts } } });
  await prisma.course.deleteMany({ where: { id: { in: courses } } });
  if (courses.length) await prisma.notification.deleteMany({ where: { type: { startsWith: 'course.' }, user: { email: { in: [TEST_INSTRUCTOR.email, TEST_MODERATOR.email] } } } });
  await prisma.category.deleteMany({ where: { ...where, parentId: { not: null } } });
  await prisma.category.deleteMany({ where });
  if (COURSES_DIR) rmSync(join(COURSES_DIR, 'tb-med-topic'), { recursive: true, force: true });
  if (PREVIEWS_DIR) for (const id of drafts) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
  const pictures = join(UPLOADS_DIR, 'courses');
  if (existsSync(pictures)) for (const f of readdirSync(pictures)) if (drafts.some((id) => f.startsWith(`${id}-`))) rmSync(join(pictures, f));
}

before(async () => {
  await assertStackUp();
  await removeTestData();
  files = await makeVideoFixtures(FIXTURES);
  server = await serveFixtures(FIXTURES);
  for (const [who, account] of [['teacher', TEST_INSTRUCTOR], ['mod', TEST_MODERATOR]]) {
    const res = await login(account.email, account.password);
    assert.equal(res.status, 200, `log in as ${account.email}`);
    s[who] = res.session.value;
  }
  s.learner = (await createAccount('media')).session;
  const top = await prisma.category.create({ data: { name: 'Tb Med Topic', slug: 'tb-med-topic' } });
  sub = await prisma.category.create({ data: { name: 'Tb Med Pictures', slug: 'tb-med-pictures', parentId: top.id } });
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await server?.close();
  await removeTestData();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-INS-26', async () => {
  const id = await newDraft();
  // Any shape and any of the three formats becomes a 1280 x 720 WebP without the metadata, which anyone can see.
  for (const [w, h, format] of [[1600, 1200, 'jpeg'], [700, 1400, 'png'], [THUMBNAIL.minWidth, THUMBNAIL.minHeight, 'webp']]) {
    const res = await upload('teacher', id, await picture(w, h, format));
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.match(res.body.url, COURSE_THUMBNAIL);
    const got = await fetch(`${WEB}${res.body.url}`);
    assert.deepEqual([got.status, got.headers.get('content-type')], [200, 'image/webp']);
    const bytes = Buffer.from(await got.arrayBuffer());
    const meta = await sharp(bytes).metadata();
    assert.deepEqual([meta.width, meta.height, meta.format, meta.exif], [1280, 720, 'webp', undefined]);
    assert.ok(!bytes.includes('secret-place'));
  }
  const refused = async (buffer, status, code) => {
    const res = await upload('teacher', id, buffer);
    assert.deepEqual([res.status, res.body.code], [status, code], JSON.stringify(res.body));
  };
  await refused(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"/>'), 400, 'THUMBNAIL_NOT_IMAGE');
  await refused(Buffer.from('not a picture'), 400, 'THUMBNAIL_NOT_IMAGE');
  await refused(await picture(1280, 720, 'gif'), 400, 'THUMBNAIL_NOT_IMAGE');
  await refused((await picture()).subarray(0, 3000), 400, 'THUMBNAIL_NOT_IMAGE'); // cut off half way
  await refused(await picture(639, 400), 400, 'THUMBNAIL_TOO_SMALL');
  await refused(Buffer.alloc(0), 400, 'NO_FILE');
  await refused(null, 400, 'NO_FILE');
  assert.equal((await upload('teacher', id, Buffer.alloc(THUMBNAIL.bytes + 1))).status, 413);
  // Only its instructor, and only while it can be changed.
  const good = await picture();
  assert.equal((await upload('nobody', id, good)).status, 401);
  assert.equal((await upload('learner', id, good)).status, 403);
  assert.equal((await upload('teacher', 'nosuchdraft', good)).status, 404);
  await prisma.courseDraft.update({ where: { id }, data: { status: 'IN_REVIEW' } });
  assert.equal((await upload('teacher', id, good)).status, 409);
  await prisma.courseDraft.update({ where: { id }, data: { status: 'DRAFT' } });
  // A draft only takes a picture that was uploaded to Qademy.
  for (const thumbnailUrl of ['https://example.com/a.webp', '/media/courses/../avatars/x.webp', `/media/courses/${id}-${'0'.repeat(16)}.webp`]) {
    assert.equal((await save(id, details({ slug: 'tb-med-refused', thumbnailUrl }))).status, 400, thumbnailUrl);
  }
});

tc('API-INS-27', async (t) => {
  if (!COURSES_DIR) return t.skip('COURSES_DIR is not set, so a course cannot be published');
  const id = await newDraft();
  const { url } = (await upload('teacher', id, await picture())).body;

  // Kept as typed while it is a draft, but it can't be submitted like that; nor with a video still being processed.
  assert.equal((await save(id, details({ promoVideoUrl: 'javascript:alert(1)' }))).status, 200);
  const bad = await call('teacher', 'POST', `/studio/drafts/${id}/submit`);
  assert.equal(bad.status, 400);
  assert.ok(bad.body.problems.some((p) => p.startsWith('Promo video: Use a YouTube or Vimeo link')), JSON.stringify(bad.body));
  const videoId = 'ab'.repeat(12);
  const teacher = await prisma.user.findUniqueOrThrow({ where: { email: TEST_INSTRUCTOR.email } });
  await prisma.videoAsset.create({ data: { id: videoId, ownerId: teacher.id, draftId: id, originalName: 'promo.mp4', sizeBytes: 10, receivedBytes: 10, status: 'PROCESSING', progress: 40, renditions: [] } });
  await save(id, details({ promoVideoUrl: `/media/videos/${videoId}/master.m3u8` }));
  const busy = await call('teacher', 'POST', `/studio/drafts/${id}/submit`);
  assert.deepEqual(busy.body.problems, ['Promo video: the video is still being processed (40%). Submit the course when it is ready.']);
  assert.equal((await save(id, details({ language: 'xx' }))).status, 400, 'a language that is not in the list');

  const body = content();
  const saved = await save(id, details({ thumbnailUrl: url, promoVideoUrl: ` ${YOUTUBE} `, language: 'hi' }), body);
  assert.deepEqual([saved.status, saved.body.thumbnailUrl, saved.body.promoVideoUrl, saved.body.language], [200, url, YOUTUBE, 'hi']);
  // A save that leaves them out changes none of them.
  assert.equal((await save(id, details({ promoVideoUrl: null, language: null }), body)).status, 200);
  const kept = await save(id, details(), body);
  assert.deepEqual([kept.body.thumbnailUrl, kept.body.promoVideoUrl, kept.body.language], [url, YOUTUBE, 'hi']);
  await publish(id);

  const course = (await api('GET', `/catalog/courses/${SLUG}`)).body;
  assert.deepEqual([course.thumbnailUrl, course.promoVideoUrl, course.language], [url, YOUTUBE, 'hi']);
  const hindi = (await api('GET', '/catalog/courses?language=hi')).body.courses.find((c) => c.slug === SLUG);
  assert.equal(hindi.thumbnailUrl, url, 'found by its language, with its picture');
  assert.equal((await api('GET', '/catalog/courses?language=en')).body.courses.some((c) => c.slug === SLUG), false);
  assert.equal((await call('learner', 'POST', '/learning/enrollments', { slug: SLUG })).status, 200);
  assert.equal((await call('learner', 'GET', '/learning/my-courses')).body.find((c) => c.slug === SLUG).thumbnailUrl, url);

  // A change starts from them; taking them off is published like any other change, and not before.
  const edit = (await call('teacher', 'POST', `/studio/courses/${SLUG}/edit`)).body;
  assert.deepEqual([edit.thumbnailUrl, edit.promoVideoUrl, edit.language], [url, YOUTUBE, 'hi']);
  assert.equal((await save(edit.id, details({ thumbnailUrl: null, promoVideoUrl: '', language: 'en' }), edit.content)).status, 200);
  assert.equal((await api('GET', `/catalog/courses/${SLUG}`)).body.thumbnailUrl, url, 'learners still see the approved version');
  await publish(edit.id);
  const after = (await api('GET', `/catalog/courses/${SLUG}`)).body;
  assert.deepEqual([after.thumbnailUrl, after.promoVideoUrl, after.language], [null, null, 'en']);
});

/** Run a browser journey and always close it, also when a check fails. */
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
/** Whether a picture has really loaded, at its full size. */
/** The picture shows, 16:9 and no bigger than the 1280 pixels kept: pages get one sized for the screen (NFR-007). */
const assertShown = async (img) => {
  await img.scrollIntoViewIfNeeded();
  const [w, h] = await img.evaluate(async (el) => (await el.decode(), [el.naturalWidth, el.naturalHeight]));
  assert.ok(w > 0 && w <= 1280 && Math.abs(w / h - 16 / 9) < 0.02, `${w} x ${h}`);
};
const playing = async (video) => {
  for (let i = 0; i < 50; i++) {
    if ((await video.evaluate((v) => v.currentTime)) > 0.3) return true;
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
};

let uiDraft;
tc('UI-69', async () => {
  uiDraft = await newDraft();
  await save(uiDraft, details({ slug: 'tb-med-ui' }));
  await run('UI-69', { session: s.teacher }, async (j) => {
    const { page: p } = j;
    await j.go(`/instructor/courses/${uiDraft}`);
    const box = p.locator('#details-body');
    if (!(await p.getByLabel('Course title').isVisible())) await p.getByRole('button', { name: /Course details/ }).first().click();
    await p.getByLabel('Course title').waitFor();
    const preview = p.getByTestId('thumbnail-preview');
    await preview.scrollIntoViewIfNeeded();
    assert.equal(await preview.locator('svg').count(), 1, 'the drawn picture, without a thumbnail');
    await j.step('Course details: no thumbnail yet, so the drawn picture shows');

    const picker = p.getByLabel('Choose a thumbnail to upload');
    await picker.setInputFiles({ name: 'small.png', mimeType: 'image/png', buffer: await picture(300, 200, 'png') });
    await p.getByText('small.png: The picture is 300 × 200 pixels.').waitFor();
    await j.step('Choose a 300 × 200 picture: refused, with the size it needs');
    await picker.setInputFiles({ name: 'cover.jpg', mimeType: 'image/jpeg', buffer: await picture() });
    await preview.locator('img').waitFor();
    await assertShown(preview.locator('img'));

    const promo = p.getByLabel('Promo video', { exact: true });
    await promo.fill('https://example.com/promo');
    await box.getByText('Use a YouTube or Vimeo link').waitFor();
    await promo.fill(`${server.base}/${files.master}`);
    const video = box.locator('video');
    await video.waitFor();
    await video.evaluate((v) => ((v.muted = true), v.play()));
    assert.ok(await playing(video), 'the stream plays in the builder');
    await video.evaluate((v) => v.pause());
    await box.getByLabel('Course language').selectOption('hi');
    await video.scrollIntoViewIfNeeded();
    await j.step('Upload a 1600 × 1200 picture (cropped to 16:9), and give a promo video: it plays here');

    await p.keyboard.press('Control+s');
    await p.getByText('All changes saved').waitFor();
    const row = await prisma.courseDraft.findUniqueOrThrow({ where: { id: uiDraft } });
    assert.match(row.thumbnailUrl, COURSE_THUMBNAIL);
    assert.deepEqual([row.promoVideoUrl, row.language], [`${server.base}/${files.master}`, 'hi']);
    // Removing is one undo step.
    await p.getByRole('button', { name: 'Remove thumbnail' }).click();
    assert.equal(await preview.locator('svg').count(), 1);
    await p.getByRole('button', { name: 'Undo' }).click();
    await preview.locator('img').waitFor();
    await p.keyboard.press('Control+s');
    await p.getByText('All changes saved').waitFor();
  });
});

tc('UI-70', async (t) => {
  if (!COURSES_DIR) return t.skip('COURSES_DIR is not set, so a course cannot be published');
  assert.equal((await call('teacher', 'POST', `/studio/drafts/${uiDraft}/submit`)).status, 200);
  await run('UI-70', { session: s.mod }, async (j) => {
    const { page: p } = j;
    await j.go(`/admin/review/${uiDraft}`);
    const aside = p.locator('aside');
    await assertShown(aside.locator('img').first());
    await aside.locator('video').waitFor();
    assert.ok(await aside.getByText('Hindi').isVisible());
    await j.step('The reviewer sees the thumbnail, the promo video and the course language');
    assert.equal((await call('mod', 'POST', `/admin/review/drafts/${uiDraft}/approve`, { checklist: ALL_OK, categoryId: sub.id })).status, 200);

    // A visitor who isn't signed in.
    await p.context().clearCookies();
    await j.go('/courses?category=tb-med-topic');
    // The card's title is its link, stretched over the card (FR-DSC-006 put a wishlist heart on it).
    const link = p.locator('main a[href="/courses/tb-med-ui"]').first();
    const card = p.locator('main article').filter({ has: p.locator('a[href="/courses/tb-med-ui"]') }).first();
    await assertShown(card.locator('img'));
    await j.step('A visitor finds the course in the catalog: its card has the picture');
    await link.click();
    await p.waitForURL('**/courses/tb-med-ui');
    await settle(p);
    const play = p.getByRole('button', { name: 'Watch the promo video of TB Media Course' });
    await assertShown(play.locator('img'));
    assert.equal(await p.locator('video').count(), 0, 'nothing is loaded before it is asked for');
    assert.ok(await p.getByText('Hindi', { exact: false }).first().isVisible());
    await j.step('The course page: the picture, with "Watch the promo video" on it');

    await play.click();
    const dialog = p.getByRole('dialog', { name: 'Promo video: TB Media Course' });
    await dialog.waitFor();
    assert.ok(await playing(dialog.locator('video')), 'it plays straight away');
    await j.step('Click it: the promo video opens and plays, without signing in');
    await p.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    assert.equal(await p.locator('video').count(), 0, 'and stops when closed');
    await play.click();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await dialog.waitFor({ state: 'detached' });

    // A YouTube promo shows in YouTube's own player.
    await prisma.course.update({ where: { slug: 'tb-med-ui' }, data: { promoVideoUrl: YOUTUBE } });
    await p.reload();
    await settle(p);
    assert.equal(await p.locator('iframe').count(), 0, 'nothing from YouTube before it is asked for');
    await play.click();
    assert.equal(await dialog.locator('iframe').getAttribute('src'), 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1');
  });
});
