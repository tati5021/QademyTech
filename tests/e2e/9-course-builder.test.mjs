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
import { SESSION_COOKIE } from '@qademy/shared';
import { API, api, assertStackUp, login, page, prisma, reseed, TEST_LEARNER } from './helpers.mjs';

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
  assert.equal((await call('mod', 'POST', `/admin/review/drafts/${ids.draft}/approve`, { categoryId: ids.sub })).status, 409);
  assert.equal((await call('mod', 'POST', `/admin/review/drafts/${ids.draft}/reject`, { note: 'Too late to change this one.' })).status, 409);
  const unsubmitted = await newDraft('teacher', 'TB Unsubmitted');
  assert.equal((await call('mod', 'POST', `/admin/review/drafts/${unsubmitted.id}/approve`, { categoryId: ids.sub })).status, 404);
  assert.equal((await call('mod', 'POST', `/admin/review/drafts/${unsubmitted.id}/reject`, { note: 'Not submitted, cannot reject.' })).status, 404);
  assert.equal((await call('mod', 'POST', '/admin/review/drafts/nosuchdraft000/approve', { categoryId: ids.sub })).status, 404);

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
  const approved = await call('mod', 'POST', `/admin/review/drafts/${ids.edit2}/approve`, { categoryId: ids.sub2 });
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
    '51 free pages': { previewPages: 51 },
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
    const approve = await call('mod', 'POST', `/admin/review/drafts/${draft.id}/approve`, { categoryId: ids.sub });
    assert.equal(approve.status, 403);
    assert.match(JSON.stringify(approve.body), /Another reviewer must review your own course/);
    assert.equal((await call('mod', 'POST', `/admin/review/drafts/${draft.id}/reject`, { note: 'Rejecting my own course.' })).status, 403);
    assert.equal((await call('mod', 'GET', `/studio/drafts/${draft.id}`)).body.status, 'IN_REVIEW');
  } finally {
    await prisma.user.update({ where: { id: mod.id }, data: { roles: mod.roles } });
  }
});

tc('API-INS-14', async () => {
  const imported = await prisma.course.findFirst({ where: { status: 'PUBLISHED', slug: { not: { startsWith: 'tb-' } } }, select: { slug: true } });
  assert.equal((await call('teacher', 'POST', `/studio/courses/${imported.slug}/edit`)).status, 404, "another instructor's course");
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
  assert.match(teacher.html, /TB Builder: SQL Basics/);
  assert.match(teacher.html, /Tb Databases/);
  const learner = await page('/instructor', { session: s.learner });
  assert.equal(learner.status, 200);
  assert.match(learner.html, /Teach on Qademy/);
  assert.match(learner.html, /not an instructor account yet/);
  assert.doesNotMatch(learner.html, /TB Builder: SQL Basics/);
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
  assert.match(mod.html, /TB Builder: SQL Basics/);
  const teacher = await page('/admin/review', { session: s.teacher });
  assert.ok([303, 307, 308].includes(teacher.status), `instructor redirected (got ${teacher.status})`);
  assert.match(teacher.location ?? '', /\/admin$/);
  const unsubmitted = await newDraft('teacher', 'TB Not Submitted');
  assert.equal((await page(`/admin/review/${unsubmitted.id}`, { session: s.mod })).status, 404);
});
