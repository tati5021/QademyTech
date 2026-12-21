/**
 * Assignments (FR-INS-007, FR-LRN-008, FR-INS-016, suite API-ASG): the test instructor builds a course with an
 * assignment they grade, one graded by peers, and a quiz with a true-or-false question; the moderator publishes it.
 * Learners hand in work in the player, the instructor sends it back or grades it with feedback, peers grade each
 * other's, and a pass completes the page.
 *
 * Uses the seeded instructor and moderator, and tb- learners made for the run. Everything is named tb-asg… (drafts,
 * the course, categories, its folder under COURSES_DIR) and deleted afterwards, with the files handed in. UI-93 hands
 * in work in the Assignment panel beside the player; UI-94 grades it in Instructor › Assignments.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { SESSION_COOKIE } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, playerFrame, saveEvidence } from './browser.mjs';
import { ALL_OK, API, api, assertStackUp, cleanUp, createAccount, login, MAILPIT, prisma, reseed, waitForMail, WEB } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const UPLOADS_DIR = resolve(process.env.UPLOADS_DIR || join(import.meta.dirname, '..', '..', 'apps', 'api', 'uploads'));
const SLUG = 'tb-asg-course';
const TITLE = 'TB Assignments Course';
const INTRO = 'tbasgintro01';
const GRADED = 'tbasggraded1'; // graded by the instructor: text and files
const PEER = 'tbasgpeer001'; // graded by 2 peers: a link
const QUIZ = 'tbasgquiz001';
const A = (pageId) => `/learning/courses/${SLUG}/assignments/${pageId}`;

const s = {}; // sessions: teacher, mod, a, b, c (enrolled learners), out (not enrolled)
const people = {};
const ids = { drafts: [] };
const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const cookie = (who) => (s[who] ? { cookie: `${SESSION_COOKIE}=${encodeURIComponent(s[who])}` } : {});
const userId = async (who) => (await prisma.user.findUniqueOrThrow({ where: { email: people[who].email }, select: { id: true } })).id;
const PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n');

/** Upload a file to hand in, as the player does. */
async function upload(who, pageId, name, data, type = 'application/octet-stream') {
  const form = new FormData();
  form.append('file', new Blob([data], { type }), name);
  const res = await fetch(`${API}${A(pageId)}/files`, { method: 'POST', headers: cookie(who), body: form });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
/** GET through the site's own address, as a browser would. */
const fetchAs = (who, path) => fetch(`${WEB}${path}`, { headers: cookie(who), redirect: 'manual' });
const completed = async (who, pageId) =>
  !!(await prisma.lectureProgress.findFirst({ where: { userId: await userId(who), completedAt: { not: null }, lecture: { sourceKey: `${SLUG}/${pageId}` } } }));

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-asg' } }, select: { id: true } });
  const draftIds = [...new Set([...ids.drafts, ...drafts.map((d) => d.id)])];
  const courseIds = (await prisma.course.findMany({ where: { slug: { startsWith: 'tb-asg' } }, select: { id: true } })).map((c) => c.id);
  // The files handed in, then the work (it goes with the course's pages too).
  const files = await prisma.submissionFile.findMany({ where: { OR: [{ submission: { assignment: { lecture: { section: { courseId: { in: courseIds } } } } } }, { user: { email: { startsWith: 'tb-asg' } } }] }, select: { file: true } });
  for (const f of files) rmSync(join(UPLOADS_DIR, 'submissions', f.file), { force: true });
  await prisma.submissionFile.deleteMany({ where: { file: { in: files.map((f) => f.file) } } });
  await prisma.lectureProgress.deleteMany({ where: { lecture: { section: { courseId: { in: courseIds } } } } });
  await prisma.certificate.deleteMany({ where: { courseId: { in: courseIds } } }).catch(() => undefined);
  await prisma.enrollment.deleteMany({ where: { courseId: { in: courseIds } } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: draftIds } } });
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...draftIds, ...courseIds] } } });
  await prisma.course.deleteMany({ where: { id: { in: courseIds } } });
  await prisma.notification.deleteMany({ where: { body: { contains: TITLE } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-asg' }, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-asg' } } });
  await prisma.user.updateMany({ where: { email: { in: [TEST_INSTRUCTOR.email, TEST_MODERATOR.email] } }, data: { notificationPrefs: {} } });
  if (COURSES_DIR) rmSync(join(COURSES_DIR, 'tb-asg-topic'), { recursive: true, force: true });
  if (PREVIEWS_DIR && existsSync(PREVIEWS_DIR)) for (const id of draftIds) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
}

const content = {
  modules: [
    {
      id: 'tbasgmodule1',
      title: 'Module 1',
      lessons: [
        {
          id: 'tbasglesson1',
          title: 'Lesson 1',
          pages: [
            { id: INTRO, title: 'Welcome', kind: 'text', markdown: 'Read this first.' },
            {
              id: GRADED,
              title: 'Write a report',
              kind: 'assignment',
              markdown: 'Write a short report on **loops** and attach your code.',
              assignment: { points: 100, pass: 60, accepts: { text: true, link: false, files: true }, reviewer: 'instructor', peerReviews: 2, rubric: '- Correct: 60 points\n- Clear: 40 points' },
            },
            {
              id: PEER,
              title: 'Share your project',
              kind: 'assignment',
              markdown: 'Put your project online and share the link.',
              assignment: { points: 10, pass: 50, accepts: { text: false, link: true, files: false }, reviewer: 'peers', peerReviews: 2, rubric: '' },
            },
            {
              id: QUIZ,
              title: 'Check yourself',
              kind: 'quiz',
              markdown: '',
              quiz: { kind: 'Quiz', minutes: 0, pass: 50, questions: [{ type: 'true-false', q: 'A Python list can be changed after it is made.', options: [], answer: [0], explain: 'Lists are mutable.' }] },
            },
          ],
        },
      ],
    },
  ],
};

before(async () => {
  await assertStackUp();
  await reseed();
  await cleanUp();
  await removeTestData();
  for (const [who, email, password] of [
    ['teacher', TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password],
    ['mod', TEST_MODERATOR.email, TEST_MODERATOR.password],
  ]) {
    const res = await login(email, password);
    assert.equal(res.status, 200, `log in as ${email}`);
    s[who] = res.session.value;
  }
  const top = await prisma.category.create({ data: { name: 'Tb Asg Topic', slug: 'tb-asg-topic' } });
  ids.sub = (await prisma.category.create({ data: { name: 'Tb Asg Courses', slug: 'tb-asg-courses', parentId: top.id } })).id;
  for (const who of ['a', 'b', 'c', 'out']) {
    const acct = await createAccount(`asg-${who}`);
    s[who] = acct.session;
    people[who] = acct;
  }
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeTestData();
  await cleanUp();
  if (ids.deletedC) {
    await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: ids.deletedC }, { targetId: ids.deletedC }] } });
    await prisma.user.deleteMany({ where: { id: ids.deletedC } });
  }
  await prisma.$disconnect();
});

tc('API-ASG-01', async () => {
  const draft = await call('teacher', 'POST', '/studio/drafts', { title: TITLE });
  assert.equal(draft.status, 201, JSON.stringify(draft.body));
  ids.drafts.push(draft.body.id);
  const details = {
    slug: SLUG,
    title: TITLE,
    subtitle: 'A course made by the assignment tests.',
    description: 'A free course made by the tests, with work to hand in and grade, and a true-or-false question.',
    level: 'BEGINNER',
    outcomes: ['Hand in work'],
    requirements: [],
    priceMinor: 0,
    codeLanguage: 'PYTHON',
    previewPages: 0,
    categoryId: null,
  };
  // An assignment with nothing to hand in can't be submitted for review.
  const broken = structuredClone(content);
  broken.modules[0].lessons[0].pages[1].assignment.accepts = { text: false, link: false, files: false };
  const savedBroken = await call('teacher', 'PUT', `/studio/drafts/${draft.body.id}`, { details, content: broken });
  assert.equal(savedBroken.status, 200, JSON.stringify(savedBroken.body));
  const refused = await call('teacher', 'POST', `/studio/drafts/${draft.body.id}/submit`);
  assert.equal(refused.status, 400, JSON.stringify(refused.body));
  assert.match(JSON.stringify(refused.body), /choose what learners hand in/);

  const savedFixed = await call('teacher', 'PUT', `/studio/drafts/${draft.body.id}`, { details, content });
  assert.equal(savedFixed.status, 200, JSON.stringify(savedFixed.body));
  const saved = await call('teacher', 'GET', `/studio/drafts/${draft.body.id}`);
  assert.deepEqual(saved.body.content.modules[0].lessons[0].pages[1].assignment, content.modules[0].lessons[0].pages[1].assignment);
  assert.deepEqual(saved.body.content.modules[0].lessons[0].pages[3].quiz.questions[0].options, ['True', 'False']);
  const submitted = await call('teacher', 'POST', `/studio/drafts/${draft.body.id}/submit`);
  assert.equal(submitted.status, 200, JSON.stringify(submitted.body));
  const approved = await call('mod', 'POST', `/admin/review/drafts/${draft.body.id}/approve`, { checklist: ALL_OK, categoryId: ids.sub });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));

  // The assignments are stored with their settings; their pages are assignments.
  const rows = await prisma.assignment.findMany({ where: { lecture: { section: { course: { slug: SLUG } } } }, include: { lecture: { select: { sourceKey: true, type: true } } } });
  assert.equal(rows.length, 2);
  const graded = rows.find((r) => r.lecture.sourceKey === `${SLUG}/${GRADED}`);
  const peer = rows.find((r) => r.lecture.sourceKey === `${SLUG}/${PEER}`);
  assert.deepEqual([graded.points, graded.passPct, graded.acceptsText, graded.acceptsLink, graded.acceptsFiles, graded.reviewer], [100, 60, true, false, true, 'instructor']);
  assert.match(graded.rubricHtml, /<li>Correct: 60 points<\/li>/);
  assert.deepEqual([peer.points, peer.passPct, peer.acceptsLink, peer.reviewer, peer.peerReviews, peer.rubricHtml], [10, 50, true, 'peers', 2, null]);
  assert.ok(rows.every((r) => r.lecture.type === 'ASSIGNMENT'));
  const course = await prisma.course.findUniqueOrThrow({ where: { slug: SLUG }, select: { stats: true } });
  assert.equal(course.stats.assignments, 2);
  const page = await api('GET', `/catalog/courses/${SLUG}`);
  assert.equal(page.body.stats.assignments, 2);

  // The player's pages: the brief with what to hand in and how it is graded; true or false as a choice of two.
  const dir = join(COURSES_DIR, 'tb-asg-topic', 'tb-asg-courses', SLUG, 'content');
  const js = existsSync(dir) ? (await import('node:fs')).readdirSync(dir).map((f) => readFileSync(join(dir, f), 'utf8')).join('\n') : '';
  assert.match(js, /Hand in your work/);
  assert.match(js, /worth <strong>100 points<\/strong>; you pass with 60% \(60 points\)/);
  assert.match(js, /How your work is graded/);
  assert.match(js, /2 other learners grade it/);
  assert.match(js, /"options":\s*\[\s*"True",\s*"False"\s*\],\s*"answer":\s*\[\s*0\s*\]/);

  // The learner state lists the assignment pages.
  for (const who of ['a', 'b', 'c']) assert.equal((await call(who, 'POST', '/learning/enrollments', { slug: SLUG })).status, 200, `enrol ${who}`);
  const state = await call('a', 'GET', `/learning/courses/${SLUG}/state`);
  assert.deepEqual(state.body.assignmentPageIds.sort(), [GRADED, PEER].sort());
});

tc('API-ASG-02', async () => {
  // Nothing handed in yet; opening the page doesn't complete it.
  let view = await call('a', 'GET', A(GRADED));
  assert.equal(view.status, 200, JSON.stringify(view.body));
  assert.equal(view.body.mine, null);
  assert.equal(view.body.peer, null);
  assert.deepEqual(view.body.assignment, {
    pageId: GRADED,
    title: 'Write a report',
    points: 100,
    pass: 60,
    accepts: { text: true, link: false, files: true },
    reviewer: 'instructor',
    peerReviews: 2,
    rubricHtml: view.body.assignment.rubricHtml,
  });
  assert.equal((await call('a', 'POST', `/learning/player/${SLUG}/progress`, { pageId: GRADED })).status, 200);
  assert.equal(await completed('a', GRADED), false, 'an assignment is not completed by opening it');
  const forced = await call('a', 'POST', `/learning/player/${SLUG}/progress`, { pageId: GRADED, complete: true });
  assert.equal(forced.status, 400);
  assert.equal(forced.body.code, 'ASSIGNMENT_NOT_PASSED');

  // Upload a file and hand it in with text.
  const up = await upload('a', GRADED, 'loops report.pdf', PDF, 'application/pdf');
  assert.equal(up.status, 201, JSON.stringify(up.body));
  assert.equal(up.body.name, 'loops report.pdf');
  assert.match(up.body.url, /^\/submission-files\/[a-f0-9]{24}\.pdf$/);
  ids.fileA = up.body;
  let put = await call('a', 'PUT', `${A(GRADED)}/submission`, { text: 'Loops repeat code.', fileIds: [up.body.id] });
  assert.equal(put.status, 200, JSON.stringify(put.body));
  assert.equal(put.body.mine.status, 'SUBMITTED');
  assert.equal(put.body.mine.text, 'Loops repeat code.');
  assert.deepEqual(put.body.mine.files.map((f) => f.name), ['loops report.pdf']);
  assert.equal(put.body.mine.canEdit, true);
  assert.equal(put.body.mine.score, null);

  // The instructor is told, once, and finds it to grade.
  const teacherId = (await prisma.user.findUniqueOrThrow({ where: { email: TEST_INSTRUCTOR.email } })).id;
  let notes = await prisma.notification.findMany({ where: { userId: teacherId, type: 'assignment.submitted' } });
  assert.equal(notes.length, 1);
  assert.match(notes[0].title, /handed in work for “Write a report”/);
  assert.equal(notes[0].link, `/instructor/submissions/${put.body.mine.id}`);
  ids.subA = put.body.mine.id;

  // A change before grading: the text, a second file; no second notification.
  const up2 = await upload('a', GRADED, 'loops.py', Buffer.from('for i in range(3):\n    print(i)\n'), 'text/x-python');
  put = await call('a', 'PUT', `${A(GRADED)}/submission`, { text: 'Loops repeat code, a set number of times.', fileIds: [up.body.id, up2.body.id] });
  assert.equal(put.status, 200);
  assert.equal(put.body.mine.files.length, 2);
  notes = await prisma.notification.findMany({ where: { userId: teacherId, type: 'assignment.submitted' } });
  assert.equal(notes.length, 1, 'changing work before it is graded tells nobody again');

  const list = await call('teacher', 'GET', '/studio/submissions?filter=to-grade');
  assert.equal(list.status, 200, JSON.stringify(list.body));
  const row = list.body.submissions.find((r) => r.id === ids.subA);
  assert.ok(row, 'listed to grade');
  assert.equal(row.course.slug, SLUG);
  assert.equal(row.assignment.title, 'Write a report');
  assert.equal(row.learner.email, undefined, 'instructors don’t see learners’ email addresses');
  assert.ok(list.body.counts.SUBMITTED >= 1);
  assert.ok(list.body.courses.some((c) => c.slug === SLUG));
  const detail = await call('teacher', 'GET', `/studio/submissions/${ids.subA}`);
  assert.equal(detail.body.text, 'Loops repeat code, a set number of times.');
  assert.equal(detail.body.files.length, 2);
  assert.match(detail.body.assignmentInfo.rubricHtml, /Correct: 60 points/);
});

tc('API-ASG-03', async () => {
  const aId = await userId('a');
  await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${people.a.email}"`)}`, { method: 'DELETE' });
  // Sending work back needs to say what to change.
  const noReason = await call('teacher', 'POST', `/studio/submissions/${ids.subA}/return`, { feedback: ' ' });
  assert.equal(noReason.status, 400);
  assert.equal(noReason.body.message, 'Say what to change.');
  const back = await call('teacher', 'POST', `/studio/submissions/${ids.subA}/return`, { feedback: 'Explain while loops too.' });
  assert.equal(back.status, 201, JSON.stringify(back.body));
  assert.equal(back.body.status, 'RETURNED');
  let mine = (await call('a', 'GET', A(GRADED))).body.mine;
  assert.equal(mine.status, 'RETURNED');
  assert.equal(mine.feedback, 'Explain while loops too.');
  assert.equal(mine.canEdit, true);
  const returned = await prisma.notification.findFirst({ where: { userId: aId, type: 'assignment.returned' } });
  assert.match(returned.title, /Changes asked for on “Write a report”/);
  assert.equal(returned.link, `/learn/${SLUG}?page=${GRADED}&assignment=1`);
  assert.equal((await call('teacher', 'POST', `/studio/submissions/${ids.subA}/grade`, { score: 90 })).status, 409, 'work sent back is graded once handed in again');

  // Handed in again: waiting for a grade, and the instructor is told.
  const again = await call('a', 'PUT', `${A(GRADED)}/submission`, { text: 'For loops count; while loops repeat until a condition is false.', fileIds: [ids.fileA.id] });
  assert.equal(again.status, 200);
  assert.equal(again.body.mine.status, 'SUBMITTED');
  assert.equal(again.body.mine.files.length, 1, 'the file left out is removed');

  // A grade below the pass mark: graded, not passed, page not complete.
  const low = await call('teacher', 'POST', `/studio/submissions/${ids.subA}/grade`, { score: 50, feedback: 'Close: add an example.' });
  assert.equal(low.status, 201, JSON.stringify(low.body));
  assert.equal(low.body.passed, false);
  mine = (await call('a', 'GET', A(GRADED))).body.mine;
  assert.deepEqual([mine.status, mine.score, mine.passed, mine.gradedBy, mine.canEdit], ['GRADED', 50, false, 'instructor', false]);
  assert.equal(await completed('a', GRADED), false);
  const locked = await call('a', 'PUT', `${A(GRADED)}/submission`, { text: 'Changed after grading' });
  assert.equal(locked.status, 409);
  assert.equal(locked.body.code, 'SUBMISSION_LOCKED');

  // The grade is changed to a pass: the page is completed and the learner told by email and on Qademy.
  for (const bad of [{ score: 101 }, { score: -1 }, { score: 'ten' }, {}]) assert.equal((await call('teacher', 'POST', `/studio/submissions/${ids.subA}/grade`, bad)).status, 400, JSON.stringify(bad));
  const pass = await call('teacher', 'POST', `/studio/submissions/${ids.subA}/grade`, { score: 80, feedback: 'Good: clear examples.' });
  assert.equal(pass.status, 201);
  assert.equal(pass.body.passed, true);
  assert.equal(await completed('a', GRADED), true, 'a pass completes the page');
  const graded = await prisma.notification.findMany({ where: { userId: aId, type: 'assignment.graded' }, orderBy: { createdAt: 'asc' } });
  assert.equal(graded.length, 2);
  assert.match(graded[1].title, /is graded: 80 out of 100/);
  assert.match(graded[1].body, /You passed/);
  const [mail] = await waitForMail(people.a.email, { subject: '80 out of 100' });
  assert.match(mail.text, /You passed/);
  const state = await call('a', 'GET', `/learning/courses/${SLUG}/state`);
  assert.ok(state.body.progressPct > 0);
});

tc('API-ASG-04', async () => {
  // Who may hand in and what.
  assert.equal((await call(null, 'GET', A(GRADED))).status, 401);
  const out = await call('out', 'GET', A(GRADED));
  assert.equal(out.status, 403);
  assert.equal(out.body.code, 'NOT_ENROLLED');
  assert.equal((await call('out', 'PUT', `${A(GRADED)}/submission`, { text: 'x' })).status, 403);
  assert.equal((await call('a', 'GET', A(INTRO))).body.code, 'NOT_AN_ASSIGNMENT');
  assert.equal((await call('a', 'GET', `/learning/courses/tb-asg-nope/assignments/${GRADED}`)).status, 404);
  assert.equal((await call('b', 'PUT', `${A(GRADED)}/submission`, { link: 'https://example.com/x' })).body.message, 'This assignment doesn’t take a link.');
  assert.equal((await call('b', 'PUT', `${A(GRADED)}/submission`, {})).body.message, 'Add your work before handing it in.');
  assert.equal((await call('b', 'PUT', `${A(PEER)}/submission`, { link: 'javascript:alert(1)' })).status, 400);
  // Files: types allowed for downloads only; never someone else's upload.
  const exe = await upload('b', GRADED, 'virus.exe', Buffer.from('MZ'));
  assert.equal(exe.status, 400);
  assert.equal(exe.body.code, 'FILE_TYPE');
  assert.equal((await upload('b', PEER, 'notes.pdf', PDF)).body.code, 'NO_FILES');
  const stolen = await call('b', 'PUT', `${A(GRADED)}/submission`, { text: 'Mine', fileIds: [ids.fileA.id] });
  assert.equal(stolen.status, 400);
  assert.equal(stolen.body.message, 'A file is missing: upload it again.');

  // A handed-in file: its author and the instructor download it; other learners and guests don't.
  const own = await fetchAs('a', ids.fileA.url);
  assert.equal(own.status, 200);
  assert.match(own.headers.get('content-disposition'), /attachment; filename="loops report.pdf"/);
  assert.deepEqual(Buffer.from(await own.arrayBuffer()), PDF);
  assert.equal((await fetchAs('teacher', ids.fileA.url)).status, 200);
  assert.equal((await fetchAs('b', ids.fileA.url)).status, 404);
  assert.equal((await fetchAs(null, ids.fileA.url)).status, 401);
  assert.equal((await fetchAs('a', '/submission-files/..%2F..%2F.env')).status, 404);

  // Grading is for the course's instructor: learners are refused.
  assert.equal((await call('a', 'GET', '/studio/submissions')).status, 403);
  assert.equal((await call('a', 'POST', `/studio/submissions/${ids.subA}/grade`, { score: 100 })).status, 403);
});

tc('API-ASG-05', async () => {
  // Peer grading needs one's own work first.
  const early = await call('c', 'GET', `${A(PEER)}/peer-review`);
  assert.equal(early.status, 403);
  assert.equal(early.body.code, 'SUBMIT_FIRST');
  assert.equal((await call('c', 'GET', A(PEER))).body.peer.canReview, false);
  assert.equal((await call('a', 'GET', `${A(GRADED)}/peer-review`)).body.code, 'NOT_PEER_GRADED');

  const subs = {};
  for (const who of ['a', 'b', 'c']) {
    const put = await call(who, 'PUT', `${A(PEER)}/submission`, { link: `https://example.com/${who}-project` });
    assert.equal(put.status, 200, JSON.stringify(put.body));
    subs[who] = put.body.mine.id;
  }
  const teacherId = (await prisma.user.findUniqueOrThrow({ where: { email: TEST_INSTRUCTOR.email } })).id;
  assert.equal(await prisma.notification.count({ where: { userId: teacherId, type: 'assignment.submitted', link: { in: Object.values(subs).map((id) => `/instructor/submissions/${id}`) } } }), 0, 'peer-graded work doesn’t go to the instructor');
  assert.deepEqual((await call('a', 'GET', A(PEER))).body.peer, { canReview: true, given: 0, waiting: 2 });

  // A gets someone else's work, without a name; grades B's.
  const gradeAs = async (who, target, score, feedback = 'Nice work, clear page.') => call(who, 'POST', `${A(PEER)}/peer-review/${subs[target]}`, { score, feedback });
  const task = await call('a', 'GET', `${A(PEER)}/peer-review`);
  assert.equal(task.status, 200);
  assert.ok([subs.b, subs.c].includes(task.body.task.submissionId));
  assert.equal(JSON.stringify(task.body).includes(people.b.email), false);
  assert.equal((await gradeAs('a', 'a', 10)).body.code, 'OWN_WORK');
  assert.equal((await gradeAs('a', 'b', 11)).status, 400, 'more than the points');
  assert.equal((await call('a', 'POST', `${A(PEER)}/peer-review/${subs.b}`, { score: 8 })).status, 400, 'feedback is needed');
  assert.equal((await gradeAs('a', 'b', 8)).status, 201);
  assert.equal((await gradeAs('a', 'b', 9)).body.code, 'ALREADY_GRADED');

  // Once graded by a peer, B's work can't be changed.
  const lockedB = await call('b', 'PUT', `${A(PEER)}/submission`, { link: 'https://example.com/changed' });
  assert.equal(lockedB.status, 409);

  // C's grade is the second: B's work is graded with the average, (8 + 7) / 2 rounded = 8, and passes.
  assert.equal((await gradeAs('c', 'b', 7)).status, 201);
  const b = (await call('b', 'GET', A(PEER))).body.mine;
  assert.deepEqual([b.status, b.score, b.passed, b.gradedBy, b.peerGrades.length], ['GRADED', 8, true, 'peers', 2]);
  assert.equal(await completed('b', PEER), true);
  assert.equal((await gradeAs('b', 'c', 3)).status, 201);
  assert.deepEqual((await call('b', 'GET', A(PEER))).body.peer, { canReview: true, given: 1, waiting: 1 }, 'B’s own graded work and C’s are not waiting');

  // The instructor sees peer grades and can grade it instead.
  const detail = await call('teacher', 'GET', `/studio/submissions/${subs.c}`);
  assert.equal(detail.body.peerGradesGiven.length, 1);
  const own = await call('teacher', 'POST', `/studio/submissions/${subs.c}/grade`, { score: 6, feedback: 'Graded by the instructor.' });
  assert.equal(own.status, 201);
  assert.equal((await call('c', 'GET', A(PEER))).body.mine.gradedBy, 'instructor');
});

tc('API-ASG-06', async () => {
  // C's work and the grades they gave are in their data download, and go when the account is deleted.
  const up = await upload('c', GRADED, 'c-report.pdf', PDF, 'application/pdf');
  assert.equal((await call('c', 'PUT', `${A(GRADED)}/submission`, { fileIds: [up.body.id] })).status, 200);
  const file = up.body.url.split('/').at(-1);
  assert.ok(existsSync(join(UPLOADS_DIR, 'submissions', file)));
  const data = await call('c', 'GET', '/account/export');
  assert.equal(data.status, 200);
  const handed = data.body.assignments.handedIn;
  assert.equal(handed.length, 2);
  assert.ok(handed.some((h) => h.assignment === 'Write a report' && h.files[0].name === 'c-report.pdf'));
  assert.equal(data.body.assignments.gradesGivenToOthers.length, 1);

  ids.deletedC = await userId('c');
  assert.equal((await call('c', 'POST', '/account/delete', { password: people.c.password })).status, 200);
  assert.equal(await prisma.submission.count({ where: { userId: ids.deletedC } }), 0);
  assert.equal(await prisma.peerGrade.count({ where: { reviewerId: ids.deletedC } }), 0);
  assert.equal(await prisma.submissionFile.count({ where: { userId: ids.deletedC } }), 0);
  assert.equal(existsSync(join(UPLOADS_DIR, 'submissions', file)), false, 'the file is deleted');
});

tc('UI-93', async () => {
  // Learner B hands in a report in the Assignment panel beside the player.
  await prisma.submission.deleteMany({ where: { userId: await userId('b'), assignment: { lecture: { sourceKey: `${SLUG}/${GRADED}` } } } });
  const j = await journey('UI-93', { session: s.b });
  try {
    const { page: p } = j;
    await j.go(`/learn/${SLUG}?page=${INTRO}`);
    await p.getByRole('button', { name: 'Q&A' }).waitFor();
    assert.equal(await p.getByRole('button', { name: 'Assignment' }).count(), 0, 'no Assignment button on a text page');
    await j.go(`/learn/${SLUG}?page=${GRADED}`);
    await p.getByRole('button', { name: 'Assignment' }).click();
    const panel = p.getByRole('complementary', { name: 'Assignment' });
    await panel.getByText('100 points · pass with 60% · graded by the instructor').waitFor();
    await j.step('The assignment page with the Assignment panel open');

    await panel.getByRole('button', { name: 'Hand in', exact: true }).click();
    await panel.getByText('Add your work before handing it in.').waitFor();
    await j.step('Handing in nothing is refused, saying why');

    await panel.getByLabel('Your answer').fill('A for loop runs once for each item; a while loop runs until its condition is false.');
    await panel.locator('input[type=file]').setInputFiles({ name: 'answer.pdf', mimeType: 'application/pdf', buffer: PDF });
    await panel.getByText('answer.pdf').waitFor();
    await panel.getByRole('button', { name: 'Hand in', exact: true }).click();
    await panel.getByText('Waiting for a grade').waitFor();
    await panel.getByRole('link', { name: 'answer.pdf' }).waitFor();
    // Handed in is not complete: the contents list doesn't tick the page until the work passes.
    const frame = await playerFrame(p);
    assert.equal((await frame.locator(`.toc-page[data-id="${GRADED}"] .tick`).textContent()) ?? '', '', 'not ticked before it passes');
    const found = await axeViolations(p);
    assert.equal(found.length, 0, describeViolations(found));
    await j.step('The work is handed in: waiting for a grade, with the file; no accessibility problems');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});

tc('UI-94', async () => {
  // The instructor grades B's report in Instructor › Assignments; B sees the grade in the player.
  const sub = await prisma.submission.findFirstOrThrow({ where: { userId: await userId('b'), assignment: { lecture: { sourceKey: `${SLUG}/${GRADED}` } } }, select: { id: true } });
  const j = await journey('UI-94', { session: s.teacher });
  try {
    const { page: p } = j;
    await j.go('/instructor/submissions');
    await p.getByRole('heading', { name: 'Assignments', level: 1 }).waitFor();
    const row = p.getByRole('row').filter({ hasText: 'Write a report' }).filter({ hasText: 'Waiting for a grade' });
    await row.first().waitFor();
    await j.step('Instructor › Assignments lists the work to grade');
    await p.goto(`${WEB}/instructor/submissions/${sub.id}`);
    await p.getByText('A for loop runs once for each item').waitFor();
    await p.getByRole('heading', { name: 'Grading guide' }).waitFor();
    await p.getByLabel('Points (0 to 100)').fill('85');
    await p.getByText('Passes · The pass mark is 60% (60 points)').waitFor();
    await p.getByLabel('Feedback').fill('Clear and correct. Add a do-while example next time.');
    await j.step('The work with the grading guide; 85 points passes');
    await p.getByRole('button', { name: 'Give this grade' }).click();
    await p.getByText('Graded. The learner has been told.').waitFor();
    const found = await axeViolations(p);
    assert.equal(found.length, 0, describeViolations(found));
    await j.step('Graded; no accessibility problems');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }

  const jb = await journey('UI-94', { session: s.b, joins: j });
  try {
    const { page: p } = jb;
    await jb.go(`/learn/${SLUG}?page=${GRADED}&assignment=1`);
    const panel = p.getByRole('complementary', { name: 'Assignment' });
    await panel.getByText('Passed').waitFor();
    await panel.getByText('Clear and correct. Add a do-while example next time.').waitFor();
    await jb.step('B follows the notification link: passed, 85 out of 100, with the feedback');
  } catch (err) {
    await jb.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await jb.close();
  }
});

tc('UI-95', async () => {
  // The instructor makes a page an assignment and a quiz question true or false in the course builder.
  const draft = await call('teacher', 'POST', '/studio/drafts', { title: 'TB Asg Builder' });
  assert.equal(draft.status, 201, JSON.stringify(draft.body));
  ids.drafts.push(draft.body.id);
  const pages = [
    { id: 'tbasgbpage01', title: 'Build a calculator', kind: 'text', markdown: 'Build a calculator that adds two numbers.' },
    { id: 'tbasgbquiz01', title: 'Quick check', kind: 'quiz', markdown: '', quiz: { kind: 'Quiz', minutes: 0, pass: 50, questions: [{ q: 'Python is compiled to machine code before it runs.', options: ['A', 'B'], answer: [0] }] } },
  ];
  const saved = await call('teacher', 'PUT', `/studio/drafts/${draft.body.id}`, {
    details: { slug: 'tb-asg-builder', title: 'TB Asg Builder', subtitle: '', description: '', level: 'BEGINNER', outcomes: [], requirements: [], priceMinor: 0, codeLanguage: 'PYTHON', previewPages: 0, categoryId: null },
    content: { modules: [{ id: 'tbasgbmod001', title: 'Module 1', lessons: [{ id: 'tbasgblsn001', title: 'Lesson 1', pages }] }] },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));

  const j = await journey('UI-95', { session: s.teacher });
  try {
    const { page: p } = j;
    await j.go(`/instructor/courses/${draft.body.id}`);
    await p.locator('button, a', { hasText: 'Build a calculator' }).first().click();
    await p.getByLabel('Kind of page').selectOption('assignment');
    await p.getByRole('heading', { name: 'Assignment settings' }).waitFor();
    await p.getByText('Brief: what learners should do and hand in').waitFor();
    await j.step('A text page becomes an assignment: its text is the brief, with the assignment settings below');

    await p.getByLabel('Points').fill('20');
    await p.getByLabel('Pass mark (%)').fill('50');
    await p.getByText('10 of 20 points passes and completes the page.').waitFor();
    await p.getByRole('checkbox', { name: /Written answer/ }).uncheck();
    await p.getByRole('checkbox', { name: /^Files/ }).uncheck();
    await p.getByText('Choose at least one.').waitFor();
    await p.getByRole('checkbox', { name: /A link/ }).check();
    await p.getByRole('radio', { name: /Other learners/ }).check();
    await p.getByLabel('Grades for each piece of work').fill('3');
    await j.step('20 points, pass at 50%, a link, graded by 3 other learners');

    await p.locator('button, a', { hasText: 'Quick check' }).first().click();
    await p.getByLabel('Question 1: kind of question').selectOption('true-false');
    await p.getByRole('radio', { name: 'False' }).check();
    await p.getByText('All changes saved').waitFor();
    const found = await axeViolations(p);
    assert.equal(found.length, 0, describeViolations(found));
    await j.step('The quiz question becomes true or false, with False right; saved, no accessibility problems');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }

  const after = (await call('teacher', 'GET', `/studio/drafts/${draft.body.id}`)).body.content.modules[0].lessons[0].pages;
  assert.equal(after[0].kind, 'assignment');
  assert.deepEqual(after[0].assignment, { points: 20, pass: 50, accepts: { text: false, link: true, files: false }, reviewer: 'peers', peerReviews: 3 });
  assert.deepEqual([after[1].quiz.questions[0].type, after[1].quiz.questions[0].options, after[1].quiz.questions[0].answer], ['true-false', ['True', 'False'], [1]]);
});
