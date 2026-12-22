/**
 * Course versions (FR-INS-009) (API-CVR-01, API-CVR-02, UI-116).
 *
 * The seeded test instructor publishes a free course (tb-cvr-*), then a change to its title, price and pages, and
 * starts another change; the seeded moderator approves them. Everything is deleted afterwards.
 */
import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { ALL_OK, api, assertStackUp, cleanUp, createAccount, login, prisma } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const SLUG = 'tb-cvr-course';
const TITLE = 'TB Versions Course';
const s = {};
const ids = {};
let draftIds = [];
let tier;

const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const versions = (who) => call(who, 'GET', `/studio/courses/${SLUG}/versions`);
const compare = (who, q = '') => call(who, 'GET', `/studio/courses/${SLUG}/versions/compare${q}`);

const details = (over = {}) => ({
  slug: SLUG,
  title: TITLE,
  subtitle: 'A course made by the tests.',
  description: 'A course made by the tests, to compare its versions.',
  level: 'BEGINNER',
  outcomes: ['Compare course versions'],
  requirements: [],
  priceMinor: 0,
  codeLanguage: 'PYTHON',
  previewPages: 0,
  categoryId: null,
  ...over,
});
const v1Content = {
  modules: [{ id: 'tbcvrmodule1', title: 'Module 1', lessons: [{ id: 'tbcvrlesson1', title: 'Lesson 1', pages: [
    { id: 'tbcvrpage001', title: 'Welcome', kind: 'text', markdown: 'Hello.\nThis course has two pages.' },
    { id: 'tbcvrpage002', title: 'Setup', kind: 'text', markdown: 'Install Python.' },
  ] }] }],
};

async function save(draftId, d, content) {
  await ok('teacher', 'PUT', `/studio/drafts/${draftId}`, { details: d, content });
}
async function submitAndApprove(draftId) {
  await ok('teacher', 'POST', `/studio/drafts/${draftId}/submit`);
  await ok('mod', 'POST', `/admin/review/drafts/${draftId}/approve`, { checklist: ALL_OK, categoryId: ids.sub });
}

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-cvr' } }, select: { id: true } });
  draftIds = [...new Set([...draftIds, ...drafts.map((d) => d.id)])];
  await prisma.courseDraft.deleteMany({ where: { id: { in: draftIds } } });
  const courses = await prisma.course.findMany({ where: { slug: { startsWith: 'tb-cvr' } }, select: { id: true } });
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...courses.map((c) => c.id), ...draftIds] } } });
  await prisma.course.deleteMany({ where: { id: { in: courses.map((c) => c.id) } } });
  await prisma.notification.deleteMany({ where: { link: { contains: 'tb-cvr' } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-cvr' }, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-cvr' } } });
  if (COURSES_DIR) rmSync(join(COURSES_DIR, 'tb-cvr-topic'), { recursive: true, force: true });
  if (PREVIEWS_DIR && existsSync(PREVIEWS_DIR)) for (const id of draftIds) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
}

before(async () => {
  await assertStackUp();
  await removeTestData();
  for (const [who, email, password] of [['teacher', TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password], ['mod', TEST_MODERATOR.email, TEST_MODERATOR.password]]) {
    const res = await login(email, password);
    assert.equal(res.status, 200, `log in as ${email}`);
    s[who] = res.session.value;
  }
  s.learner = (await createAccount('cvr-learner')).session;
  const other = await createAccount('cvr-teacher');
  await prisma.user.update({ where: { id: other.user.id }, data: { roles: ['LEARNER', 'INSTRUCTOR'] } });
  s.other = other.session;
  const top = await prisma.category.create({ data: { name: 'Tb Cvr Topic', slug: 'tb-cvr-topic' } });
  ids.sub = (await prisma.category.create({ data: { name: 'Tb Cvr Courses', slug: 'tb-cvr-courses', parentId: top.id } })).id;
  tier = (await ok('teacher', 'GET', '/studio/price-tiers'))[0];

  // Version 1: free, one lesson of two pages.
  const d1 = await ok('teacher', 'POST', '/studio/drafts', { title: TITLE });
  draftIds.push(d1.id);
  await save(d1.id, details(), v1Content);
  await submitAndApprove(d1.id);
  ids.v1 = d1.id;

  // Version 2: a new title and price, the second page renamed, the first page's text changed, a new lesson.
  const d2 = await ok('teacher', 'POST', `/studio/courses/${SLUG}/edit`);
  draftIds.push(d2.id);
  const c2 = structuredClone(v1Content);
  c2.modules[0].lessons[0].pages[0].markdown = 'Hello.\nThis course has three pages.';
  c2.modules[0].lessons[0].pages[1].title = 'Installing Python';
  c2.modules[0].lessons.push({ id: 'tbcvrlesson2', title: 'Lesson 2', pages: [{ id: 'tbcvrpage003', title: 'Your first program', kind: 'text', markdown: 'print("hi")' }] });
  await save(d2.id, details({ title: `${TITLE} Second Edition`, priceMinor: tier }), c2);
  await submitAndApprove(d2.id);
  ids.v2 = d2.id;
  ids.c2 = c2;

  // A change in progress: another outcome.
  const d3 = await ok('teacher', 'POST', `/studio/courses/${SLUG}/edit`);
  draftIds.push(d3.id);
  await save(d3.id, details({ title: `${TITLE} Second Edition`, priceMinor: tier, outcomes: ['Compare course versions', 'Read what changed'] }), c2);
  ids.v3 = d3.id;
});

after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeTestData();
  await cleanUp();
});

tc('API-CVR-01', async () => {
  assert.equal((await versions(null)).status, 401);
  for (const who of ['other', 'learner']) {
    const res = await versions(who);
    assert.deepEqual([res.status, res.body.code], [404, 'VERSIONS_COURSE_NOT_FOUND'], who);
  }

  const mine = await ok('teacher', 'GET', `/studio/courses/${SLUG}/versions`);
  assert.equal(mine.course.slug, SLUG);
  assert.deepEqual(
    mine.versions.map((v) => [v.id, v.number, v.status, v.live, v.title, v.priceMinor, v.pageCount, v.reviewer]),
    [
      [ids.v3, null, 'DRAFT', false, `${TITLE} Second Edition`, tier, 3, null],
      [ids.v2, 2, 'APPROVED', true, `${TITLE} Second Edition`, tier, 3, TEST_MODERATOR.name],
      [ids.v1, 1, 'APPROVED', false, TITLE, 0, 2, TEST_MODERATOR.name],
    ],
  );
  assert.ok(mine.versions[2].publishedAt < mine.versions[1].publishedAt, 'Version 1 was published first');

  // The moderator sees the published versions; the instructor's change only once it is submitted.
  assert.deepEqual((await ok('mod', 'GET', `/studio/courses/${SLUG}/versions`)).versions.map((v) => v.number), [2, 1]);
  await ok('teacher', 'POST', `/studio/drafts/${ids.v3}/submit`);
  const theirs = await ok('mod', 'GET', `/studio/courses/${SLUG}/versions`);
  assert.deepEqual(theirs.versions.map((v) => [v.number, v.status]), [[null, 'IN_REVIEW'], [2, 'APPROVED'], [1, 'APPROVED']]);
});

tc('API-CVR-02', async () => {
  const c = await ok('teacher', 'GET', `/studio/courses/${SLUG}/versions/compare?from=${ids.v1}&to=${ids.v2}`);
  assert.deepEqual([c.from.number, c.to.number, c.same], [1, 2, false]);
  const price = c.details.find((d) => d.field === 'price');
  assert.equal(price.before, 'Free');
  assert.match(price.after, /^₹[\d,]+(\.\d\d)?$/);
  assert.deepEqual(c.details.find((d) => d.field === 'title'), { field: 'title', label: 'Title', before: TITLE, after: `${TITLE} Second Edition` });
  assert.deepEqual(
    c.outline.map((o) => [o.change, o.item, o.title, o.before ?? (o.parts ?? []).join('+')]),
    [
      ['added', 'lesson', 'Lesson 2', ''],
      ['edited', 'page', 'Welcome', 'Text'],
      ['renamed', 'page', 'Installing Python', 'Setup'],
    ],
  );
  assert.deepEqual(c.outline[1].text, [
    { type: 'same', text: 'Hello.' },
    { type: 'removed', text: 'This course has two pages.' },
    { type: 'added', text: 'This course has three pages.' },
  ]);
  assert.deepEqual(c.counts, { before: { modules: 1, lessons: 1, pages: 2 }, after: { modules: 1, lessons: 2, pages: 3 } });

  // With nothing chosen: the newest (the change waiting for review) against Version 2.
  const latest = await ok('teacher', 'GET', `/studio/courses/${SLUG}/versions/compare`);
  assert.deepEqual([latest.from.number, latest.to.id], [2, ids.v3]);
  assert.deepEqual(latest.lists, [{ field: 'outcomes', label: 'What learners will learn', added: ['Read what changed'], removed: [] }]);
  assert.equal(latest.outline.length, 0);

  const same = await compare('teacher', `?from=${ids.v2}&to=${ids.v2}`);
  assert.deepEqual([same.status, same.body.code], [400, 'VERSIONS_SAME_VERSION']);
  const unknown = await compare('teacher', `?from=nosuchversion&to=${ids.v2}`);
  assert.deepEqual([unknown.status, unknown.body.code], [404, 'VERSIONS_UNKNOWN_VERSION']);
  const elsewhere = await prisma.courseDraft.findFirst({ where: { status: 'APPROVED', courseId: { not: null }, NOT: { slug: SLUG } }, select: { id: true } });
  if (elsewhere) {
    const res = await compare('teacher', `?from=${elsewhere.id}&to=${ids.v2}`);
    assert.deepEqual([res.status, res.body.code], [404, 'VERSIONS_UNKNOWN_VERSION']);
  }
});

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

const noAxe = async (p) => {
  await settle(p);
  const found = await axeViolations(p);
  assert.deepEqual(found, [], describeViolations(found));
};

tc('UI-116', async () => {
  await run('UI-116', { session: s.teacher }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/instructor');
    const link = main.getByRole('link', { name: `Versions of ${TITLE} Second Edition` });
    await link.scrollIntoViewIfNeeded();
    await j.step('My courses: the published course with its Versions link');
    await link.click();
    await p.waitForURL(/\/instructor\/versions\/tb-cvr-course/);
    await main.getByRole('heading', { name: `Versions of ${TITLE} Second Edition`, level: 1 }).waitFor();
    const table = main.getByRole('region', { name: 'Versions' });
    await table.getByRole('row', { name: /Version 2 Live/ }).waitFor();
    await table.getByRole('row', { name: /Change waiting for review/ }).waitFor();
    await noAxe(p);
    await j.step('Versions: the change waiting for review, Version 2 (live) and Version 1, newest first');

    await table.getByRole('link', { name: 'What changed from Version 1 to Version 2' }).click();
    await p.waitForURL(/from=.*&to=/);
    await main.getByRole('heading', { name: 'Version 1 → Version 2' }).waitFor();
    const fields = main.getByRole('region', { name: 'Course details that changed' });
    await fields.getByRole('row', { name: /Price Free ₹/ }).waitFor();
    await main.getByText('Was “Setup”').waitFor();
    await main.getByText('Show the text changes').click();
    await main.getByText('This course has three pages.').waitFor();
    await noAxe(p);
    await j.step('Version 1 → Version 2: the new title and price, a new lesson, a renamed page and its changed text');

    // The moderator, in a second browser: Admin › Courses › Versions, comparing Version 2 with the change waiting.
    const k = await journey('UI-116', { session: s.mod, joins: j });
    try {
      const q = k.page;
      const m = q.getByRole('main');
      await k.go('/admin/courses');
      await m.getByRole('link', { name: `Versions of ${TITLE} Second Edition` }).click();
      await q.waitForURL(/\/admin\/courses\/tb-cvr-course\/versions/);
      await m.getByLabel('Compare').selectOption({ label: 'Version 2' });
      await m.getByLabel('with').selectOption({ label: 'Change waiting for review' });
      await m.getByRole('button', { name: 'Compare' }).click();
      await m.getByRole('heading', { name: 'Version 2 → Change waiting for review' }).waitFor();
      await m.getByText('Read what changed').waitFor();
      await noAxe(q);
      await k.step('The moderator compares Version 2 with the change waiting for review: one outcome added');
    } finally {
      await k.close();
    }
  });
});
