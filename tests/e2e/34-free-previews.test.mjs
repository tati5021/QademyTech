/**
 * Free previews chosen page by page (FR-INS-004, FR-DSC-005): publishing them, what guests can and can't open, keeping
 * them in a later edit, and marking them in the course builder (API-INS-28, UI-71 and UI-72).
 *
 * Uses the seeded test instructor and moderator. Courses are named tb-fre-… and are removed afterwards.
 */
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, playerFrame, saveEvidence, settle } from './browser.mjs';
import { ALL_OK, API, api, assertStackUp, login, prisma, WEB } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const UPLOADS_DIR = resolve(process.env.UPLOADS_DIR ?? fileURLToPath(new URL('../../apps/api/uploads', import.meta.url)));
const NO_DIR = 'COURSES_DIR is not set, so a course cannot be published';
const rid = () => Math.random().toString(36).slice(2, 14).padEnd(12, 'f');

const s = {};
const uploaded = [];
let sub;
const call = (who, method, path, body) => api(method, path, { session: s[who], body });

const details = (slug, over = {}) => ({
  slug, title: 'TB Free Pages', subtitle: 'A course with free pages here and there.',
  description: 'A course made by the tests, with free previews that the instructor chose page by page.',
  level: 'BEGINNER', outcomes: ['Open the free pages'], requirements: [], priceMinor: 50000, codeLanguage: 'NONE', previewPages: 2, categoryId: sub.id, ...over,
});
/** Five pages in two modules. Page n says "Text number n." */
const content = (marks = {}, files = {}) => {
  const page = (n) => ({ id: rid(), title: `Topic ${n}`, kind: 'text', markdown: `Text number ${n}.`, ...(marks[n] === undefined ? {} : { preview: marks[n] }), ...(files[n] ? { resources: [files[n]] } : {}) });
  return {
    modules: [
      { id: rid(), title: 'Basics', lessons: [{ id: rid(), title: 'Start', pages: [page(1), page(2), page(3)] }] },
      { id: rid(), title: 'Further', lessons: [{ id: rid(), title: 'Go on', pages: [page(4), page(5)] }] },
    ],
  };
};
const pagesOf = (c) => c.modules.flatMap((m) => m.lessons.flatMap((l) => l.pages));

async function newDraft() {
  const res = await call('teacher', 'POST', '/studio/drafts', { title: 'TB Free Pages' });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  await prisma.courseDraft.update({ where: { id: res.body.id }, data: { slug: `tb-fre-${rid()}` } });
  return res.body.id;
}
async function save(id, d, c) {
  const res = await call('teacher', 'PUT', `/studio/drafts/${id}`, { details: d, content: c });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body;
}
const submit = async (id) => {
  const res = await call('teacher', 'POST', `/studio/drafts/${id}/submit`);
  assert.equal(res.status, 200, JSON.stringify(res.body));
};
const approve = async (id) => {
  const res = await call('mod', 'POST', `/admin/review/drafts/${id}/approve`, { checklist: ALL_OK, categoryId: sub.id });
  assert.equal(res.status, 200, JSON.stringify(res.body));
};
async function upload(draftId, name) {
  const form = new FormData();
  form.append('file', new Blob([`notes in ${name}`]), name);
  const res = await fetch(`${API}/studio/drafts/${draftId}/resources`, { method: 'POST', headers: { Origin: WEB, Cookie: `qademy_session=${encodeURIComponent(s.teacher)}` }, body: form });
  const body = await res.json();
  assert.ok(res.ok, JSON.stringify(body));
  uploaded.push(body.file);
  return body;
}

async function removeTestData() {
  const where = { slug: { startsWith: 'tb-fre' } };
  const drafts = (await prisma.courseDraft.findMany({ where, select: { id: true } })).map((d) => d.id);
  const courses = (await prisma.course.findMany({ where, select: { id: true } })).map((c) => c.id);
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...courses, ...drafts] } } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: drafts } } });
  await prisma.course.deleteMany({ where: { id: { in: courses } } });
  if (courses.length) await prisma.notification.deleteMany({ where: { type: { startsWith: 'course.' }, user: { email: { in: [TEST_INSTRUCTOR.email, TEST_MODERATOR.email] } } } });
  await prisma.category.deleteMany({ where: { ...where, parentId: { not: null } } });
  await prisma.category.deleteMany({ where });
  for (const file of uploaded) rmSync(join(UPLOADS_DIR, 'resources', file), { force: true });
  if (COURSES_DIR) rmSync(join(COURSES_DIR, 'tb-fre-topic'), { recursive: true, force: true });
  if (PREVIEWS_DIR) for (const id of drafts) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
}

before(async () => {
  await assertStackUp();
  await removeTestData();
  for (const [who, account] of [['teacher', TEST_INSTRUCTOR], ['mod', TEST_MODERATOR]]) {
    const res = await login(account.email, account.password);
    assert.equal(res.status, 200, `log in as ${account.email}`);
    s[who] = res.session.value;
  }
  const top = await prisma.category.create({ data: { name: 'Tb Fre Topic', slug: 'tb-fre-topic' } });
  sub = await prisma.category.create({ data: { name: 'Tb Fre Pages', slug: 'tb-fre-pages', parentId: top.id } });
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeTestData();
  await prisma.$disconnect();
});

tc('API-INS-28', async (t) => {
  if (!COURSES_DIR) return t.skip(NO_DIR);
  const slug = 'tb-fre-course';
  const id = await newDraft();
  const [free, paid] = [await upload(id, 'free.pdf'), await upload(id, 'paid.pdf')];
  const c = content({ 1: false, 4: true }, { 4: free, 5: paid });
  const [p1, p2, p3, p4, p5] = pagesOf(c).map((p) => p.id);
  const saved = await save(id, details(slug), c);
  assert.deepEqual(pagesOf(saved.content).map((p) => p.preview), [false, undefined, undefined, true, undefined]);
  await submit(id);
  await approve(id);

  const state = async () => (await api('GET', `/learning/courses/${slug}/state`)).body;
  const lectures = async () => (await api('GET', `/catalog/courses/${slug}`)).body.sections.flatMap((x) => x.lectures).filter((l) => l.isFreePreview).map((l) => l.pageId);
  const player = (path) => fetch(`${WEB}/learn-player/${slug}/${path}`);

  // A guest: pages 2 and 4, starting on page 2. The text of the others never leaves the server.
  let st = await state();
  assert.deepEqual([st.previewPageIds, st.resumePageId, st.enrolled], [[p2, p4], p2, false]);
  assert.deepEqual(await lectures(), [p2, p4]);
  const js = await (await player('content.js')).text();
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => js.includes(`Text number ${n}.`)), [false, true, false, true, false]);
  assert.ok(js.includes('The pages without a lock in the contents list are free to read'));
  assert.equal((await player(`resources/${free.file}`)).status, 200);
  assert.equal((await player(`resources/${paid.file}`)).status, 404);

  // A change starts with the same choices. Page 4 goes to the front and page 2 becomes paid.
  const edit = (await call('teacher', 'POST', `/studio/courses/${slug}/edit`)).body;
  assert.deepEqual(pagesOf(edit.content).map((p) => p.preview), [false, undefined, undefined, true, undefined]);
  const next = edit.content;
  next.modules[0].lessons[0].pages.unshift(next.modules[1].lessons[0].pages.shift());
  pagesOf(next).find((p) => p.id === p2).preview = false;
  await save(edit.id, details(slug), next);
  assert.deepEqual((await state()).previewPageIds, [p2, p4], 'guests still get the approved version');
  await submit(edit.id);
  await approve(edit.id);
  st = await state();
  assert.deepEqual([st.previewPageIds, st.resumePageId], [[p4], p4]);

  // No free pages at all.
  const last = (await call('teacher', 'POST', `/studio/courses/${slug}/edit`)).body;
  await save(last.id, details(slug, { previewPages: 0 }), { ...last.content, modules: last.content.modules.map((m) => ({ ...m, lessons: m.lessons.map((l) => ({ ...l, pages: l.pages.map(({ preview: _, ...p }) => p) })) })) });
  await submit(last.id);
  await approve(last.id);
  assert.deepEqual((await state()).previewPageIds, []);
  const none = await (await player('content.js')).text();
  assert.ok(!/Text number \d/.test(none) && !none.includes('free to read'));
  assert.equal((await player(`resources/${free.file}`)).status, 404);
  assert.ok([p1, p3, p5].every((x) => none.includes(x)), 'the pages are still listed');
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

tc('UI-71', async () => {
  const id = await newDraft();
  const c = content();
  const ids = pagesOf(c).map((p) => p.id);
  await save(id, details('tb-fre-ui', { previewPages: 1 }), c);
  await run('UI-71', { session: s.teacher }, async (j) => {
    const { page: p } = j;
    const outline = p.getByRole('navigation', { name: 'Course outline' });
    const marked = async () => (await outline.locator('[data-page]:has([data-free])').evaluateAll((els) => els.map((e) => e.dataset.page))).map((x) => ids.indexOf(x) + 1);
    const box = p.getByRole('checkbox', { name: 'Free preview' });
    const open = (n) => outline.getByRole('button', { name: `Topic ${n}`, exact: true }).click();
    await j.go(`/instructor/courses/${id}`);
    await settle(p);
    assert.deepEqual(await marked(), [1]);
    await open(3);
    assert.equal(await box.isChecked(), false);
    await j.step('Open page 3 of a course with one free page: Free preview is not ticked');
    await box.check();
    await open(1);
    assert.equal(await box.isChecked(), true);
    await box.uncheck();
    assert.deepEqual(await marked(), [3]);
    await p.getByText('Only enrolled learners can open this page.').waitFor();
    await j.step('Tick it on page 3 and untick it on page 1: the outline marks page 3 as Free, and only that one');
    await p.getByRole('button', { name: 'Undo' }).click();
    assert.deepEqual(await marked(), [1, 3]);
    await p.getByRole('button', { name: 'Redo' }).click();
    assert.deepEqual(await marked(), [3]);
    await p.keyboard.press('Control+s');
    await p.getByText('All changes saved').waitFor();
    const stored = (await prisma.courseDraft.findUniqueOrThrow({ where: { id } })).content;
    assert.deepEqual(pagesOf(stored).map((x) => x.preview), [false, undefined, true, undefined, undefined]);

    // A locked lesson keeps its choices.
    await outline.getByRole('button', { name: 'Lock lesson' }).first().click();
    assert.equal(await box.isDisabled(), true);
    await p.getByRole('button', { name: 'Undo' }).click();

    await p.getByRole('button', { name: /Course details/ }).first().click();
    const choices = p.getByTestId('preview-choices');
    await choices.scrollIntoViewIfNeeded();
    assert.match(await choices.innerText(), /2 pages were chosen one by one in the Curriculum: 1 of 5 are free\./);
    await j.step('Course details: the number of first pages, and what was chosen page by page');
    await choices.getByRole('button', { name: 'Clear these choices' }).click();
    assert.deepEqual(await marked(), [1]);
    await p.getByRole('button', { name: 'Undo' }).click();
    assert.deepEqual(await marked(), [3], 'clearing is one undo step');
    await p.getByRole('checkbox', { name: 'All pages' }).check();
    assert.deepEqual(await marked(), [1, 2, 3, 4, 5]);
    assert.equal(await choices.count(), 0);
  });
});

tc('UI-72', async (t) => {
  if (!COURSES_DIR) return t.skip(NO_DIR);
  const id = await newDraft();
  const c = content({ 1: false, 4: true });
  const ids = pagesOf(c).map((p) => p.id);
  await save(id, details('tb-fre-guest'), c);
  await submit(id);
  await run('UI-72', { session: s.mod }, async (j) => {
    const { page: p } = j;
    await j.go(`/admin/review/${id}`);
    await p.getByText('2 of 5 pages').waitFor();
    assert.deepEqual(await p.getByRole('list', { name: 'Free preview pages' }).getByRole('listitem').allInnerTexts(), ['Topic 2', 'Topic 4']);
    await j.step('The reviewer sees which pages will be free');
    await approve(id);

    await p.context().clearCookies();
    await j.go('/courses/tb-fre-guest');
    await settle(p);
    await p.getByText('You can read 2 pages for free first.').waitFor();
    await j.step('A guest on the course page: two pages can be read for free');
    // The syllabus: the free pages, and only those, are labelled Preview and link to their page in the player.
    const further = p.locator('details', { has: p.getByText('Further', { exact: true }) });
    if (!(await further.evaluate((d) => d.open))) await further.locator('summary').click();
    const rows = [];
    for (const n of [1, 2, 3, 4, 5]) {
      const row = p.getByRole('listitem').filter({ has: p.getByText(`Topic ${n}`, { exact: true }) }).last();
      await row.waitFor();
      const link = row.getByRole('link', { name: `Topic ${n}`, exact: true });
      rows.push([await row.getByText('Preview', { exact: true }).isVisible(), (await link.count()) ? await link.getAttribute('href') : null]);
    }
    const to = (n) => `/learn/tb-fre-guest?page=${ids[n - 1]}`;
    assert.deepEqual(rows, [[false, null], [true, to(2)], [false, null], [true, to(4)], [false, null]]);
    await further.scrollIntoViewIfNeeded();
    await j.step('The course content: only Topic 2 and Topic 4 are labelled Preview, and link to the player');
    await p.getByRole('link', { name: 'Preview the course' }).click();
    await p.waitForURL('**/learn/tb-fre-guest**');
    let frame = await playerFrame(p);
    await frame.getByText('Text number 2.').waitFor();
    await j.step('Preview the course: the player opens on page 2, the first free one');
    await j.go(`/learn/tb-fre-guest?page=${ids[3]}`);
    frame = await playerFrame(p);
    await frame.getByText('Text number 4.').waitFor();
    await j.step('Page 4, in another module, can be read too');
    await j.go(`/learn/tb-fre-guest?page=${ids[2]}`);
    frame = await playerFrame(p);
    await frame.getByText('This page is part of the full course.').waitFor();
    assert.equal(await frame.getByText('Text number 3.').count(), 0);
    await j.step('Page 3, between them, is locked');
  });
});
