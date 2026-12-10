/**
 * The course builder and course review: an instructor builds a course, submits it whole, a content moderator sends it
 * back and then approves it into a new category, and the course is published into COURSES_DIR/<category>/<sub>/<slug>/.
 *
 * Uses the seeded test instructor and moderator (packages/db/src/test-fixtures.ts). Everything it creates is named
 * "tb-…" (course address, categories) and is removed afterwards, with the folders it published.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { api, assertStackUp, login, prisma, reseed, TEST_LEARNER } from './helpers.mjs';

const SLUG = 'tb-builder-sql-basics';
const TOP = 'Tb Databases';
const SUB = 'Tb SQL';
const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));

const s = {}; // sessions: teacher, mod, learner
const ids = {}; // draft, edit, top, sub, and page ids
let draftIds = [];

const rid = () => Math.random().toString(36).slice(2, 14).padEnd(12, 'q');
const call = (who, method, path, body) => api(method, path, { session: s[who], body });

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-' } }, select: { id: true } });
  draftIds = [...new Set([...draftIds, ...drafts.map((d) => d.id)])];
  await prisma.courseDraft.deleteMany({ where: { id: { in: draftIds } } });
  const courses = await prisma.course.findMany({ where: { slug: { startsWith: 'tb-' } }, select: { id: true } });
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...courses.map((c) => c.id), ...draftIds] } } });
  await prisma.course.deleteMany({ where: { id: { in: courses.map((c) => c.id) } } }); // sections and lectures go with it
  await prisma.notification.deleteMany({ where: { type: { startsWith: 'course.' }, user: { email: { in: [TEST_INSTRUCTOR.email, TEST_MODERATOR.email] } } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-' }, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-' } } });
  if (COURSES_DIR) {
    for (const name of readdirSync(COURSES_DIR)) if (name.startsWith('tb-')) rmSync(join(COURSES_DIR, name), { recursive: true, force: true });
  }
  if (PREVIEWS_DIR && existsSync(PREVIEWS_DIR)) for (const id of draftIds) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
}

before(async () => {
  await assertStackUp();
  reseed(); // the test learner, instructor and moderator
  await removeTestData();
  for (const [who, email, password] of [
    ['teacher', TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password],
    ['mod', TEST_MODERATOR.email, TEST_MODERATOR.password],
    ['learner', TEST_LEARNER.email, TEST_LEARNER.passwordTimeline.at(-1)],
  ]) {
    const res = await login(email, password);
    assert.equal(res.status, 200, `log in as ${email}`);
    s[who] = res.session.value;
    s[`${who}User`] = res.body.user;
  }
});
after(async () => {
  await removeTestData();
  await prisma.$disconnect();
});

const content = () => ({
  modules: [
    {
      id: ids.m1,
      title: 'Module 1: Your first queries',
      lessons: [
        { id: ids.l1, title: '1.1 Welcome', pages: [{ id: ids.welcome, title: 'Welcome to SQL Basics', kind: 'text', markdown: 'Welcome! You will **query** data.\n\n<script>alert(1)</script>' }] },
        {
          id: ids.l2,
          title: '1.2 SELECT',
          pages: [
            { id: ids.code, title: 'Reading rows', kind: 'code', markdown: 'Run it.', file: 'select_rows', code: 'print(1)' },
            { id: ids.lab, title: 'LAB: Count the rows', kind: 'lab', markdown: 'Count the rows.', code: '# your code', solution: 'print("lab-answer-42")' },
          ],
        },
        {
          id: ids.l3,
          title: '1.3 Check yourself',
          pages: [
            {
              id: ids.quiz,
              title: 'Module 1 Quiz',
              kind: 'quiz',
              markdown: '',
              quiz: { kind: 'Quiz', minutes: 5, pass: 70, questions: [{ q: 'Which keyword reads rows?', options: ['`SELECT`', '`INSERT`'], answer: [0], explain: 'SELECT reads.' }] },
            },
          ],
        },
      ],
    },
  ],
});
const details = (over = {}) => ({
  slug: SLUG,
  title: 'TB Builder: SQL Basics',
  subtitle: 'Query a database with SQL.',
  description: 'Learn to read data with SELECT, filter it with WHERE and sort it, in a database that runs in your browser.',
  level: 'BEGINNER',
  outcomes: ['Read rows with SELECT', 'Filter rows with WHERE'],
  requirements: [],
  priceMinor: 49900,
  codeLanguage: 'PYTHON',
  previewPages: 2,
  categoryId: null,
  ...over,
});

tc('API-INS-01', async () => {
  assert.equal(s.teacherUser.canTeach, true);
  assert.equal(s.teacherUser.canReview, false);
  assert.equal(s.modUser.canReview, true);
  assert.equal(s.modUser.canTeach, false);
  assert.equal(s.learnerUser.canTeach, false);
  assert.equal(s.learnerUser.canReview, false);
  assert.equal((await call('learner', 'POST', '/studio/drafts', { title: 'x' })).status, 403);
  assert.equal((await call('mod', 'POST', '/studio/drafts', { title: 'x' })).status, 403);
  assert.equal((await api('POST', '/studio/drafts', { body: { title: 'x' } })).status, 401);
  assert.equal((await call('teacher', 'POST', '/admin/categories', { name: 'Tb Sneaky' })).status, 403);
  assert.equal((await call('teacher', 'GET', '/admin/review/drafts')).status, 403);
  assert.equal((await call('learner', 'GET', '/admin/review/drafts')).status, 403);
});

tc('API-INS-02', async () => {
  const created = await call('teacher', 'POST', '/studio/drafts', { title: 'TB Builder: SQL Basics' });
  assert.equal(created.status, 201);
  ids.draft = created.body.id;
  draftIds.push(ids.draft);
  assert.equal(created.body.status, 'DRAFT');
  assert.equal(created.body.slug, 'tb-builder-sql-basics');
  for (const k of ['m1', 'l1', 'l2', 'l3', 'welcome', 'code', 'lab', 'quiz']) ids[k] = rid();

  assert.equal((await call('learner', 'GET', `/studio/drafts/${ids.draft}`)).status, 404);
  assert.equal((await call('mod', 'GET', `/studio/drafts/${ids.draft}`)).status, 404, 'a moderator cannot read a draft before it is submitted');

  const saved = await call('teacher', 'PUT', `/studio/drafts/${ids.draft}`, { details: details(), content: content() });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.equal(saved.body.pageCount, 4);
  assert.equal(saved.body.priceMinor, 49900);

  const bad = content();
  bad.modules[0].id = 'NOT AN ID';
  assert.equal((await call('teacher', 'PUT', `/studio/drafts/${ids.draft}`, { details: details(), content: bad })).status, 400);
  const taken = await prisma.course.findFirst({ where: { status: 'PUBLISHED' }, select: { slug: true } });
  assert.equal((await call('teacher', 'PUT', `/studio/drafts/${ids.draft}`, { details: details({ slug: taken.slug }), content: content() })).status, 409);
});

tc('API-INS-03', async () => {
  // Unfinished: no outcomes, no description.
  await call('teacher', 'PUT', `/studio/drafts/${ids.draft}`, { details: details({ outcomes: [], description: '' }), content: content() });
  const refused = await call('teacher', 'POST', `/studio/drafts/${ids.draft}/submit`);
  assert.equal(refused.status, 400);
  assert.ok(refused.body.problems.some((p) => /description/.test(p)));
  assert.ok(refused.body.problems.some((p) => /two things/.test(p)));

  await call('teacher', 'PUT', `/studio/drafts/${ids.draft}`, { details: details(), content: content() });
  const submitted = await call('teacher', 'POST', `/studio/drafts/${ids.draft}/submit`);
  assert.equal(submitted.status, 200, JSON.stringify(submitted.body));
  assert.equal(submitted.body.status, 'IN_REVIEW');
  assert.equal((await call('teacher', 'PUT', `/studio/drafts/${ids.draft}`, { details: details(), content: content() })).status, 409);

  const queue = await call('mod', 'GET', '/admin/review/drafts');
  assert.ok(queue.body.some((d) => d.id === ids.draft));

  assert.equal((await call('teacher', 'POST', `/studio/drafts/${ids.draft}/withdraw`)).body.status, 'DRAFT');
  assert.equal((await call('teacher', 'POST', `/studio/drafts/${ids.draft}/submit`)).body.status, 'IN_REVIEW');
});

tc('API-INS-04', async () => {
  const index = await call('mod', 'GET', `/studio/drafts/${ids.draft}/preview/index.html`);
  assert.equal(index.status, 200);
  assert.match(index.body, /<script src="content\.js"><\/script>/);
  const js = await call('mod', 'GET', `/studio/drafts/${ids.draft}/preview/content.js`);
  assert.equal(js.status, 200);
  assert.match(js.body, /"locked":\[\]/, 'every page is open in a preview');
  assert.match(js.body, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(js.body, /<script>alert/);
  assert.equal((await call('learner', 'GET', `/studio/drafts/${ids.draft}/preview/index.html`)).status, 404);
  if (COURSES_DIR) assert.equal(readdirSync(COURSES_DIR).some((n) => n.startsWith('tb-')), false, 'nothing is published before approval');
});

tc('API-INS-05', async () => {
  let cats = await call('mod', 'POST', '/admin/categories', { name: TOP });
  assert.equal(cats.status, 201, JSON.stringify(cats.body));
  ids.top = cats.body.find((c) => c.slug === 'tb-databases').id;
  cats = await call('mod', 'POST', '/admin/categories', { name: SUB, parentId: ids.top });
  ids.sub = cats.body.find((c) => c.id === ids.top).children.find((c) => c.slug === 'tb-sql').id;
  assert.equal((await call('mod', 'POST', '/admin/categories', { name: 'Tb Third', parentId: ids.sub })).status, 400);
  assert.equal((await call('mod', 'POST', '/admin/categories', { name: TOP })).status, 409);

  assert.equal((await call('mod', 'POST', `/admin/review/drafts/${ids.draft}/reject`, { note: 'short' })).status, 400);
  const rejected = await call('mod', 'POST', `/admin/review/drafts/${ids.draft}/reject`, { note: 'Please add a sorting example to the lab.' });
  assert.equal(rejected.status, 200);
  assert.equal(rejected.body.status, 'REJECTED');
  assert.equal((await call('teacher', 'GET', `/studio/drafts/${ids.draft}`)).body.reviewNote, 'Please add a sorting example to the lab.');

  const fixed = content();
  fixed.modules[0].lessons[1].pages[1].markdown += '\n\nThen sort them with `ORDER BY`.';
  const saved = await call('teacher', 'PUT', `/studio/drafts/${ids.draft}`, { details: details({ categoryId: ids.sub }), content: fixed });
  assert.equal(saved.body.status, 'DRAFT');
  assert.equal((await call('teacher', 'POST', `/studio/drafts/${ids.draft}/submit`)).status, 200);
});

tc('API-INS-06', async (t) => {
  assert.equal((await call('teacher', 'POST', `/admin/review/drafts/${ids.draft}/approve`, { categoryId: ids.sub })).status, 403);
  assert.equal((await call('mod', 'POST', `/admin/review/drafts/${ids.draft}/approve`, { categoryId: ids.top })).status, 400);
  const approved = await call('mod', 'POST', `/admin/review/drafts/${ids.draft}/approve`, { categoryId: ids.sub });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  assert.equal(approved.body.status, 'APPROVED');
  assert.equal(approved.body.contentPath, `tb-databases/tb-sql/${SLUG}`);

  if (!COURSES_DIR) t.diagnostic('COURSES_DIR is not set here: the folder was not checked');
  else {
    const dir = join(COURSES_DIR, 'tb-databases', 'tb-sql', SLUG);
    for (const f of ['index.html', 'js/player.js', 'content/course.js', 'content/module1.js', 'README.md']) assert.ok(existsSync(join(dir, f)), `${f} is in the package`);
    assert.deepEqual(readdirSync(join(COURSES_DIR, 'tb-databases', 'tb-sql')), [SLUG], 'no half-written folders are left');
  }

  const course = await api('GET', `/catalog/courses/${SLUG}`);
  assert.equal(course.status, 200);
  assert.equal(course.body.category.slug, 'tb-sql');
  assert.ok(course.body.requirements.length > 0, 'a "Before you start" note');

  const js = await api('GET', `/learning/player/${SLUG}/content.js`);
  const site = JSON.parse(/window\.QADEMY_SITE = (.*);/.exec(js.body)[1]);
  assert.deepEqual(site.locked, [ids.lab, ids.quiz]);
  assert.doesNotMatch(js.body, /lab-answer-42/, 'a locked lab does not send its solution');

  const audit = await prisma.auditLog.findFirst({ where: { action: 'course.approve', actorId: s.modUser.id }, orderBy: { createdAt: 'desc' } });
  assert.equal(audit?.after?.draftId, ids.draft);
});

tc('API-INS-07', async () => {
  const lecturesBefore = await prisma.lecture.findMany({ where: { section: { course: { slug: SLUG } } }, select: { id: true }, orderBy: { id: 'asc' } });
  const edit = await call('teacher', 'POST', `/studio/courses/${SLUG}/edit`);
  assert.equal(edit.status, 200);
  ids.edit = edit.body.id;
  draftIds.push(ids.edit);
  assert.notEqual(ids.edit, ids.draft);
  assert.equal(edit.body.isUpdate, true);
  assert.equal((await call('teacher', 'POST', `/studio/courses/${SLUG}/edit`)).body.id, ids.edit, 'the same draft is reopened');

  const c = edit.body.content;
  c.modules[0].lessons[0].pages[0].title = 'Welcome to SQL Basics, 2nd edition';
  const saved = await call('teacher', 'PUT', `/studio/drafts/${ids.edit}`, { details: details({ slug: 'tb-renamed', categoryId: ids.sub }), content: c });
  assert.equal(saved.body.slug, SLUG, 'a published course keeps its address');

  assert.doesNotMatch((await api('GET', `/learning/player/${SLUG}/content.js`)).body, /2nd edition/);
  assert.equal((await call('teacher', 'POST', `/studio/drafts/${ids.edit}/submit`)).status, 200);
  assert.equal((await call('mod', 'POST', `/admin/review/drafts/${ids.edit}/approve`, { categoryId: ids.sub })).status, 200);
  assert.match((await api('GET', `/learning/player/${SLUG}/content.js`)).body, /2nd edition/);
  if (COURSES_DIR) assert.match(readFileSync(join(COURSES_DIR, 'tb-databases', 'tb-sql', SLUG, 'content', 'module1.js'), 'utf8'), /2nd edition/);
  const lecturesAfter = await prisma.lecture.findMany({ where: { section: { course: { slug: SLUG } } }, select: { id: true }, orderBy: { id: 'asc' } });
  assert.deepEqual(lecturesAfter, lecturesBefore, 'the same lecture rows, so progress stays attached');
});
