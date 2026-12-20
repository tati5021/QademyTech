/**
 * The course builder and course review: an instructor builds a course, submits it whole, a content moderator sends it
 * back and then approves it into a new category, and the course is published into COURSES_DIR/<category>/<sub>/<slug>/.
 *
 * Uses the seeded test instructor and moderator (packages/db/src/test-fixtures.ts). Everything it creates is named
 * "tb-…" (course address, categories) and is removed afterwards, with the folders it published.
 */
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { loadCoursePackage } from '@qademy/db/dist/course-package.js';
import { syncCurriculum } from '@qademy/db/dist/course-sync.js';
import { tc } from '../scripts/tc.mjs';
import { SESSION_COOKIE } from '@qademy/shared';
import { ALL_OK, API, api, assertStackUp, login, page, prisma, reseed, TEST_LEARNER } from './helpers.mjs';

const SLUG = 'tb-builder-sql-basics';
const TOP = 'Tb Databases';
const SUB = 'Tb SQL';
const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const ARCHIVE_DIR = process.env.COURSE_ARCHIVE_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'archive'));
const TEMPLATES_DIR = process.env.COURSE_TEMPLATES_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'templates'));
/** A hand-made course package, as the courses imported from lesson packages are (API-INS-18 to 20). */
const IMPORTED = 'tb-imported-course';
const IMPORTED_PATH = 'tb-imports/tb-imported/tb-imported-course';
const HOUSE_EMAIL = 'tb-house@qademy.test';
const OTHER_EMAIL = 'tb-other@qademy.test';

const s = {}; // sessions: teacher, mod, learner
const ids = {}; // draft, edit, top, sub, and page ids
let draftIds = [];

const rid = () => Math.random().toString(36).slice(2, 14).padEnd(12, 'q');
const call = (who, method, path, body) => api(method, path, { session: s[who], body });
/** A new draft by `who`, remembered for clean-up. */
async function newDraft(who, title) {
  const res = await call(who, 'POST', '/studio/drafts', { title });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  draftIds.push(res.body.id);
  return res.body;
}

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
  if (ARCHIVE_DIR) rmSync(join(ARCHIVE_DIR, 'tb-imports'), { recursive: true, force: true });
  await prisma.user.deleteMany({ where: { email: { in: [HOUSE_EMAIL, OTHER_EMAIL] } } });
}

before(async () => {
  await assertStackUp();
  await reseed(); // the test learner, instructor and moderator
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
  priceMinor: 50000,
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
  assert.equal(saved.body.priceMinor, 50000);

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
  assert.ok(refused.body.problems.some((p) => /at least one thing/.test(p)));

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
  assert.equal((await call('teacher', 'POST', `/admin/review/drafts/${ids.draft}/approve`, { checklist: ALL_OK, categoryId: ids.sub })).status, 403);
  assert.equal((await call('mod', 'POST', `/admin/review/drafts/${ids.draft}/approve`, { checklist: ALL_OK, categoryId: ids.top })).status, 400);
  const approved = await call('mod', 'POST', `/admin/review/drafts/${ids.draft}/approve`, { checklist: ALL_OK, categoryId: ids.sub });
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
  assert.equal((await call('mod', 'POST', `/admin/review/drafts/${ids.edit}/approve`, { checklist: ALL_OK, categoryId: ids.sub })).status, 200);
  assert.match((await api('GET', `/learning/player/${SLUG}/content.js`)).body, /2nd edition/);
  if (COURSES_DIR) assert.match(readFileSync(join(COURSES_DIR, 'tb-databases', 'tb-sql', SLUG, 'content', 'module1.js'), 'utf8'), /2nd edition/);
  const lecturesAfter = await prisma.lecture.findMany({ where: { section: { course: { slug: SLUG } } }, select: { id: true }, orderBy: { id: 'asc' } });
  assert.deepEqual(lecturesAfter, lecturesBefore, 'the same lecture rows, so progress stays attached');
});

// ------------------------------------------------------------------ more of the flow: notices, decisions, moves

tc('API-INS-11', async () => {
  const notes = (email) => prisma.notification.findMany({ where: { user: { email }, type: { startsWith: 'course.' } }, orderBy: { createdAt: 'asc' } });
  const forMod = await notes(TEST_MODERATOR.email);
  assert.ok(
    forMod.some((n) => n.type === 'course.submitted' && n.link === `/admin/review/${ids.draft}` && /waiting for review/.test(n.title)),
    'the moderator is told a course is waiting',
  );
  const forTeacher = await notes(TEST_INSTRUCTOR.email);
  const sentBack = forTeacher.find((n) => n.type === 'course.rejected' && n.link === `/instructor/courses/${ids.draft}`);
  assert.match(sentBack?.title ?? '', /needs changes/);
  assert.equal(sentBack?.body, 'Please add a sorting example to the lab.');
  assert.ok(forTeacher.some((n) => n.type === 'course.approved' && n.link === `/courses/${SLUG}` && /is published/.test(n.title)), 'the instructor is told it is published');
});

tc('API-INS-12', async () => {
  assert.equal((await call('mod', 'POST', `/admin/review/drafts/${ids.draft}/approve`, { checklist: ALL_OK, categoryId: ids.sub })).status, 409);
  assert.equal((await call('mod', 'POST', `/admin/review/drafts/${ids.draft}/reject`, { note: 'Too late to change this one.' })).status, 409);
  const unsubmitted = await newDraft('teacher', 'TB Unsubmitted');
  assert.equal((await call('mod', 'POST', `/admin/review/drafts/${unsubmitted.id}/approve`, { checklist: ALL_OK, categoryId: ids.sub })).status, 404);
  assert.equal((await call('mod', 'POST', `/admin/review/drafts/${unsubmitted.id}/reject`, { note: 'Not submitted, cannot reject.' })).status, 404);
  assert.equal((await call('mod', 'POST', '/admin/review/drafts/nosuchdraft000/approve', { checklist: ALL_OK, categoryId: ids.sub })).status, 404);

  const done = await call('mod', 'GET', '/admin/review/drafts?status=DONE');
  assert.equal(done.status, 200);
  assert.ok(done.body.some((d) => d.id === ids.edit && d.status === 'APPROVED'), 'the approved change is in the decided list');
  const waiting = await call('mod', 'GET', '/admin/review/drafts');
  assert.equal(waiting.body.some((d) => d.slug === SLUG), false, 'nothing of the course is still waiting');

  const audit = await prisma.auditLog.findFirst({ where: { action: 'course.reject', targetId: ids.draft } });
  assert.equal(audit?.actorId, s.modUser.id);
  assert.equal(audit?.after?.note, 'Please add a sorting example to the lab.');
});

tc('API-INS-16', async (t) => {
  const edit = await call('teacher', 'POST', `/studio/courses/${SLUG}/edit`);
  assert.equal(edit.status, 200);
  ids.edit2 = edit.body.id;
  draftIds.push(ids.edit2);
  assert.notEqual(ids.edit2, ids.edit, 'a new draft once the last change was approved');
  const saved = await call('teacher', 'PUT', `/studio/drafts/${ids.edit2}`, { details: details({ priceMinor: 0, categoryId: ids.sub }), content: edit.body.content });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.equal((await call('teacher', 'POST', `/studio/drafts/${ids.edit2}/submit`)).status, 200);

  const cats = await call('mod', 'POST', '/admin/categories', { name: 'Tb NoSQL', parentId: ids.top });
  assert.equal(cats.status, 201);
  ids.sub2 = cats.body.find((c) => c.id === ids.top).children.find((c) => c.slug === 'tb-nosql').id;
  const approved = await call('mod', 'POST', `/admin/review/drafts/${ids.edit2}/approve`, { checklist: ALL_OK, categoryId: ids.sub2 });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  assert.equal(approved.body.contentPath, `tb-databases/tb-nosql/${SLUG}`);

  if (!COURSES_DIR) t.diagnostic('COURSES_DIR is not set here: the folders were not checked');
  else {
    assert.ok(existsSync(join(COURSES_DIR, 'tb-databases', 'tb-nosql', SLUG, 'index.html')), 'the course is in its new folder');
    assert.equal(existsSync(join(COURSES_DIR, 'tb-databases', 'tb-sql', SLUG)), false, 'the old folder is removed');
  }
  const course = await api('GET', `/catalog/courses/${SLUG}`);
  assert.equal(course.body.category.slug, 'tb-nosql');
  assert.equal(course.body.priceMinor, 0, 'the course is free now');

  const audits = await prisma.auditLog.findMany({ where: { action: 'course.approve-update', actorId: s.modUser.id }, orderBy: { createdAt: 'desc' }, take: 5 });
  const audit = audits.find((a) => a.after?.draftId === ids.edit2);
  assert.equal(audit?.before?.contentPath, `tb-databases/tb-sql/${SLUG}`);
  assert.equal(audit?.after?.contentPath, `tb-databases/tb-nosql/${SLUG}`);
});

tc('API-INS-17', async () => {
  const list = await call('teacher', 'GET', '/studio/drafts');
  assert.equal(list.status, 200);
  const ours = list.body.filter((d) => d.slug === SLUG);
  assert.equal(ours.length, 1, 'the course is listed once');
  assert.equal(ours[0].id, ids.edit2, 'as its newest version');
  assert.equal(ours[0].status, 'APPROVED');
  assert.equal(ours[0].courseSlug, SLUG);
  assert.equal(ours[0].pageCount, 4);
  assert.deepEqual(ours[0].category, { name: 'Tb NoSQL', parent: TOP });
  assert.ok(list.body.every((d) => d.author.email === TEST_INSTRUCTOR.email), "only the instructor's own drafts");
  assert.equal((await call('mod', 'GET', '/studio/drafts')).status, 403);

  const cats = await call('teacher', 'GET', '/studio/categories');
  assert.equal(cats.status, 200);
  const pl = cats.body.find((c) => c.slug === 'programming-languages');
  assert.ok(pl && pl.children.length >= 4, 'Programming languages and its subcategories');
  const tb = cats.body.find((c) => c.slug === 'tb-databases');
  assert.deepEqual(tb.children.map((c) => c.slug).sort(), ['tb-nosql', 'tb-sql']);
  for (const c of cats.body) for (const sub of c.children) assert.equal('children' in sub, false, 'two levels only');
});

// ------------------------------------------------------------------ details, creating, deleting and other guards

tc('API-INS-08', async () => {
  const draft = await newDraft('teacher', 'TB Details Check');
  const base = { slug: 'tb-details-check', title: 'TB Details Check' };
  const bad = {
    'an address with capitals': { slug: 'TB-Details' },
    'a negative price': { priceMinor: -1 },
    'a price over ₹1,00,000': { priceMinor: 10_000_001 },
    'an unknown level': { level: 'EXPERT' },
    'an unknown code language': { codeLanguage: 'RUBY' },
    'negative free pages': { previewPages: -1 },
    'half a free page': { previewPages: 2.5 },
    '21 outcomes': { outcomes: Array.from({ length: 21 }, (_, i) => `Outcome ${i + 1}`) },
    'a top-level category': { categoryId: ids.top },
  };
  for (const [what, over] of Object.entries(bad)) {
    const res = await call('teacher', 'PUT', `/studio/drafts/${draft.id}`, { details: details({ ...base, ...over }), content: content() });
    assert.equal(res.status, 400, `${what} is refused`);
  }
  const unchanged = await call('teacher', 'GET', `/studio/drafts/${draft.id}`);
  assert.equal(unchanged.body.pageCount, 1, 'nothing was saved');

  const free = await call('teacher', 'PUT', `/studio/drafts/${draft.id}`, { details: details({ ...base, priceMinor: 0 }), content: content() });
  assert.equal(free.status, 200, JSON.stringify(free.body));
  assert.equal(free.body.priceMinor, 0);
  assert.equal(free.body.pageCount, 4);
});

tc('API-INS-09', async () => {
  const a = await newDraft('teacher', 'TB Same Title');
  const b = await newDraft('teacher', 'TB Same Title');
  assert.equal(a.slug, 'tb-same-title');
  assert.equal(b.slug, 'tb-same-title-2');
  const blank = await newDraft('teacher', '   ');
  assert.equal(blank.title, 'Untitled course');
  assert.match(blank.slug, /^untitled-course(-\d+)?$/);
  assert.equal((await call('teacher', 'POST', '/studio/drafts', { title: 'x'.repeat(121) })).status, 400);
});

tc('API-INS-10', async () => {
  const draft = await newDraft('teacher', 'TB Delete Me');
  await call('teacher', 'PUT', `/studio/drafts/${draft.id}`, { details: details({ slug: 'tb-delete-me', title: 'TB Delete Me' }), content: content() });
  assert.equal((await call('teacher', 'POST', `/studio/drafts/${draft.id}/submit`)).status, 200);
  assert.equal((await call('teacher', 'DELETE', `/studio/drafts/${draft.id}`)).status, 409, 'not while it is in review');
  assert.equal((await call('teacher', 'POST', `/studio/drafts/${draft.id}/withdraw`)).status, 200);
  assert.equal((await call('teacher', 'DELETE', `/studio/drafts/${ids.draft}`)).status, 409, 'not a published version');
  assert.equal((await call('mod', 'DELETE', `/studio/drafts/${draft.id}`)).status, 403, 'not by someone else');
  const removed = await call('teacher', 'DELETE', `/studio/drafts/${draft.id}`);
  assert.equal(removed.status, 200);
  assert.equal((await call('teacher', 'GET', `/studio/drafts/${draft.id}`)).status, 404);
});

tc('API-INS-13', async () => {
  const mod = await prisma.user.findUnique({ where: { email: TEST_MODERATOR.email }, select: { id: true, roles: true } });
  await prisma.user.update({ where: { id: mod.id }, data: { roles: [...new Set([...mod.roles, 'INSTRUCTOR'])] } });
  try {
    const draft = await newDraft('mod', 'TB Own Review');
    const saved = await call('mod', 'PUT', `/studio/drafts/${draft.id}`, { details: details({ slug: 'tb-own-review', title: 'TB Own Review' }), content: content() });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    assert.equal((await call('mod', 'POST', `/studio/drafts/${draft.id}/submit`)).status, 200);
    const approve = await call('mod', 'POST', `/admin/review/drafts/${draft.id}/approve`, { checklist: ALL_OK, categoryId: ids.sub });
    assert.equal(approve.status, 403);
    assert.match(JSON.stringify(approve.body), /Another reviewer must review your own course/);
    assert.equal((await call('mod', 'POST', `/admin/review/drafts/${draft.id}/reject`, { note: 'Rejecting my own course.' })).status, 403);
    assert.equal((await call('mod', 'GET', `/studio/drafts/${draft.id}`)).body.status, 'IN_REVIEW');
  } finally {
    await prisma.user.update({ where: { id: mod.id }, data: { roles: mod.roles } });
  }
});

tc('API-INS-14', async () => {
  // Its own course of another instructor: the real catalog may all be assigned to the test instructor.
  const other = await prisma.user.create({ data: { email: OTHER_EMAIL, name: 'TB Other Teacher', roles: ['INSTRUCTOR'], emailVerifiedAt: new Date() } });
  await prisma.course.create({ data: { slug: 'tb-someone-elses', title: 'TB Someone Else’s Course', status: 'PUBLISHED', publishedAt: new Date(), instructorId: other.id } });
  assert.equal((await call('teacher', 'POST', '/studio/courses/tb-someone-elses/edit')).status, 404, "another instructor's course");
  assert.equal((await call('teacher', 'POST', '/studio/courses/tb-no-such-course/edit')).status, 404);
  assert.equal((await call('teacher', 'POST', '/studio/courses/Bad_Address/edit')).status, 404);
  assert.equal((await call('learner', 'POST', `/studio/courses/${SLUG}/edit`)).status, 403);
});

tc('API-INS-15', async () => {
  const draft = await newDraft('teacher', 'TB Preview Only');
  const get = (who, file) =>
    fetch(`${API}/studio/drafts/${draft.id}/preview/${file}`, { headers: s[who] ? { cookie: `${SESSION_COOKIE}=${encodeURIComponent(s[who])}` } : {} });

  const own = await get('teacher', 'index.html');
  assert.equal(own.status, 200);
  assert.match(own.headers.get('cache-control') ?? '', /no-store/);
  assert.match(own.headers.get('x-robots-tag') ?? '', /noindex/);
  assert.equal((await get('guest', 'index.html')).status, 401);
  assert.equal((await get('mod', 'index.html')).status, 404, 'not before it is submitted');

  for (const path of ['..%2F..%2F..%2Fpackage.json', 'js%2F..%2F..%2F..%2F.env', 'content%2F..%2F.draft-version']) {
    const res = await get('teacher', path);
    assert.ok(res.status >= 400, `${decodeURIComponent(path)} is refused (got ${res.status})`);
  }
});

// ------------------------------------------------------------------ the instructor and review pages (apps/web)

tc('WEB-19', async () => {
  const teacher = await page('/instructor', { session: s.teacher });
  assert.equal(teacher.status, 200);
  assert.match(teacher.html, /My courses/);
  assert.match(teacher.main, /TB Builder: SQL Basics/);
  assert.match(teacher.main, /Tb Databases/);
  const learner = await page('/instructor', { session: s.learner });
  assert.equal(learner.status, 200);
  assert.match(learner.html, /Teach on Qademy/);
  assert.match(learner.main, /Become an instructor/);
  assert.match(learner.main, /href="\/instructor\/apply"/, 'offers Apply to teach');
  assert.doesNotMatch(learner.main, /TB Builder: SQL Basics/);
});

tc('WEB-20', async () => {
  const draft = await newDraft('teacher', 'TB Builder Page');
  const path = `/instructor/courses/${draft.id}`;
  const author = await page(path, { session: s.teacher });
  assert.equal(author.status, 200);
  assert.match(author.html, /TB Builder Page/);
  const learner = await page(path, { session: s.learner });
  assert.ok([303, 307, 308].includes(learner.status), `learner redirected (got ${learner.status})`);
  assert.match(learner.location ?? '', /\/instructor$/);
  const guest = await page(path);
  assert.ok([303, 307, 308].includes(guest.status));
  assert.match(decodeURIComponent(guest.location ?? ''), new RegExp(`/login\\?next=${path}$`));
  assert.equal((await page('/instructor/courses/nosuchdraft000', { session: s.teacher })).status, 404);
});

tc('WEB-21', async () => {
  const mod = await page('/admin/review', { session: s.mod });
  assert.equal(mod.status, 200);
  assert.match(mod.html, /Course review/);
  assert.match(mod.main, /TB Builder: SQL Basics/);
  const teacher = await page('/admin/review', { session: s.teacher });
  assert.ok([303, 307, 308].includes(teacher.status), `instructor redirected (got ${teacher.status})`);
  assert.match(teacher.location ?? '', /\/admin$/);
  const unsubmitted = await newDraft('teacher', 'TB Not Submitted');
  assert.equal((await page(`/admin/review/${unsubmitted.id}`, { session: s.mod })).status, 404);
});

// ------------------------------------------------------------------ courses imported from lesson packages

/**
 * A published course made by hand, the way the imported courses are: its own package (with a file the templates don't
 * have), page ids of its own, HTML with SVG and C++ in it, player settings and a quiz with a gap; owned by another
 * instructor, with lectures and a catalog position.
 */
async function makeImportedCourse() {
  const dir = join(COURSES_DIR, IMPORTED_PATH);
  cpSync(join(TEMPLATES_DIR, 'python'), dir, { recursive: true });
  writeFileSync(join(dir, 'js', 'tb-own-player.js'), '// only this package has it\n');
  const index = readFileSync(join(dir, 'index.html'), 'utf8');
  const tags = [...index.matchAll(/[ \t]*<script[^>]*\ssrc="content\/[^"]+\.js"[^>]*><\/script>\r?\n?/g)];
  let html = index;
  // Like the real packages: module files, then the last module in final.js (a name the builder doesn't use).
  const ours = '<script src="content/course.js"></script>\n<script src="content/module1.js"></script>\n<script src="content/final.js"></script>\n';
  html = html.slice(0, tags[0].index) + ours + html.slice(tags.at(-1).index + tags.at(-1)[0].length);
  writeFileSync(join(dir, 'index.html'), html);
  rmSync(join(dir, 'content'), { recursive: true, force: true });
  mkdirSync(join(dir, 'content'));
  writeFileSync(join(dir, 'content', 'course.js'), `window.QADEMY = { title: 'TB Imported Course', brand: 'Qademy.tech', idPrefix: 'tbi', modules: [] };\n`);
  const module1 = {
    id: 'tbi-m1',
    title: 'Module 1: Basics',
    short: 'Basics',
    sections: [
      {
        title: '1.1 Start',
        pages: [
          {
            id: 'tbi-m1-intro',
            title: 'Introduction',
            html: '<p>Store numbers in a <code>vector<int></code>.</p><figure><svg viewBox="0 0 10 10" role="img" aria-label="A box"><rect class="dg-box" x="1" y="1" width="8" height="8"/><text class="dg-t" x="5" y="5">A</text></svg></figure>',
          },
          { id: 'tbi-m1-run', title: 'Run it', html: '<p>Type a number.</p>', code: 'a = input()\nprint(a)', input: ['7'], hint: '<p>Use <b>input()</b><img src="x" onerror="alert(1)"></p>' },
          { id: 'tbi-m1-lab', title: 'LAB: Two files', html: '<p>Finish both files.</p>', lab: true, files: [{ name: 'main.py', code: 'import util' }, { name: 'util.py', code: '' }] },
          {
            id: 'tbi-m1-quiz',
            title: 'Quiz',
            type: 'quiz',
            quiz: {
              kind: 'Quiz',
              minutes: 5,
              pass: 60,
              intro: 'One question.',
              questions: [{ q: '<p>Fill the gap: <span class="gap"></span>("hi")</p>', gap: true, options: ['<code>print</code>', '<code>echo</code>'], answer: [0], explain: '<code>print</code> shows text.' }],
            },
          },
        ],
      },
    ],
  };
  writeFileSync(join(dir, 'content', 'module1.js'), `QADEMY.modules.push(${JSON.stringify(module1)});\n`);
  const final = { id: 'tbi-final', title: 'Course completion', short: 'Final', sections: [{ title: 'Final test', pages: [{ id: 'tbi-final-test', title: 'Well done', html: '<p>Well done.</p>' }] }] };
  writeFileSync(join(dir, 'content', 'final.js'), `QADEMY.modules.push(${JSON.stringify(final)});\n`);

  const top = await prisma.category.create({ data: { name: 'Tb Imports', slug: 'tb-imports' } });
  const sub = await prisma.category.create({ data: { name: 'Tb Imported', slug: 'tb-imported', parentId: top.id } });
  const house = await prisma.user.create({ data: { email: HOUSE_EMAIL, name: 'TB House Team', roles: ['INSTRUCTOR'], emailVerifiedAt: new Date() } });
  const course = await prisma.course.create({
    data: {
      slug: IMPORTED,
      title: 'TB Imported Course',
      subtitle: 'A hand-made package for the tests',
      description: 'A course made by hand as a lesson package, the way the imported courses are, to open it in the builder.',
      level: 'BEGINNER',
      outcomes: ['Read input', 'Use two files'],
      requirements: ['A browser'],
      priceMinor: 0,
      status: 'PUBLISHED',
      publishedAt: new Date(),
      contentPath: IMPORTED_PATH,
      stats: { position: 7, prerequisites: [] },
      instructorId: house.id,
      categoryId: sub.id,
    },
  });
  await prisma.$transaction((tx) => syncCurriculum(tx, { courseId: course.id, slug: IMPORTED, pkg: loadCoursePackage(dir), previewPages: 2 }));
  ids.importedSub = sub.id;
  ids.house = house.id;
  ids.lectures = await prisma.lecture.findMany({ where: { section: { courseId: course.id } }, select: { id: true, sourceKey: true }, orderBy: { sourceKey: 'asc' } });
}

tc('API-INS-18', async () => {
  await makeImportedCourse();
  for (const who of ['teacher', 'learner']) {
    assert.equal((await call(who, 'GET', '/admin/courses')).status, 403, `${who} can't list courses`);
    assert.equal((await call(who, 'GET', '/admin/instructors')).status, 403);
  }
  const list = await call('mod', 'GET', '/admin/courses');
  assert.equal(list.status, 200);
  const row = list.body.find((c) => c.slug === IMPORTED);
  assert.deepEqual(row.instructor, { id: ids.house, name: 'TB House Team', email: HOUSE_EMAIL });
  assert.deepEqual(row.category, { name: 'Tb Imported', parent: 'Tb Imports' });
  const instructors = await call('mod', 'GET', '/admin/instructors');
  assert.ok(instructors.body.some((i) => i.email === TEST_INSTRUCTOR.email), 'the instructor can be chosen');
  assert.ok(!instructors.body.some((i) => i.email === TEST_LEARNER.email), 'a learner cannot');

  assert.equal((await call('teacher', 'POST', `/studio/courses/${IMPORTED}/edit`)).status, 404, "not the instructor's course yet");
  assert.equal((await call('mod', 'PUT', `/admin/courses/${IMPORTED}/instructor`, { instructorId: s.learnerUser.id })).status, 400);
  assert.equal((await call('mod', 'PUT', '/admin/courses/tb-no-such-course/instructor', { instructorId: s.teacherUser.id })).status, 404);
  assert.equal((await call('teacher', 'PUT', `/admin/courses/${IMPORTED}/instructor`, { instructorId: s.teacherUser.id })).status, 403);

  const assigned = await call('mod', 'PUT', `/admin/courses/${IMPORTED}/instructor`, { instructorId: s.teacherUser.id });
  assert.equal(assigned.status, 200, JSON.stringify(assigned.body));
  assert.equal(assigned.body.find((c) => c.slug === IMPORTED).instructor.email, TEST_INSTRUCTOR.email);
  const course = await prisma.course.findUnique({ where: { slug: IMPORTED }, select: { id: true, instructorId: true } });
  assert.equal(course.instructorId, s.teacherUser.id);
  const audit = await prisma.auditLog.findFirst({ where: { action: 'course.assign', targetId: course.id } });
  assert.deepEqual([audit.before, audit.after], [{ instructorId: ids.house }, { instructorId: s.teacherUser.id }]);
  const note = await prisma.notification.findFirst({ where: { type: 'course.assigned', user: { email: TEST_INSTRUCTOR.email } }, orderBy: { createdAt: 'desc' } });
  assert.match(note.title, /You now teach “TB Imported Course”/);

  const taught = await call('teacher', 'GET', '/studio/courses');
  assert.equal(taught.status, 200);
  const mine = taught.body.find((c) => c.slug === IMPORTED);
  assert.deepEqual({ builtHere: mine.builtHere, openDraft: mine.openDraft }, { builtHere: false, openDraft: null });
  assert.equal((await call('learner', 'GET', '/studio/courses')).status, 403);
});

tc('WEB-22', async () => {
  const mod = await page('/admin/courses', { session: s.mod });
  assert.equal(mod.status, 200);
  assert.match(mod.html, /Courses and instructors/);
  assert.match(mod.html, /TB Imported Course/);
  const teacher = await page('/admin/courses', { session: s.teacher });
  assert.ok([303, 307, 308].includes(teacher.status), `instructor redirected (got ${teacher.status})`);
  assert.match(teacher.location ?? '', /\/admin$/);
  const guest = await page('/admin/courses');
  assert.ok([303, 307, 308].includes(guest.status));
  assert.match(decodeURIComponent(guest.location ?? ''), /\/login\?next=\/admin\/courses$/);
  const mine = await page('/instructor', { session: s.teacher });
  // My courses: four groups that open and close, always in this order; the assigned course is under Published.
  const at = ['building', 'awaiting-moderator', 'waiting-for-me', 'published'].map((id) => mine.html.indexOf(`<details id="${id}"`));
  assert.ok(at.every((i, n) => i > 0 && (n === 0 || i > at[n - 1])), `the groups are in order (${at})`);
  for (const title of ['Building under progress', 'Awaiting moderator’s response', 'Moderator waiting for my response', 'Published']) assert.ok(mine.html.includes(title), title);
  assert.ok(mine.html.indexOf('TB Imported Course') > at[3], 'the assigned course is under Published');
  assert.match(mine.html, /not changed in the builder yet/);
});

tc('API-INS-19', async () => {
  const opened = await call('teacher', 'POST', `/studio/courses/${IMPORTED}/edit`);
  assert.equal(opened.status, 200, JSON.stringify(opened.body));
  const d = opened.body;
  draftIds.push(d.id);
  ids.imported = d.id;
  assert.equal((await call('teacher', 'POST', `/studio/courses/${IMPORTED}/edit`)).body.id, d.id, 'opened again, not copied');
  assert.deepEqual(
    { slug: d.slug, isUpdate: d.isUpdate, status: d.status, codeLanguage: d.codeLanguage, previewPages: d.previewPages, categoryId: d.categoryId, contentPath: d.contentPath },
    { slug: IMPORTED, isUpdate: true, status: 'DRAFT', codeLanguage: 'PYTHON', previewPages: 2, categoryId: ids.importedSub, contentPath: IMPORTED_PATH },
  );
  assert.deepEqual(d.outcomes, ['Read input', 'Use two files']);
  const c = d.content;
  assert.equal(c.source, 'package');
  assert.deepEqual(c.extra, { brand: 'Qademy.tech', idPrefix: 'tbi' });
  assert.deepEqual([c.modules[0].id, c.modules[0].extra], ['tbi-m1', { short: 'Basics' }]);
  assert.equal(c.modules[0].lessons[0].title, '1.1 Start');
  const [intro, run, lab, quiz] = c.modules[0].lessons[0].pages;
  assert.deepEqual([intro.id, run.id, lab.id, quiz.id], ['tbi-m1-intro', 'tbi-m1-run', 'tbi-m1-lab', 'tbi-m1-quiz'], 'page ids are kept');
  assert.deepEqual([intro.kind, intro.format], ['text', 'html']);
  assert.match(intro.markdown, /<code>vector<int><\/code>/, 'the HTML as written');
  assert.deepEqual([run.kind, run.code, run.extra.input], ['code', 'a = input()\nprint(a)', ['7']]);
  assert.match(run.extra.hint, /onerror/, 'kept as written; sanitized when published');
  assert.equal(lab.kind, 'lab');
  assert.equal(lab.extra.files.length, 2);
  assert.deepEqual([quiz.quiz.format, quiz.quiz.questions[0].extra, quiz.quiz.pass], ['html', { gap: true }, 60]);

  // The preview uses the package's own player files and sanitized HTML.
  const own = await fetch(`${API}/studio/drafts/${d.id}/preview/js/tb-own-player.js`, { headers: { cookie: `${SESSION_COOKIE}=${s.teacher}` } });
  assert.equal(own.status, 200, "the package's own player files");
  const preview = await fetch(`${API}/studio/drafts/${d.id}/preview/content.js`, { headers: { cookie: `${SESSION_COOKIE}=${s.teacher}` } });
  const js = await preview.text();
  assert.equal(preview.status, 200);
  assert.match(js, /vector&lt;int&gt;/);
  assert.doesNotMatch(js, /onerror/);
  assert.match(js, /"idPrefix":\s*"tbi"/);

  intro.markdown += '<p onclick="steal()">Changed by the test.</p><script>alert(1)</script>';
  const saved = await call('teacher', 'PUT', `/studio/drafts/${d.id}`, { details: { ...detailsOf(d) }, content: c });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.doesNotMatch(readFileSync(join(COURSES_DIR, IMPORTED_PATH, 'content', 'module1.js'), 'utf8'), /Changed by the test/, 'learners still get the original');
});

tc('API-INS-20', async () => {
  const submitted = await call('teacher', 'POST', `/studio/drafts/${ids.imported}/submit`);
  assert.equal(submitted.status, 200, JSON.stringify(submitted.body));
  const approved = await call('mod', 'POST', `/admin/review/drafts/${ids.imported}/approve`, { checklist: ALL_OK, categoryId: ids.importedSub });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  assert.equal(approved.body.contentPath, IMPORTED_PATH, 'it stays in its folder');

  const dir = join(COURSES_DIR, IMPORTED_PATH);
  assert.match(readFileSync(join(dir, 'content', 'course.js'), 'utf8'), /written by Qademy's course builder/);
  assert.ok(existsSync(join(dir, 'js', 'tb-own-player.js')), 'its own player files are kept');
  const pkg = loadCoursePackage(dir);
  assert.deepEqual([pkg.brand, pkg.idPrefix, pkg.modules[0].id], ['Qademy.tech', 'tbi', 'tbi-m1']);
  assert.deepEqual([pkg.modules[0].title, pkg.modules[0].short], ['Module 1: Basics', 'Module 1: Basics'], 'the player shows the module title, not the package\'s own label');
  assert.deepEqual(pkg.modules.map((m) => m.id), ['tbi-m1', 'tbi-final'], 'the modules keep their order');
  const [intro, run, lab, quiz] = pkg.modules[0].sections[0].pages;
  assert.match(intro.html, /<p>Changed by the test\.<\/p>/);
  assert.doesNotMatch(intro.html, /onclick|<script/);
  assert.match(intro.html, /vector&lt;int&gt;/, 'C++ shows as text');
  assert.match(intro.html, /<svg viewBox="0 0 10 10"[^>]*><rect class="dg-box"/, 'the diagram is kept');
  assert.deepEqual(run.input, ['7']);
  assert.doesNotMatch(run.hint, /onerror/);
  assert.match(run.hint, /<b>input\(\)<\/b>/);
  assert.equal(lab.lab, true);
  assert.equal(lab.files.length, 2);
  assert.equal('code' in lab, false, 'a lab given as files gets no empty code');
  assert.equal(quiz.quiz.questions[0].gap, true);

  const archived = readdirSync(join(ARCHIVE_DIR, 'tb-imports', 'tb-imported')).filter((n) => n.startsWith('tb-imported-course@'));
  assert.equal(archived.length, 1, 'the hand-made original is archived');
  assert.doesNotMatch(readFileSync(join(ARCHIVE_DIR, 'tb-imports', 'tb-imported', archived[0], 'content', 'course.js'), 'utf8'), /course builder/);

  const course = await prisma.course.findUnique({ where: { slug: IMPORTED }, select: { id: true, instructorId: true, stats: true } });
  assert.equal(course.instructorId, s.teacherUser.id);
  assert.equal(course.stats.position, 7, 'its place in the catalog is kept');
  const lectures = await prisma.lecture.findMany({ where: { section: { courseId: course.id } }, select: { id: true, sourceKey: true }, orderBy: { sourceKey: 'asc' } });
  assert.deepEqual(lectures, ids.lectures, "the same lecture rows, so learners' progress stays");

  const again = await call('teacher', 'POST', `/studio/courses/${IMPORTED}/edit`);
  assert.equal(again.status, 200);
  draftIds.push(again.body.id);
  assert.notEqual(again.body.id, ids.imported);
  assert.equal(again.body.content.source, 'package', 'the next edit starts from the approved version');
  assert.match(again.body.content.modules[0].lessons[0].pages[0].markdown, /Changed by the test/);
});

tc('API-INS-21', async () => {
  const board = async () => {
    const res = await call('mod', 'GET', '/admin/review/board');
    assert.equal(res.status, 200);
    return res.body;
  };
  const groupOf = (b, id) => Object.entries(b).filter(([, list]) => list.some((d) => d.id === id)).map(([k]) => k);
  assert.equal((await call('teacher', 'GET', '/admin/review/board')).status, 403);

  // A new subcategory proposed in the builder is kept with the draft.
  const draft = await newDraft('teacher', 'TB Board Course');
  const slug = 'tb-board-course';
  const proposed = await call('teacher', 'PUT', `/studio/drafts/${draft.id}`, {
    details: details({ slug, title: 'TB Board Course', categoryId: null, newCategoryName: '  Tb   Proposed ', newCategoryParentId: ids.top }),
    content: content(),
  });
  assert.equal(proposed.status, 200, JSON.stringify(proposed.body));
  assert.deepEqual([proposed.body.newCategoryName, proposed.body.newCategoryParentId], ['Tb Proposed', ids.top]);
  const save = (over = {}) => call('teacher', 'PUT', `/studio/drafts/${draft.id}`, { details: details({ slug, title: 'TB Board Course', categoryId: ids.sub, ...over }), content: content() });
  assert.equal((await save()).body.newCategoryName, null, 'an existing subcategory replaces the proposal');

  assert.equal((await call('teacher', 'POST', `/studio/drafts/${draft.id}/submit`)).status, 200);
  assert.deepEqual(groupOf(await board(), draft.id), ['awaiting']);

  // Opening it starts the review (the author can't), and the first reviewer keeps it.
  assert.equal((await call('teacher', 'POST', `/admin/review/drafts/${draft.id}/start`)).status, 403);
  const started = await call('mod', 'POST', `/admin/review/drafts/${draft.id}/start`);
  assert.equal(started.status, 200);
  assert.equal(started.body.reviewer, TEST_MODERATOR.name);
  assert.equal((await call('mod', 'POST', `/admin/review/drafts/${draft.id}/start`)).body.reviewStartedAt, started.body.reviewStartedAt);
  let b = await board();
  assert.deepEqual(groupOf(b, draft.id), ['inProgress']);
  assert.equal(b.inProgress.find((d) => d.id === draft.id).reviewer.name, TEST_MODERATOR.name);

  // Sent back: waiting for the instructor, also while they change it.
  assert.equal((await call('mod', 'POST', `/admin/review/drafts/${draft.id}/reject`, { note: 'Please add one more example.' })).status, 200);
  assert.deepEqual(groupOf(await board(), draft.id), ['sentBack']);
  // Free preview pages: any number the instructor chooses, or All (PREVIEW_ALL).
  assert.equal((await save({ previewPages: -1 })).status, 400);
  assert.equal((await save({ previewPages: 10_001 })).status, 400);
  assert.equal((await save({ previewPages: 75 })).body.previewPages, 75);
  const changed = await save({ previewPages: 10_000 });
  assert.deepEqual([changed.body.status, changed.body.previewPages], ['DRAFT', 10_000]);
  assert.deepEqual(groupOf(await board(), draft.id), ['sentBack']);

  // Submitted again, it waits for a review afresh; approved, it is published.
  assert.equal((await call('teacher', 'POST', `/studio/drafts/${draft.id}/submit`)).status, 200);
  b = await board();
  assert.deepEqual(groupOf(b, draft.id), ['awaiting']);
  assert.equal(b.awaiting.find((d) => d.id === draft.id).reviewStartedAt, null);
  assert.equal((await call('mod', 'POST', `/admin/review/drafts/${draft.id}/approve`, { checklist: ALL_OK, categoryId: ids.sub })).status, 200);
  b = await board();
  assert.deepEqual(groupOf(b, draft.id), ['published']);
  const course = await prisma.course.findUnique({ where: { slug }, select: { id: true } });
  assert.equal(b.published.filter((d) => d.courseSlug === slug).length, 1, 'one row per published course');
  assert.ok(course);
  const lectures = await prisma.lecture.findMany({ where: { section: { courseId: course.id } }, select: { isFreePreview: true } });
  assert.ok(lectures.length > 1 && lectures.every((l) => l.isFreePreview), 'All: every page is a free preview');
});

/** The details part of a draft, as the builder sends it. */
function detailsOf(d) {
  const { slug, title, subtitle, description, level, outcomes, requirements, priceMinor, codeLanguage, previewPages, categoryId } = d;
  return { slug, title, subtitle, description, level, outcomes, requirements, priceMinor, codeLanguage, previewPages, categoryId };
}

tc('API-INS-22', async () => {
  // A course of one page can be submitted and published: here, a quiz on its own.
  const quizOnly = await newDraft('teacher', 'TB One Quiz');
  const one = {
    modules: [{ id: rid(), title: 'Check yourself', lessons: [{ id: rid(), title: 'Quiz', pages: [
      { id: rid(), title: 'A short quiz', kind: 'quiz', markdown: '', quiz: { kind: 'Quiz', minutes: 0, pass: 50, questions: [{ q: 'Is one page enough?', options: ['Yes', 'No'], answer: [0] }] } },
    ] }] }],
  };
  const saved = await call('teacher', 'PUT', `/studio/drafts/${quizOnly.id}`, { details: details({ slug: 'tb-one-quiz', title: 'TB One Quiz' }), content: one });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.deepEqual(saved.body.problems ?? [], [], 'nothing missing');
  assert.equal((await call('teacher', 'POST', `/studio/drafts/${quizOnly.id}/submit`)).status, 200);
  const published = await call('mod', 'POST', `/admin/review/drafts/${quizOnly.id}/approve`, { checklist: ALL_OK, categoryId: ids.sub });
  assert.equal(published.status, 200, JSON.stringify(published.body));
  assert.equal((await prisma.course.findUnique({ where: { slug: 'tb-one-quiz' }, select: { status: true } }))?.status, 'PUBLISHED');

  // A course with no pages can't be submitted…
  const empty = await newDraft('teacher', 'TB No Pages');
  const none = await call('teacher', 'PUT', `/studio/drafts/${empty.id}`, { details: details({ slug: 'tb-no-pages', title: 'TB No Pages' }), content: { modules: [] } });
  assert.equal(none.status, 200, JSON.stringify(none.body));
  const refused = await call('teacher', 'POST', `/studio/drafts/${empty.id}/submit`);
  assert.equal(refused.status, 400);
  assert.ok(refused.body.problems.includes('A course needs at least one page.'), JSON.stringify(refused.body));

  // …nor published: a course that reaches the moderator without pages (a rule that changed while it waited) is refused.
  assert.equal((await call('teacher', 'PUT', `/studio/drafts/${empty.id}`, { details: details({ slug: 'tb-no-pages', title: 'TB No Pages' }), content: one })).status, 200);
  assert.equal((await call('teacher', 'POST', `/studio/drafts/${empty.id}/submit`)).status, 200);
  await prisma.courseDraft.update({ where: { id: empty.id }, data: { content: { modules: [] } } });
  const approve = await call('mod', 'POST', `/admin/review/drafts/${empty.id}/approve`, { checklist: ALL_OK, categoryId: ids.sub });
  assert.equal(approve.status, 400);
  assert.equal(approve.body.code, 'TOO_FEW_PAGES');
  assert.match(approve.body.message, /at least one page/);
  assert.equal(await prisma.course.findUnique({ where: { slug: 'tb-no-pages' } }), null, 'nothing was published');
  assert.equal((await call('teacher', 'GET', `/studio/drafts/${empty.id}`)).body.status, 'IN_REVIEW', 'still waiting for review');
});
