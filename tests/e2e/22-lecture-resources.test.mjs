/**
 * Lecture downloads (FR-LRN-005, suite API-RES): an instructor attaches files (PDF, code, slides) to pages in the
 * course builder, and learners download them from those pages in the player: enrolled learners from every page,
 * everyone else from the free preview pages only.
 *
 * Uses the seeded test instructor, moderator and learner. The course is named tb-res-…, published into a tb-res
 * category, and removed afterwards with its folders, its enrolment and the files it uploaded. UI-39 runs after
 * API-RES-03, in the course it published.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { SESSION_COOKIE } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, playerFrame, saveEvidence } from './browser.mjs';
import { ALL_OK, API, api, assertStackUp, login, prisma, reseed, TEST_LEARNER, WEB } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const UPLOADS_DIR = resolve(process.env.UPLOADS_DIR || join(import.meta.dirname, '..', '..', 'apps', 'api', 'uploads'));
const SLUG = 'tb-res-course';

const s = {};
const ids = {};
let draftIds = [];
const uploaded = [];
const rid = () => Math.random().toString(36).slice(2, 14).padEnd(12, 'r');
const call = (who, method, path, body) => api(method, path, { session: s[who], body });
const cookie = (who) => (s[who] ? { cookie: `${SESSION_COOKIE}=${encodeURIComponent(s[who])}` } : {});

const PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n');
const CODE = Buffer.from('def greet(name):\n    return f"Hello, {name}!"\n');

/** POST a file to the draft's resources, as multipart, the way the builder does. */
async function upload(who, draftId, name, data, type = 'application/octet-stream') {
  const form = new FormData();
  form.append('file', new Blob([data], { type }), name);
  const res = await fetch(`${API}/studio/drafts/${draftId}/resources`, { method: 'POST', headers: cookie(who), body: form });
  const body = await res.json().catch(() => ({}));
  if (res.ok) uploaded.push(body.file);
  return { status: res.status, body };
}

/** GET a file through the site's own address (the web app passes /learn-player and /course-preview to the API). */
const fetchAs = (who, path) => fetch(`${WEB}${path}`, { headers: cookie(who), redirect: 'manual' });

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-res' } }, select: { id: true, content: true } });
  draftIds = [...new Set([...draftIds, ...drafts.map((d) => d.id)])];
  // The files this suite uploaded (named in its drafts, or remembered from the uploads).
  for (const d of drafts) for (const m of /** @type {any} */ (d.content)?.modules ?? []) for (const l of m.lessons ?? []) for (const p of l.pages ?? []) for (const r of p.resources ?? []) uploaded.push(r.file);
  for (const file of uploaded) rmSync(join(UPLOADS_DIR, 'resources', file), { force: true });
  await prisma.courseDraft.deleteMany({ where: { id: { in: draftIds } } });
  const courses = await prisma.course.findMany({ where: { slug: { startsWith: 'tb-res' } }, select: { id: true } });
  const courseIds = courses.map((c) => c.id);
  await prisma.lectureProgress.deleteMany({ where: { lecture: { section: { courseId: { in: courseIds } } } } });
  await prisma.enrollment.deleteMany({ where: { courseId: { in: courseIds } } });
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...courseIds, ...draftIds] } } });
  await prisma.course.deleteMany({ where: { id: { in: courseIds } } }); // sections, lectures and resources go with it
  await prisma.notification.deleteMany({ where: { type: { startsWith: 'course.' }, link: { contains: 'tb-res' } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-res' }, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-res' } } });
  if (COURSES_DIR && existsSync(COURSES_DIR)) for (const name of readdirSync(COURSES_DIR)) if (name.startsWith('tb-res')) rmSync(join(COURSES_DIR, name), { recursive: true, force: true });
  if (PREVIEWS_DIR && existsSync(PREVIEWS_DIR)) for (const id of draftIds) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
}

before(async () => {
  await assertStackUp();
  await reseed();
  await removeTestData();
  for (const [who, email, password] of [
    ['teacher', TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password],
    ['mod', TEST_MODERATOR.email, TEST_MODERATOR.password],
    ['learner', TEST_LEARNER.email, TEST_LEARNER.passwordTimeline.at(-1)],
  ]) {
    const res = await login(email, password);
    assert.equal(res.status, 200, `log in as ${email}`);
    s[who] = res.session.value;
  }
  Object.assign(ids, { m1: rid(), l1: rid(), l2: rid(), free: rid(), paid: rid(), quiz: rid() });
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeTestData();
  await prisma.$disconnect();
});

/** One module: a free preview page with the slides, a code page with the code file, and a quiz. */
const content = (freeFiles, paidFiles) => ({
  modules: [
    {
      id: ids.m1,
      title: 'Module 1: Resources',
      lessons: [
        { id: ids.l1, title: '1.1 Start here', pages: [{ id: ids.free, title: 'Welcome', kind: 'text', markdown: 'Download the slides below.', resources: freeFiles }] },
        {
          id: ids.l2,
          title: '1.2 Practice',
          pages: [
            { id: ids.paid, title: 'Greeting code', kind: 'code', markdown: 'Download the starter code.', code: 'print(1)', resources: paidFiles },
            { id: ids.quiz, title: 'Check yourself', kind: 'quiz', markdown: '', quiz: { kind: 'Quiz', minutes: 0, pass: 70, questions: [{ q: 'Is 1 + 1 two?', options: ['Yes', 'No'], answer: [0] }] } },
          ],
        },
      ],
    },
  ],
});
const details = (over = {}) => ({
  slug: SLUG,
  title: 'TB Resources Course',
  subtitle: 'A course with files to download.',
  description: 'Every page of this course comes with something to download: slides, starter code and notes for the exercises.',
  level: 'BEGINNER',
  outcomes: ['Download the slides', 'Download the starter code'],
  requirements: [],
  priceMinor: 0,
  codeLanguage: 'PYTHON',
  previewPages: 1,
  categoryId: null,
  ...over,
});

tc('API-RES-01', async () => {
  const draft = await call('teacher', 'POST', '/studio/drafts', { title: 'TB Resources Course' });
  assert.equal(draft.status, 201, JSON.stringify(draft.body));
  ids.draft = draft.body.id;
  draftIds.push(ids.draft);

  // A PDF and a Python file are stored under new names and come back as downloads for a page.
  const slides = await upload('teacher', ids.draft, 'Week 1 slides — intro.pdf', PDF, 'application/pdf');
  assert.equal(slides.status, 200, JSON.stringify(slides.body));
  assert.equal(slides.body.name, 'Week 1 slides — intro.pdf', 'the name keeps its non-ASCII characters');
  assert.equal(slides.body.size, PDF.length);
  assert.match(slides.body.file, /^[a-f0-9]{24}\.pdf$/);
  assert.ok(existsSync(join(UPLOADS_DIR, 'resources', slides.body.file)), 'the file is stored');
  const code = await upload('teacher', ids.draft, 'greet.py', CODE, 'text/x-python');
  assert.equal(code.status, 200, JSON.stringify(code.body));
  assert.match(code.body.file, /^[a-f0-9]{24}\.py$/);
  ids.slides = slides.body;
  ids.code = code.body;

  // Saved on the pages; a renamed download keeps its file's extension; a made-up file name is refused.
  const saved = await call('teacher', 'PUT', `/studio/drafts/${ids.draft}`, { details: details(), content: content([ids.slides], [{ ...ids.code, name: 'Starter code' }]) });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.deepEqual(saved.body.content.modules[0].lessons[0].pages[0].resources, [ids.slides]);
  assert.equal(saved.body.content.modules[0].lessons[1].pages[0].resources[0].name, 'Starter code.py');
  const forged = await call('teacher', 'PUT', `/studio/drafts/${ids.draft}`, { details: details(), content: content([{ ...ids.slides, file: '../../.env' }], []) });
  assert.equal(forged.status, 400, 'a download must name a file uploaded to Qademy');

  // The preview lists them under their pages and serves them as attachments.
  const js = await (await fetchAs('teacher', `/course-preview/${ids.draft}/content.js`)).text();
  assert.match(js, /qademy-downloads/);
  assert.ok(js.includes(`resources/${ids.slides.file}`), 'the slides are listed');
  assert.ok(js.includes(`resources/${ids.code.file}`), 'the code is listed');
  const got = await fetchAs('teacher', `/course-preview/${ids.draft}/resources/${ids.slides.file}`);
  assert.equal(got.status, 200);
  assert.equal(got.headers.get('content-type'), 'application/pdf');
  assert.match(got.headers.get('content-disposition'), /^attachment; filename="Week 1 slides _ intro\.pdf"; filename\*=UTF-8''Week%201%20slides%20%E2%80%94%20intro\.pdf$/);
  assert.equal(got.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(Buffer.from(await got.arrayBuffer()), PDF);
  const py = await fetchAs('teacher', `/course-preview/${ids.draft}/resources/${ids.code.file}`);
  assert.match(py.headers.get('content-type'), /^text\/plain/, 'code is sent as plain text, never as something to run');
  assert.equal((await fetchAs('learner', `/course-preview/${ids.draft}/resources/${ids.slides.file}`)).status, 404, 'a learner cannot open the preview');
});

tc('API-RES-02', async () => {
  // Wrong types, empty files and other people's drafts are refused, and nothing is stored for them.
  const before = existsSync(join(UPLOADS_DIR, 'resources')) ? readdirSync(join(UPLOADS_DIR, 'resources')).length : 0;
  const exe = await upload('teacher', ids.draft, 'setup.exe', Buffer.from('MZ'));
  assert.equal(exe.status, 400);
  assert.equal(exe.body.code, 'RESOURCE_TYPE');
  const svg = await upload('teacher', ids.draft, 'diagram.svg', Buffer.from('<svg onload="alert(1)"/>'));
  assert.equal(svg.body.code, 'RESOURCE_TYPE', 'files a browser would run, such as SVG, are refused');
  const none = await upload('teacher', ids.draft, 'README', Buffer.from('notes'));
  assert.equal(none.body.code, 'RESOURCE_TYPE');
  const empty = await upload('teacher', ids.draft, 'empty.pdf', Buffer.alloc(0));
  assert.equal(empty.status, 400);
  assert.equal(empty.body.code, 'RESOURCE_EMPTY');
  assert.equal((await upload('learner', ids.draft, 'notes.pdf', PDF)).status, 403, 'learners cannot upload');
  assert.equal((await upload(null, ids.draft, 'notes.pdf', PDF)).status, 401, 'nor can visitors');
  assert.equal((await upload('teacher', 'nosuchdraft000', 'notes.pdf', PDF)).status, 404);
  const noFile = await fetch(`${API}/studio/drafts/${ids.draft}/resources`, { method: 'POST', headers: cookie('teacher'), body: new FormData() });
  assert.equal(noFile.status, 400);
  const after = existsSync(join(UPLOADS_DIR, 'resources')) ? readdirSync(join(UPLOADS_DIR, 'resources')).length : 0;
  assert.equal(after, before, 'nothing was stored');
});

tc('API-RES-03', async () => {
  // Publish the course: submitted, approved into a tb-res category.
  let cats = await call('mod', 'POST', '/admin/categories', { name: 'Tb Res Top' });
  assert.equal(cats.status, 201, JSON.stringify(cats.body));
  const top = cats.body.find((c) => c.slug === 'tb-res-top').id;
  cats = await call('mod', 'POST', '/admin/categories', { name: 'Tb Res Sub', parentId: top });
  const sub = cats.body.find((c) => c.id === top).children.find((c) => c.slug === 'tb-res-sub').id;
  const saved = await call('teacher', 'PUT', `/studio/drafts/${ids.draft}`, { details: details({ categoryId: sub }), content: content([ids.slides], [ids.code]) });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  const submitted = await call('teacher', 'POST', `/studio/drafts/${ids.draft}/submit`);
  assert.equal(submitted.status, 200, JSON.stringify(submitted.body));
  assert.equal((await upload('teacher', ids.draft, 'late.pdf', PDF)).status, 409, 'no uploads while the course is in review');
  const approved = await call('mod', 'POST', `/admin/review/drafts/${ids.draft}/approve`, { checklist: ALL_OK, categoryId: sub });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));

  // The lectures have their downloads as Resource rows.
  const lectures = await prisma.lecture.findMany({ where: { sourceKey: { in: [`${SLUG}/${ids.free}`, `${SLUG}/${ids.paid}`] } }, include: { resources: true } });
  const bySource = Object.fromEntries(lectures.map((l) => [l.sourceKey, l]));
  assert.deepEqual(bySource[`${SLUG}/${ids.free}`].resources.map((r) => [r.name, r.fileKey, r.sizeBytes]), [[ids.slides.name, ids.slides.file, PDF.length]]);
  assert.deepEqual(bySource[`${SLUG}/${ids.paid}`].resources.map((r) => r.fileKey), [ids.code.file]);

  const player = (who, file) => fetchAs(who, `/learn-player/${SLUG}/${file}`);

  // A visitor sees and gets the free preview page's slides, but not the code of a page that is part of the full course.
  const guestJs = await (await player(null, 'content.js')).text();
  assert.ok(guestJs.includes(`resources/${ids.slides.file}`), 'a visitor sees the preview page\'s download');
  assert.ok(!guestJs.includes(ids.code.file), 'a locked page lists nothing');
  assert.equal((await player(null, `resources/${ids.slides.file}`)).status, 200);
  const locked = await player(null, `resources/${ids.code.file}`);
  assert.equal(locked.status, 404, 'a locked page\'s download is refused');
  assert.equal((await locked.json()).code, 'RESOURCE_NOT_FOUND');
  // Signed in but not enrolled: the same.
  assert.equal((await player('learner', `resources/${ids.code.file}`)).status, 404);

  // Enrolled: every page's downloads.
  const enrolled = await call('learner', 'POST', '/learning/enrollments', { slug: SLUG });
  assert.ok([200, 201].includes(enrolled.status), JSON.stringify(enrolled.body));
  const js = await (await player('learner', 'content.js')).text();
  assert.ok(js.includes(`resources/${ids.code.file}`), 'an enrolled learner sees the code page\'s download');
  const got = await player('learner', `resources/${ids.code.file}`);
  assert.equal(got.status, 200);
  assert.match(got.headers.get('content-disposition'), /filename="greet\.py"/);
  assert.equal(got.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(Buffer.from(await got.arrayBuffer()), CODE);

  // Only files listed on the course's pages are served: not another course's, not made-up names, not paths.
  assert.equal((await player('learner', 'resources/0123456789abcdef01234567.pdf')).status, 404);
  assert.equal((await player('learner', 'resources/..%2F..%2F.env')).status, 404);
  assert.equal((await player('learner', `resources/${ids.slides.file.replace('.pdf', '.PDF')}`)).status, 404);
});

/** Run a browser journey and always close it, also when a check fails. */
async function run(id, session, fn) {
  const j = await journey(id, { session });
  try {
    await fn(j);
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
}

tc('UI-39', async () => {
  // The instructor attaches a file to a page in the builder, renames it and saves.
  const made = await call('teacher', 'POST', '/studio/drafts', { title: 'TB Resources UI' });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  draftIds.push(made.body.id);
  const page = { id: rid(), title: 'Read me', kind: 'text', markdown: 'Notes for this lesson.' };
  const draft = { modules: [{ id: rid(), title: 'Module 1', lessons: [{ id: rid(), title: '1.1 Notes', pages: [page] }] }] };
  const saved = await call('teacher', 'PUT', `/studio/drafts/${made.body.id}`, { details: details({ slug: 'tb-res-ui', title: 'TB Resources UI' }), content: draft });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));

  await run('UI-39', s.teacher, async (j) => {
    const { page: p } = j;
    await j.go(`/instructor/courses/${made.body.id}`);
    const box = p.getByRole('group', { name: 'Downloads (optional)' });
    await box.waitFor();
    await box.scrollIntoViewIfNeeded();
    await j.step('Builder: the page has a Downloads section with "+ Add a file"');

    // A file type learners can't be given is refused in the page, before any upload.
    await box.getByLabel('Choose files to add as downloads').setInputFiles({ name: 'tool.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('MZ') });
    await box.getByRole('alert').filter({ hasText: 'learners can’t be given .exe files' }).waitFor();
    await j.step('Choose tool.exe: refused, with the kinds of file that can be added');

    await box.getByLabel('Choose files to add as downloads').setInputFiles({ name: 'Lesson notes.pdf', mimeType: 'application/pdf', buffer: PDF });
    const name = box.getByRole('textbox', { name: 'Download 1: name' });
    await name.waitFor();
    assert.equal(await name.inputValue(), 'Lesson notes.pdf');
    assert.match(await box.innerText(), /PDF, \d+ B/);
    assert.equal(await box.getByRole('alert').count(), 0, 'the earlier message is gone');
    await name.fill('Lesson 1 notes.pdf');
    await p.keyboard.press('Control+s');
    await p.getByText('All changes saved').waitFor();
    const after = await call('teacher', 'GET', `/studio/drafts/${made.body.id}`);
    const files = after.body.content.modules[0].lessons[0].pages[0].resources;
    assert.equal(files?.length, 1, 'the draft has the download');
    assert.equal(files[0].name, 'Lesson 1 notes.pdf');
    assert.match(files[0].file, /^[a-f0-9]{24}\.pdf$/);
    uploaded.push(files[0].file);
    await j.step('Upload "Lesson notes.pdf", rename it and save: the draft has it');

    // The enrolled learner (API-RES-03) sees the code page's download in the player and downloads it.
    await j.context.clearCookies();
    await j.context.addCookies([{ name: SESSION_COOKIE, value: s.learner, url: WEB }]);
    await j.go(`/learn/${SLUG}?page=${ids.paid}`);
    const frame = await playerFrame(p);
    const list = frame.getByRole('region', { name: 'Downloads' });
    await list.waitFor();
    await list.scrollIntoViewIfNeeded();
    const link = list.getByRole('link', { name: 'greet.py' });
    assert.ok(await link.isVisible(), 'the code page lists its download');
    assert.match(await list.innerText(), /PY, \d+ B/);
    const [file] = await Promise.all([p.waitForEvent('download'), link.click()]);
    assert.equal(file.suggestedFilename(), 'greet.py');
    const path = await file.path();
    assert.deepEqual(readFileSync(path), CODE);
    await j.step('Learner: the code page lists greet.py under Downloads; clicking it downloads the file');
  });
});
