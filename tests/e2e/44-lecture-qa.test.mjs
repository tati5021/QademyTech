/**
 * Lecture Q&A (FR-COM-001, suite API-QA): learners enrolled in a course ask questions on its pages, others answer and
 * upvote them, authors change and delete their own posts, and the asker is told of each answer (FR-NOT-007). The
 * instructor (FR-INS-013) accepts an answer, finds the questions waiting for them in Instructor › Q&A, and is told of new
 * questions (API-QA-06 to 08, UI-97).
 *
 * The test instructor publishes a free two-page course (tb-qa-course) that throwaway learners enrol in. Everything is
 * named tb-qa… (drafts, the course, categories, its folder under COURSES_DIR) and is deleted afterwards. UI-92 asks,
 * answers and upvotes in the Q&A panel beside the player in Chrome.
 */
import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence } from './browser.mjs';
import { ALL_OK, api, assertStackUp, cleanUp, createAccount, inbox, login, MAILPIT, prisma, reseed, waitForMail } from './helpers.mjs';

const INBOX = '/studio/questions';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const SLUG = 'tb-qa-course';
const TITLE = 'TB QA Course';
const P1 = 'tbqacoursep1';
const P2 = 'tbqacoursep2';
const BASE = `/learning/courses/${SLUG}`;
const Q = `${BASE}/questions`;

const s = {}; // sessions: teacher, mod, a, b, c (enrolled learners), out (not enrolled)
const people = {};
const ids = { drafts: [] };
const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-qa' } }, select: { id: true } });
  const draftIds = [...new Set([...ids.drafts, ...drafts.map((d) => d.id)])];
  const courseIds = (await prisma.course.findMany({ where: { slug: { startsWith: 'tb-qa' } }, select: { id: true } })).map((c) => c.id);
  // Questions, answers and votes go with the course's pages.
  await prisma.lectureProgress.deleteMany({ where: { lecture: { section: { courseId: { in: courseIds } } } } }).catch(() => undefined);
  await prisma.enrollment.deleteMany({ where: { courseId: { in: courseIds } } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: draftIds } } });
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...draftIds, ...courseIds] } } });
  await prisma.course.deleteMany({ where: { id: { in: courseIds } } });
  await prisma.notification.deleteMany({ where: { OR: [{ title: { contains: TITLE } }, { body: { contains: TITLE } }] } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-qa' }, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-qa' } } });
  await prisma.user.updateMany({ where: { email: { in: [TEST_INSTRUCTOR.email, TEST_MODERATOR.email] } }, data: { notificationPrefs: {} } });
  if (COURSES_DIR) rmSync(join(COURSES_DIR, 'tb-qa-topic'), { recursive: true, force: true });
  if (PREVIEWS_DIR && existsSync(PREVIEWS_DIR)) for (const id of draftIds) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
}

/** The test instructor builds a free two-page course; the moderator publishes it. */
async function publishCourse() {
  const draft = await call('teacher', 'POST', '/studio/drafts', { title: TITLE });
  assert.equal(draft.status, 201, JSON.stringify(draft.body));
  ids.drafts.push(draft.body.id);
  const details = {
    slug: SLUG,
    title: TITLE,
    subtitle: 'A course made by the Q&A tests.',
    description: 'A free course made by the tests, for learners to ask and answer questions on.',
    level: 'BEGINNER',
    outcomes: ['Check lecture Q&A'],
    requirements: [],
    priceMinor: 0,
    codeLanguage: 'PYTHON',
    previewPages: 0,
    categoryId: null,
  };
  const content = {
    modules: [
      {
        id: 'tbqamodule01',
        title: 'Module 1',
        lessons: [
          {
            id: 'tbqalesson01',
            title: 'Lesson 1',
            pages: [
              { id: P1, title: 'Loops', kind: 'text', markdown: 'A loop repeats.' },
              { id: P2, title: 'Functions', kind: 'text', markdown: 'A function is named code.' },
            ],
          },
        ],
      },
    ],
  };
  assert.equal((await call('teacher', 'PUT', `/studio/drafts/${draft.body.id}`, { details, content })).status, 200);
  assert.equal((await call('teacher', 'POST', `/studio/drafts/${draft.body.id}/submit`)).status, 200);
  const approved = await call('mod', 'POST', `/admin/review/drafts/${draft.body.id}/approve`, { checklist: ALL_OK, categoryId: ids.sub });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
}

const ask = (who, pageId, title, body) => call(who, 'POST', Q, { pageId, title, body });
const answerNotes = (userId) => prisma.notification.findMany({ where: { userId, type: 'qa.answer' }, orderBy: { createdAt: 'asc' } });
const userId = async (who) => (await prisma.user.findUniqueOrThrow({ where: { email: people[who].email }, select: { id: true } })).id;
const clearQa = () => prisma.question.deleteMany({ where: { lecture: { section: { course: { slug: SLUG } } } } });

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
  const top = await prisma.category.create({ data: { name: 'Tb Qa Topic', slug: 'tb-qa-topic' } });
  ids.sub = (await prisma.category.create({ data: { name: 'Tb Qa Courses', slug: 'tb-qa-courses', parentId: top.id } })).id;
  await publishCourse();
  for (const who of ['a', 'b', 'c', 'out']) {
    const acct = await createAccount(`qa-${who}`);
    s[who] = acct.session;
    people[who] = acct;
    if (who !== 'out') assert.equal((await call(who, 'POST', '/learning/enrollments', { slug: SLUG })).status, 200, `enrol ${who}`);
  }
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await cleanUp(); // the tb- learners, with their questions, answers and votes
  await removeTestData();
  // The learner whose account API-QA-05 deleted is kept as "Deleted user", no longer named tb-.
  if (ids.deletedC) {
    await prisma.question.deleteMany({ where: { userId: ids.deletedC } });
    await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: ids.deletedC }, { targetId: ids.deletedC }] } });
    await prisma.user.deleteMany({ where: { id: ids.deletedC } });
  }
  await prisma.$disconnect();
});

// ------------------------------------------------------------------------------------------------ API

tc('API-QA-01', async () => {
  await clearQa();
  // Nothing asked yet; the learner may ask, the instructor may not.
  const empty = await call('a', 'GET', `${Q}?page=${P1}`);
  assert.equal(empty.status, 200, JSON.stringify(empty.body));
  assert.deepEqual(
    [empty.body.questions, empty.body.total, empty.body.page, empty.body.canAsk, empty.body.askBlocker],
    [[], 0, { pageId: P1, title: 'Loops' }, true, null],
  );
  const teacherView = await call('teacher', 'GET', Q);
  assert.deepEqual([teacherView.body.canAsk, teacherView.body.askBlocker], [false, 'own-course']);
  const own = await ask('teacher', P1, 'Can the instructor ask?');
  assert.deepEqual([own.status, own.body.code], [403, 'OWN_COURSE']);

  // A asks on each page; the text is cleaned.
  const q1 = await ask('a', P1, '  Why does the loop\r\nstop early?  ', '  I wrote:\r\n\r\n\r\n\r\nfor i in range(3):\n    print(i)  ');
  assert.equal(q1.status, 201, JSON.stringify(q1.body));
  assert.deepEqual(
    [q1.body.title, q1.body.body, q1.body.page, q1.body.author, q1.body.own, q1.body.upvotes, q1.body.answers, q1.body.canDelete],
    [
      'Why does the loop stop early?',
      'I wrote:\n\nfor i in range(3):\n    print(i)',
      { pageId: P1, title: 'Loops' },
      { name: 'Testbed L.', avatarUrl: null, instructor: false },
      true,
      0,
      [],
      true,
    ],
  );
  const q2 = await ask('a', P2, 'What does return give back?');
  assert.equal(q2.status, 201);
  ids.q1 = q1.body.id;
  ids.q2 = q2.body.id;

  // The list: per page, for the course, newest first, searched.
  const page1 = await call('b', 'GET', `${Q}?page=${P1}`);
  assert.deepEqual(
    page1.body.questions.map((q) => [q.title, q.page.title, q.own, q.answerCount]),
    [['Why does the loop stop early?', 'Loops', false, 0]],
  );
  const course = await call('b', 'GET', `${Q}?sort=new`);
  assert.deepEqual([course.body.total, course.body.page, course.body.questions.map((q) => q.page.pageId)], [2, null, [P2, P1]]);
  const searched = await call('b', 'GET', `${Q}?q=${encodeURIComponent('RANGE(3)')}`);
  assert.deepEqual(searched.body.questions.map((q) => q.id), [ids.q1], 'search reads the details too, in any case');

  // B and the instructor answer; A answers their own question too.
  const b1 = await call('b', 'POST', `${Q}/${ids.q1}/answers`, { body: 'range(3) stops before 3.' });
  assert.equal(b1.status, 201, JSON.stringify(b1.body));
  const t1 = await call('teacher', 'POST', `${Q}/${ids.q1}/answers`, { body: 'Use range(4) to include 3.' });
  assert.equal(t1.status, 201);
  const a1 = await call('a', 'POST', `${Q}/${ids.q1}/answers`, { body: 'Thanks, that fixed it.' });
  assert.deepEqual(
    a1.body.answers.map((x) => [x.body, x.author.instructor, x.own]),
    [
      ['range(3) stops before 3.', false, false],
      ['Use range(4) to include 3.', true, false],
      ['Thanks, that fixed it.', false, true],
    ],
    'answers in order, the instructor marked',
  );
  const listed = (await call('c', 'GET', `${Q}?page=${P1}`)).body.questions[0];
  assert.deepEqual([listed.answerCount, listed.instructorAnswered], [3, true]);

  // A reviewer reads, but takes no part.
  const mod = await call('mod', 'GET', `${Q}/${ids.q1}`);
  assert.deepEqual([mod.status, mod.body.answers.length], [200, 3]);
  for (const [method, path, body] of [
    ['POST', Q, { pageId: P1, title: 'A moderator asks' }],
    ['POST', `${Q}/${ids.q1}/answers`, { body: 'A moderator answers' }],
    ['PUT', `${Q}/${ids.q1}/vote`],
  ]) {
    const r = await call('mod', method, path, body);
    assert.deepEqual([r.status, r.body.code], [403, 'NOT_ENROLLED'], `${method} ${path}`);
  }
});

tc('API-QA-02', async () => {
  // Votes on A's question: B and C count, B again doesn't, A can't.
  assert.deepEqual((await call('b', 'PUT', `${Q}/${ids.q1}/vote`)).body, { upvotes: 1, voted: true });
  assert.deepEqual((await call('c', 'PUT', `${Q}/${ids.q1}/vote`)).body, { upvotes: 2, voted: true });
  assert.deepEqual((await call('b', 'PUT', `${Q}/${ids.q1}/vote`)).body, { upvotes: 2, voted: true }, 'once per person');
  const self = await call('a', 'PUT', `${Q}/${ids.q1}/vote`);
  assert.deepEqual([self.status, self.body.code], [403, 'OWN_POST']);
  assert.deepEqual(
    [(await call('b', 'GET', `${Q}/${ids.q1}`)).body.voted, (await call('a', 'GET', `${Q}/${ids.q1}`)).body.voted],
    [true, false],
  );

  // Votes on answers: C upvotes the instructor's; B can't upvote their own.
  const q = (await call('c', 'GET', `${Q}/${ids.q1}`)).body;
  const [bAnswer, tAnswer] = q.answers;
  assert.deepEqual((await call('c', 'PUT', `${BASE}/answers/${tAnswer.id}/vote`)).body, { upvotes: 1, voted: true });
  assert.equal((await call('b', 'PUT', `${BASE}/answers/${bAnswer.id}/vote`)).body.code, 'OWN_POST');
  const reordered = (await call('c', 'GET', `${Q}/${ids.q1}`)).body.answers;
  assert.deepEqual(
    reordered.map((x) => [x.id, x.upvotes, x.voted]),
    [
      [tAnswer.id, 1, true],
      [bAnswer.id, 0, false],
      [q.answers[2].id, 0, false],
    ],
    'the upvoted answer comes first',
  );

  // B takes the vote back, twice.
  assert.deepEqual((await call('b', 'DELETE', `${Q}/${ids.q1}/vote`)).body, { upvotes: 1, voted: false });
  assert.deepEqual((await call('b', 'DELETE', `${Q}/${ids.q1}/vote`)).body, { upvotes: 1, voted: false });
  assert.equal(await prisma.qaVote.count({ where: { questionId: ids.q1 } }), 1, 'the count is the votes');

  // The most upvoted question comes first.
  assert.deepEqual((await call('b', 'GET', Q)).body.questions.map((x) => x.id), [ids.q1, ids.q2]);
  await call('b', 'PUT', `${Q}/${ids.q2}/vote`);
  await call('c', 'PUT', `${Q}/${ids.q2}/vote`);
  assert.deepEqual((await call('b', 'GET', Q)).body.questions.map((x) => [x.id, x.upvotes]), [
    [ids.q2, 2],
    [ids.q1, 1],
  ]);
});

tc('API-QA-03', async () => {
  // A changes their question; B may not touch it.
  const edited = await call('a', 'PATCH', `${Q}/${ids.q1}`, { title: 'Why does range(3) stop at 2?', body: '' });
  assert.equal(edited.status, 200, JSON.stringify(edited.body));
  assert.deepEqual([edited.body.title, edited.body.body, !!edited.body.editedAt], ['Why does range(3) stop at 2?', '', true]);
  for (const [method, body] of [['PATCH', { title: 'Taken over by B' }], ['DELETE']]) {
    const r = await call('b', method, `${Q}/${ids.q1}`, body);
    assert.deepEqual([r.status, r.body.code], [403, 'NOT_YOURS'], method);
  }

  // B changes their answer, then deletes it.
  const bAnswer = (await call('b', 'GET', `${Q}/${ids.q1}`)).body.answers.find((x) => x.own);
  const changed = await call('b', 'PATCH', `${BASE}/answers/${bAnswer.id}`, { body: 'range(n) counts 0 to n - 1.' });
  const mine = changed.body.answers.find((x) => x.id === bAnswer.id);
  assert.deepEqual([mine.body, !!mine.editedAt], ['range(n) counts 0 to n - 1.', true]);
  assert.equal((await call('a', 'PATCH', `${BASE}/answers/${bAnswer.id}`, { body: 'A rewrites B' })).body.code, 'NOT_YOURS');
  const gone = await call('b', 'DELETE', `${BASE}/answers/${bAnswer.id}`);
  assert.deepEqual([gone.status, gone.body.answers.some((x) => x.id === bAnswer.id)], [200, false]);

  // Others answered A's question, so it stays; one answered only by A goes, with the answer.
  const kept = await call('a', 'DELETE', `${Q}/${ids.q1}`);
  assert.deepEqual([kept.status, kept.body.code], [409, 'QUESTION_HAS_ANSWERS']);
  assert.equal((await call('a', 'GET', `${Q}/${ids.q1}`)).body.canDelete, false);
  const q3 = (await ask('a', P2, 'Do functions need a return?')).body;
  assert.equal(q3.canDelete, true);
  await call('a', 'POST', `${Q}/${q3.id}/answers`, { body: 'No: they give back None.' });
  assert.deepEqual((await call('a', 'DELETE', `${Q}/${q3.id}`)).body, { deleted: true });
  const again = await call('a', 'GET', `${Q}/${q3.id}`);
  assert.deepEqual([again.status, again.body.code], [404, 'QUESTION_NOT_FOUND']);
  assert.equal(await prisma.answer.count({ where: { questionId: q3.id } }), 0);
});

tc('API-QA-04', async () => {
  // Who sees it.
  const guest = await call(null, 'GET', Q);
  assert.deepEqual([guest.status, guest.body.code], [401, 'NOT_SIGNED_IN']);
  assert.equal((await call(null, 'POST', Q, { pageId: P1, title: 'A guest asks' })).status, 401);
  for (const [method, path, body] of [
    ['GET', Q],
    ['GET', `${Q}/${ids.q1}`],
    ['POST', Q, { pageId: P1, title: 'Not enrolled asks' }],
    ['POST', `${Q}/${ids.q1}/answers`, { body: 'Not enrolled answers' }],
    ['PUT', `${Q}/${ids.q1}/vote`],
  ]) {
    const r = await call('out', method, path, body);
    assert.deepEqual([r.status, r.body.code], [403, 'NOT_ENROLLED'], `${method} ${path}`);
  }
  assert.equal((await call('a', 'GET', '/learning/courses/tb-qa-nowhere/questions')).body.code, 'COURSE_NOT_FOUND');

  // A question needs a page of this course and valid text.
  const other = await prisma.lecture.findFirstOrThrow({ where: { section: { course: { slug: { not: SLUG } } } }, select: { id: true } });
  for (const [body, status, code] of [
    [{ title: 'Which page is this on?' }, 400, 'BAD_PAGE'],
    [{ pageId: '../../etc', title: 'Which page is this on?' }, 400, 'BAD_PAGE'],
    [{ pageId: 'tbqanowhere1', title: 'Which page is this on?' }, 404, 'PAGE_NOT_FOUND'],
    [{ pageId: other.id, title: 'A page of another course?' }, 404, 'PAGE_NOT_FOUND'],
    [{ pageId: P1, title: 'Why' }, 400, 'BAD_QUESTION'],
    [{ pageId: P1, title: 'x'.repeat(151) }, 400, 'BAD_QUESTION'],
    [{ pageId: P1, title: 'Long details', body: 'x'.repeat(5001) }, 400, 'BAD_QUESTION'],
    [{ pageId: P1, title: 42 }, 400, 'BAD_QUESTION'],
  ]) {
    const r = await call('a', 'POST', Q, body);
    assert.deepEqual([r.status, r.body.code], [status, code], JSON.stringify(body).slice(0, 60));
  }
  for (const body of [{}, { body: '   ' }, { body: 'x'.repeat(5001) }]) {
    const r = await call('b', 'POST', `${Q}/${ids.q1}/answers`, body);
    assert.deepEqual([r.status, r.body.code], [400, 'BAD_ANSWER'], JSON.stringify(body).slice(0, 40));
  }
  assert.equal((await call('b', 'POST', `${Q}/${ids.q1}/answers`, { body: 'x'.repeat(5000) })).status, 201, '5,000 is fine');

  // Hidden posts (by a moderator, FR-ADM-005) are left out.
  const before = (await call('b', 'GET', Q)).body.total;
  await prisma.question.update({ where: { id: ids.q2 }, data: { hiddenAt: new Date() } });
  const hiddenList = (await call('b', 'GET', Q)).body;
  assert.deepEqual([hiddenList.total, hiddenList.questions.some((x) => x.id === ids.q2)], [before - 1, false]);
  for (const [method, path] of [['GET', `${Q}/${ids.q2}`], ['PUT', `${Q}/${ids.q2}/vote`], ['POST', `${Q}/${ids.q2}/answers`]]) {
    const r = await call('b', method, path, method === 'POST' ? { body: 'An answer' } : undefined);
    assert.deepEqual([r.status, r.body.code], [404, 'QUESTION_NOT_FOUND'], `${method} ${path}`);
  }
  await prisma.question.update({ where: { id: ids.q2 }, data: { hiddenAt: null } });
  const long = (await call('b', 'GET', `${Q}/${ids.q1}`)).body.answers.find((x) => x.own);
  await prisma.answer.update({ where: { id: long.id }, data: { hiddenAt: new Date() } });
  const shown = (await call('c', 'GET', `${Q}/${ids.q1}`)).body;
  assert.equal(shown.answers.some((x) => x.id === long.id), false);
  assert.equal((await call('c', 'GET', `${Q}?page=${P1}`)).body.questions[0].answerCount, shown.answers.length);
  assert.equal((await call('c', 'PUT', `${BASE}/answers/${long.id}/vote`)).body.code, 'ANSWER_NOT_FOUND');
  await prisma.answer.delete({ where: { id: long.id } });

  // Pages of 20.
  const lecture = await prisma.lecture.findUniqueOrThrow({ where: { sourceKey: `${SLUG}/${P2}` }, select: { id: true } });
  const cId = await userId('c');
  const t0 = Date.now() - 60 * 60_000;
  await prisma.question.createMany({
    data: Array.from({ length: 21 }, (_, i) => ({ lectureId: lecture.id, userId: cId, title: `Paged question ${i + 1}`, body: '', createdAt: new Date(t0 + i * 1000) })),
  });
  const first = (await call('b', 'GET', `${Q}?page=${P2}&sort=new`)).body;
  assert.deepEqual([first.questions.length, first.total, !!first.nextCursor], [20, 22, true]);
  const second = (await call('b', 'GET', `${Q}?page=${P2}&sort=new&cursor=${first.nextCursor}`)).body;
  assert.deepEqual([second.questions.length, second.nextCursor], [2, null]);
  const seen = [...first.questions, ...second.questions].map((x) => x.id);
  assert.equal(new Set(seen).size, 22, 'none twice');
  await prisma.question.deleteMany({ where: { title: { startsWith: 'Paged question' }, lectureId: lecture.id } });
});

tc('API-QA-05', async () => {
  const aId = await userId('a');
  await prisma.notification.deleteMany({ where: { userId: aId } });
  // Answers in the cases before emailed A too.
  await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${people.a.email}"`)}`, { method: 'DELETE' });
  const markup = '<script>alert(1)</script> **bold**';
  assert.equal((await call('b', 'POST', `${Q}/${ids.q1}/answers`, { body: markup })).status, 201);

  // A is told, on Qademy and by email, with the answer as written.
  const [note] = await answerNotes(aId);
  assert.ok(note, 'a notification');
  assert.equal(note.title, 'New answer to your question “Why does range(3) stop at 2?”');
  assert.equal(note.body, `Testbed L. answered your question in “${TITLE}”:\n\n${markup}`);
  assert.equal(note.link, `/learn/${SLUG}?page=${P1}&question=${ids.q1}`);
  const [mail] = await waitForMail(people.a.email, { subject: 'New answer to your question' });
  assert.ok(mail.text.includes(markup), `the text email has it as written:\n${mail.text}`);
  assert.ok(!mail.html.includes('<script>alert(1)</script>') && mail.html.includes('&lt;script&gt;'), 'the HTML email escapes it');
  assert.ok(mail.text.includes(`/learn/${SLUG}?page=${P1}&question=${ids.q1}`));
  assert.match(mail.text, /asked a question in a course/, 'why it was sent');

  // Their own answer tells nobody; with emails off, the instructor's answer is only on Qademy.
  await call('a', 'POST', `${Q}/${ids.q1}/answers`, { body: 'My own follow-up.' });
  assert.equal((await answerNotes(aId)).length, 1);
  assert.equal((await call('a', 'PATCH', '/account/notifications', { topics: { 'qa-replies': { email: false } } })).status, 200);
  await call('teacher', 'POST', `${Q}/${ids.q1}/answers`, { body: 'One more tip from the instructor.' });
  const notes = await answerNotes(aId);
  assert.equal(notes.length, 2);
  assert.match(notes[1].body, /, the instructor, answered/);
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal((await inbox(people.a.email, 'New answer to your question')).length, 1, 'no second email');

  // Deleting an account takes its upvotes away.
  const q = (await call('a', 'GET', `${Q}/${ids.q1}`)).body.upvotes;
  ids.deletedC = await userId('c');
  assert.equal((await call('c', 'POST', '/account/delete', { password: people.c.password })).status, 200);
  assert.equal((await prisma.question.findUniqueOrThrow({ where: { id: ids.q1 } })).upvotes, q - 1);
  assert.equal(await prisma.qaVote.count({ where: { userId: ids.deletedC } }), 0);
});

tc('API-QA-06', async () => {
  // A question with answers from B and the instructor (C's account was deleted in API-QA-05).
  const q = (await ask('a', P1, 'Which loop should I use to read a file?')).body;
  const bAnswer = (await call('b', 'POST', `${Q}/${q.id}/answers`, { body: 'A for loop over the file.' })).body.answers[0];
  const tAnswer = (await call('teacher', 'POST', `${Q}/${q.id}/answers`, { body: 'for line in open(name):' })).body.answers.find((x) => x.author.instructor);
  await call('b', 'PUT', `${BASE}/answers/${tAnswer.id}/vote`);
  assert.equal((await call('a', 'GET', `${Q}/${q.id}`)).body.canAccept, false, 'learners don’t accept');
  assert.equal((await call('teacher', 'GET', `${Q}/${q.id}`)).body.canAccept, true, 'the instructor does');

  // Only the course's instructor accepts.
  for (const [who, status, code] of [
    ['a', 403, 'NOT_INSTRUCTOR'],
    ['b', 403, 'NOT_INSTRUCTOR'],
    ['mod', 403, 'NOT_INSTRUCTOR'],
    ['out', 403, 'NOT_ENROLLED'],
    [null, 401, 'NOT_SIGNED_IN'],
  ]) {
    const r = await call(who, 'PUT', `${BASE}/answers/${bAnswer.id}/accept`);
    assert.deepEqual([r.status, r.body.code], [status, code], String(who));
  }

  // The instructor accepts B's answer: it comes first, though the instructor's has more upvotes.
  const accepted = await call('teacher', 'PUT', `${BASE}/answers/${bAnswer.id}/accept`);
  assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
  assert.deepEqual(accepted.body.answers.map((x) => [x.id, x.accepted, x.upvotes]), [
    [bAnswer.id, true, 0],
    [tAnswer.id, false, 1],
  ]);
  const listed = (await call('a', 'GET', `${Q}?page=${P1}`)).body.questions.find((x) => x.id === q.id);
  assert.deepEqual([listed.hasAccepted, listed.instructorAnswered], [true, true]);
  const again = await call('teacher', 'PUT', `${BASE}/answers/${bAnswer.id}/accept`);
  assert.equal(again.status, 200, 'accepting again changes nothing');

  // Accepting another answer takes the mark from the first: one accepted answer to a question.
  const moved = (await call('teacher', 'PUT', `${BASE}/answers/${tAnswer.id}/accept`)).body;
  assert.deepEqual(moved.answers.map((x) => [x.id, x.accepted]), [
    [tAnswer.id, true],
    [bAnswer.id, false],
  ]);
  assert.equal(await prisma.answer.count({ where: { questionId: q.id, isAccepted: true } }), 1);

  // Taking the mark back.
  const none = (await call('teacher', 'DELETE', `${BASE}/answers/${tAnswer.id}/accept`)).body;
  assert.equal(none.answers.some((x) => x.accepted), false);
  assert.equal((await call('a', 'GET', `${Q}?page=${P1}`)).body.questions.find((x) => x.id === q.id).hasAccepted, false);

  // No such answer, or a hidden one; an accepted answer its author deletes takes the mark with it.
  assert.equal((await call('teacher', 'PUT', `${BASE}/answers/no-such-answer/accept`)).body.code, 'ANSWER_NOT_FOUND');
  await prisma.answer.update({ where: { id: bAnswer.id }, data: { hiddenAt: new Date() } });
  assert.equal((await call('teacher', 'PUT', `${BASE}/answers/${bAnswer.id}/accept`)).status, 404);
  await prisma.answer.update({ where: { id: bAnswer.id }, data: { hiddenAt: null } });
  await call('teacher', 'PUT', `${BASE}/answers/${bAnswer.id}/accept`);
  const left = (await call('b', 'DELETE', `${BASE}/answers/${bAnswer.id}`)).body;
  assert.deepEqual([left.answers.length, left.answers.some((x) => x.accepted)], [1, false]);

  // B's data download says which of their answers were accepted.
  const kept = (await call('b', 'POST', `${Q}/${q.id}/answers`, { body: 'Or a while loop with readline().' })).body.answers.find((x) => x.own);
  await call('teacher', 'PUT', `${BASE}/answers/${kept.id}/accept`);
  const data = await call('b', 'GET', '/account/export');
  assert.ok(data.body.community.answers.some((x) => x.answer === 'Or a while loop with readline().' && x.accepted === true), JSON.stringify(data.body.community?.answers));
});

tc('API-QA-07', async () => {
  await clearQa();
  const aId = await userId('a');
  const lecture = async (pageId) => (await prisma.lecture.findUniqueOrThrow({ where: { sourceKey: `${SLUG}/${pageId}` }, select: { id: true } })).id;
  const t0 = Date.now() - 60 * 60_000;
  const make = async (title, pageId, minutes) =>
    (await prisma.question.create({ data: { lectureId: await lecture(pageId), userId: aId, title, body: 'Details', createdAt: new Date(t0 + minutes * 60_000) } })).id;
  // Waiting: no answer from the instructor and none accepted. Answered: the instructor answered, or accepted one.
  const waiting1 = await make('Waiting question one', P1, 1);
  const waiting2 = await make('Waiting question two', P2, 2);
  const taught = await make('Answered by the instructor', P1, 3);
  const settled = await make('Answered by a learner, accepted', P2, 4);
  await call('b', 'POST', `${Q}/${waiting1}/answers`, { body: 'A learner’s answer leaves it waiting.' });
  await call('teacher', 'POST', `${Q}/${taught}/answers`, { body: 'The instructor answers.' });
  const learnerAnswer = (await call('b', 'POST', `${Q}/${settled}/answers`, { body: 'Accepted learner answer.' })).body.answers[0];
  await call('teacher', 'PUT', `${BASE}/answers/${learnerAnswer.id}/accept`);

  const get = (who, query) => call(who, 'GET', `${INBOX}?course=${SLUG}${query ? `&${query}` : ''}`);
  const open = await get('teacher');
  assert.equal(open.status, 200, JSON.stringify(open.body));
  assert.deepEqual(open.body.questions.map((x) => x.id), [waiting1, waiting2], 'waiting for the instructor, oldest first');
  assert.deepEqual(open.body.counts, { open: 2, answered: 2, all: 4 });
  assert.ok(open.body.courses.some((c) => c.slug === SLUG && c.title === TITLE), 'the course is offered in the filter');
  const [first] = open.body.questions;
  assert.deepEqual(
    [first.title, first.course, first.page, first.author.name, first.answerCount, first.instructorAnswered, first.hasAccepted],
    ['Waiting question one', { slug: SLUG, title: TITLE }, { pageId: P1, title: 'Loops' }, 'Testbed L.', 1, false, false],
  );
  const answered = (await get('teacher', 'filter=answered')).body.questions;
  assert.deepEqual(answered.map((x) => [x.id, x.instructorAnswered, x.hasAccepted]), [
    [settled, false, true],
    [taught, true, false],
  ], 'answered, newest first');
  assert.deepEqual((await get('teacher', 'filter=all')).body.questions.map((x) => x.id), [settled, taught, waiting2, waiting1]);
  assert.deepEqual((await get('teacher', 'filter=nonsense')).body.questions.map((x) => x.id), [waiting1, waiting2], 'an unknown filter shows those waiting');

  // Answering takes a question out of the queue; hidden questions are left out.
  await call('teacher', 'POST', `${Q}/${waiting1}/answers`, { body: 'Now the instructor answers too.' });
  await prisma.question.update({ where: { id: waiting2 }, data: { hiddenAt: new Date() } });
  const after = (await get('teacher')).body;
  assert.deepEqual([after.questions.length, after.counts], [0, { open: 0, answered: 3, all: 3 }]);
  await prisma.question.update({ where: { id: waiting2 }, data: { hiddenAt: null } });

  // One question, with its course, for the instructor.
  const one = await call('teacher', 'GET', `${INBOX}/${waiting2}`);
  assert.equal(one.status, 200, JSON.stringify(one.body));
  assert.deepEqual([one.body.course, one.body.question.title, one.body.question.canAccept], [{ slug: SLUG, title: TITLE }, 'Waiting question two', true]);

  // Only instructors, and only their own courses' questions.
  assert.deepEqual([(await call(null, 'GET', INBOX)).status, (await call('a', 'GET', INBOX)).body.code], [401, 'NOT_INSTRUCTOR']);
  assert.equal((await call('a', 'GET', `${INBOX}/${waiting2}`)).body.code, 'NOT_INSTRUCTOR');
  const elsewhere = await prisma.lecture.findFirstOrThrow({ where: { section: { course: { slug: 'c-essentials-1' } } }, select: { id: true } });
  const foreign = await prisma.question.create({ data: { lectureId: elsewhere.id, userId: aId, title: 'On someone else’s course', body: '' } });
  try {
    const r = await call('teacher', 'GET', `${INBOX}/${foreign.id}`);
    assert.deepEqual([r.status, r.body.code], [404, 'QUESTION_NOT_FOUND']);
    assert.equal((await call('teacher', 'GET', `${INBOX}?filter=all`)).body.questions.some((x) => x.id === foreign.id), false);
  } finally {
    await prisma.question.delete({ where: { id: foreign.id } });
  }
});

tc('API-QA-08', async () => {
  const teacherId = (await prisma.user.findUniqueOrThrow({ where: { email: TEST_INSTRUCTOR.email }, select: { id: true } })).id;
  const bId = await userId('b');
  await prisma.notification.deleteMany({ where: { userId: { in: [teacherId, bId] }, type: { in: ['qa.question', 'qa.accepted'] } } });
  for (const to of [TEST_INSTRUCTOR.email, people.b.email]) await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`, { method: 'DELETE' });

  // A new question tells the instructor, on Qademy and by email, with a link to answer it.
  const q = (await ask('a', P2, 'Can a function return two values?', 'I tried return a, b.')).body;
  const [note] = await prisma.notification.findMany({ where: { userId: teacherId, type: 'qa.question' } });
  assert.ok(note, 'the instructor is told');
  assert.equal(note.title, `New question in “${TITLE}”`);
  assert.equal(note.body, 'Testbed L. asked on “Functions”:\n\nCan a function return two values?\n\nI tried return a, b.');
  assert.equal(note.link, `/instructor/questions/${q.id}`);
  const [mail] = await waitForMail(TEST_INSTRUCTOR.email, { subject: `New question in “${TITLE}”` });
  assert.ok(mail.text.includes(`/instructor/questions/${q.id}`), mail.text);
  assert.match(mail.text, /learners ask questions in your courses/, 'why it was sent');

  // Accepting B's answer tells B; accepting it again, or the instructor's own answer, tells nobody.
  const bAnswer = (await call('b', 'POST', `${Q}/${q.id}/answers`, { body: 'Yes: it returns a tuple.' })).body.answers[0];
  await call('teacher', 'PUT', `${BASE}/answers/${bAnswer.id}/accept`);
  await call('teacher', 'PUT', `${BASE}/answers/${bAnswer.id}/accept`);
  const told = await prisma.notification.findMany({ where: { userId: bId, type: 'qa.accepted' } });
  assert.equal(told.length, 1, 'told once');
  assert.equal(told[0].title, 'The instructor accepted your answer');
  assert.match(told[0].body, /marked your answer to “Can a function return two values\?” as the accepted answer/);
  assert.equal(told[0].link, `/learn/${SLUG}?page=${P2}&question=${q.id}`);
  await waitForMail(people.b.email, { subject: 'The instructor accepted your answer' });
  const own = (await call('teacher', 'POST', `${Q}/${q.id}/answers`, { body: 'Both work.' })).body.answers.find((x) => x.author.instructor);
  await call('teacher', 'PUT', `${BASE}/answers/${own.id}/accept`);
  assert.equal(await prisma.notification.count({ where: { type: 'qa.accepted', link: { contains: q.id } } }), 1);

  // With the email off, a new question is only on Qademy.
  assert.equal((await call('teacher', 'PATCH', '/account/notifications', { topics: { 'qa-questions': { email: false } } })).status, 200);
  await ask('a', P1, 'Is while faster than for?');
  assert.equal(await prisma.notification.count({ where: { userId: teacherId, type: 'qa.question' } }), 2);
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal((await inbox(TEST_INSTRUCTOR.email, 'New question in')).length, 1, 'no second email');
  await call('teacher', 'PATCH', '/account/notifications', { topics: { 'qa-questions': { email: true } } });
});

// ------------------------------------------------------------------------------------------------ Browser

tc('UI-92', async () => {
  await clearQa();
  const ja = await journey('UI-92', { session: s.a });
  let questionId;
  try {
    const { page: p } = ja;
    await ja.go(`/learn/${SLUG}?page=${P1}`);
    await p.getByRole('button', { name: 'Q&A' }).click();
    const panel = p.getByRole('complementary', { name: 'Q&A' });
    await panel.getByText('No questions on “Loops” yet. Be the first to ask.').waitFor();
    await ja.step('The player with Q&A open: no questions on this page yet');

    await panel.getByRole('button', { name: 'Ask a question about this page' }).click();
    await panel.getByLabel('Your question').fill('Why?');
    await panel.getByRole('button', { name: 'Post question' }).click();
    await panel.getByText('Write your question in at least 5 characters.').waitFor();
    await ja.step('Too short a question is refused, saying why');

    await panel.getByLabel('Your question').fill('Why does range(3) stop at 2?');
    await panel.getByLabel('Details (optional)').fill('for i in range(3):\n    print(i)');
    await panel.getByRole('button', { name: 'Post question' }).click();
    await panel.getByRole('heading', { name: 'Why does range(3) stop at 2?' }).waitFor();
    questionId = (await prisma.question.findFirstOrThrow({ where: { title: 'Why does range(3) stop at 2?' }, select: { id: true } })).id;
    const found = await axeViolations(p);
    assert.equal(found.length, 0, describeViolations(found));
    await ja.step('The question is posted and shown, with no accessibility problems');
  } catch (err) {
    await ja.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await ja.close();
  }

  const jb = await journey('UI-92', { session: s.b, joins: ja });
  try {
    const { page: p } = jb;
    await jb.go(`/learn/${SLUG}?page=${P1}&question=${questionId}`);
    const panel = p.getByRole('complementary', { name: 'Q&A' });
    await panel.getByRole('heading', { name: 'Why does range(3) stop at 2?' }).waitFor();
    await jb.step('Learner B follows the link: the question opens in the Q&A panel');

    const vote = panel.getByRole('button', { name: 'Upvote this question' });
    await vote.click();
    await panel.locator('button[aria-pressed="true"]', { hasText: '1' }).waitFor();
    await panel.getByLabel('Your answer').fill('range(3) stops before 3: it counts 0, 1 and 2.');
    await panel.getByRole('button', { name: 'Post answer' }).click();
    await panel.getByRole('list', { name: 'Answers' }).getByText('range(3) stops before 3: it counts 0, 1 and 2.').waitFor();
    await jb.step('B upvotes it (1, pressed) and posts an answer, shown under it');
  } catch (err) {
    await jb.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await jb.close();
  }

  const jc = await journey('UI-92', { session: s.a, joins: ja });
  try {
    const { page: p } = jc;
    await jc.go(`/learn/${SLUG}?page=${P2}`);
    await p.getByRole('button', { name: 'Q&A' }).click();
    const panel = p.getByRole('complementary', { name: 'Q&A' });
    await panel.getByRole('button', { name: 'All pages' }).click();
    const row = panel.getByRole('list', { name: 'Questions' }).getByRole('button').filter({ hasText: 'Why does range(3) stop at 2?' });
    await row.getByLabel('1 upvote').waitFor();
    await row.getByText('1 answer', { exact: true }).waitFor();
    await row.getByText('On “Loops”').waitFor();
    await jc.step('A, on another page, lists all pages: the question has 1 upvote and 1 answer');
    await row.click();
    await panel.getByText('range(3) stops before 3: it counts 0, 1 and 2.').waitFor();
    await jc.step('A opens the question and reads the answer');
  } catch (err) {
    await jc.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await jc.close();
  }
});

tc('UI-97', async () => {
  // The question A asked in UI-92, with B's answer, waits for the instructor.
  const question = await prisma.question.findFirstOrThrow({ where: { title: 'Why does range(3) stop at 2?', lecture: { section: { course: { slug: SLUG } } } }, select: { id: true } });
  const j = await journey('UI-97', { session: s.teacher });
  try {
    const { page: p } = j;
    await j.go('/instructor');
    await p.getByRole('link', { name: 'Questions to answer' }).click();
    await p.waitForURL((u) => u.pathname === '/instructor/questions');
    await p.getByRole('heading', { name: 'Q&A', level: 1 }).waitFor();
    const row = p.getByRole('row').filter({ hasText: 'Why does range(3) stop at 2?' });
    await row.getByText('Waiting for you').waitFor();
    await row.getByText(`${TITLE} · On “Loops”`).waitFor();
    let found = await axeViolations(p);
    assert.equal(found.length, 0, describeViolations(found));
    await j.step('Instructor › Q&A: the question waits for the instructor, with its course and page; no accessibility problems');

    await row.getByRole('link', { name: 'Why does range(3) stop at 2?' }).click();
    await p.waitForURL((u) => u.pathname === `/instructor/questions/${question.id}`);
    await p.getByRole('heading', { name: 'Why does range(3) stop at 2?' }).waitFor();
    const answers = p.getByRole('list', { name: 'Answers' });
    await answers.getByText('range(3) stops before 3: it counts 0, 1 and 2.').waitFor();
    await p.getByText('Mark the answer that settles the question as accepted').waitFor();
    await j.step('The question with B’s answer, and Accept answer under it');

    await p.getByLabel('Your answer').fill('Right: range(n) counts from 0 to n - 1.');
    await p.getByRole('button', { name: 'Post answer' }).click();
    await answers.getByText('Right: range(n) counts from 0 to n - 1.').waitFor();
    const learnerAnswer = answers.getByRole('article', { name: /^Answer by Testbed/ }).filter({ hasText: 'range(3) stops before 3' });
    await learnerAnswer.getByRole('button', { name: 'Accept answer' }).click();
    await learnerAnswer.getByText(/^✓ Accepted answer$/).waitFor();
    await learnerAnswer.getByRole('button', { name: 'Remove accepted mark' }).waitFor();
    assert.match(await answers.getByRole('listitem').first().innerText(), /Accepted answer/, 'the accepted answer is first');
    found = await axeViolations(p);
    assert.equal(found.length, 0, describeViolations(found));
    await j.step('The instructor answers too and accepts B’s answer: it is marked Accepted answer and shown first');

    await p.getByRole('button', { name: '← Q&A' }).click();
    await p.waitForURL((u) => u.pathname === '/instructor/questions');
    await p.getByText('No questions are waiting for you.').waitFor();
    await p.getByRole('link', { name: /^Answered/ }).click();
    await p.getByRole('row').filter({ hasText: 'Why does range(3) stop at 2?' }).getByText('Accepted answer').waitFor();
    await j.step('Back in Q&A nothing is waiting; under Answered the question has an accepted answer');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }

  // The learner sees it in the player.
  const ja = await journey('UI-97', { session: s.a, joins: j });
  try {
    const { page: p } = ja;
    await ja.go(`/learn/${SLUG}?page=${P1}`);
    await p.getByRole('button', { name: 'Q&A' }).click();
    const panel = p.getByRole('complementary', { name: 'Q&A' });
    const row = panel.getByRole('list', { name: 'Questions' }).getByRole('button').filter({ hasText: 'Why does range(3) stop at 2?' });
    await row.getByText('✓ Accepted answer').waitFor();
    await row.click();
    const first = panel.getByRole('list', { name: 'Answers' }).getByRole('listitem').first();
    await first.getByText(/^✓ Accepted answer$/).waitFor();
    assert.equal(await panel.getByRole('button', { name: 'Accept answer' }).count(), 0, 'learners don’t accept answers');
    await ja.step('Learner A in the player: the question shows an accepted answer, first under it');
  } catch (err) {
    await ja.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await ja.close();
  }
});
