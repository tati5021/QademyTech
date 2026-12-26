/**
 * Proctored exams (FR-ADV-005) (API-EXM-01 to 04, UI-175, UI-176).
 *
 * The seeded test instructor publishes a course (tb-exam-course) whose second page is a proctored exam of three
 * questions. Chrome's made-up camera stands in for a real one. Everything is deleted afterwards.
 */
import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, launch, playerFrame, saveEvidence } from './browser.mjs';
import { ALL_OK, API, api, assertStackUp, cleanUp, createAccount, login, prisma } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const UPLOADS_DIR = resolve(process.env.UPLOADS_DIR || join(import.meta.dirname, '..', '..', 'apps', 'api', 'uploads'));
const SLUG = 'tb-exam-course';
const EXAM = 'tbexampage02';
const PLAIN = 'tbexampage03';
const AT = `/learning/courses/${SLUG}/exams/${EXAM}`;
const RIGHT = [[0], [0, 2], ['Assert']];
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, 7), Buffer.from([0xff, 0xd9])]);
const s = {};
const ids = {};

const call = (who, method, path, body) => api(method, path, { session: s[who], body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const refused = async (status, code, ...args) => {
  const res = await call(...args);
  assert.equal(res.status, status, `${args[1]} ${args[2]}: ${JSON.stringify(res.body)}`);
  if (code) assert.equal(res.body.code, code);
};
const start = (who) => ok(who, 'POST', `${AT}/start`, { consent: true });
const submit = (who, id, answers = RIGHT) => ok(who, 'POST', `/learning/exams/${id}/submit`, { answers });
const sendPhoto = async (who, id, data = JPEG) => {
  const form = new FormData();
  form.append('file', new Blob([data], { type: 'image/jpeg' }), 'photo.jpg');
  return (await fetch(`${API}/learning/exams/${id}/photos`, { method: 'POST', headers: { cookie: `qademy_session=${encodeURIComponent(s[who])}` }, body: form })).status;
};
const told = (who, type) => prisma.notification.findMany({ where: { userId: ids[who], type }, orderBy: { createdAt: 'asc' } });
const photoFile = (file) => join(UPLOADS_DIR, 'exam-photos', file);

async function removeTestData() {
  const photos = await prisma.examPhoto.findMany({ where: { sitting: { lecture: { sourceKey: { startsWith: `${SLUG}/` } } } }, select: { file: true } });
  for (const { file } of photos) rmSync(photoFile(file), { force: true });
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-exam' } }, select: { id: true } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: drafts.map((d) => d.id) } } });
  const courses = await prisma.course.findMany({ where: { slug: { startsWith: 'tb-exam' } }, select: { id: true } });
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...courses, ...drafts].map((c) => c.id) } } });
  await prisma.enrollment.deleteMany({ where: { courseId: { in: courses.map((c) => c.id) } } });
  await prisma.course.deleteMany({ where: { id: { in: courses.map((c) => c.id) } } });
  await prisma.notification.deleteMany({ where: { OR: [{ link: { contains: 'tb-exam' } }, { body: { contains: 'TB Exam Course' } }] } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-exam' }, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-exam' } } });
  if (COURSES_DIR) rmSync(join(COURSES_DIR, 'tb-exam-topic'), { recursive: true, force: true });
  if (PREVIEWS_DIR && existsSync(PREVIEWS_DIR)) for (const { id } of drafts) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
}

before(async () => {
  await assertStackUp();
  await removeTestData();
  for (const [who, email, password] of [['teacher', TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password], ['mod', TEST_MODERATOR.email, TEST_MODERATOR.password]]) {
    const res = await login(email, password);
    assert.equal(res.status, 200, `log in as ${email}`);
    s[who] = res.session.value;
    ids[who] = (await prisma.user.findUniqueOrThrow({ where: { email } })).id;
  }
  for (const who of ['ann', 'ben', 'cat', 'dev', 'stranger']) {
    const account = await createAccount(`exam-${who}`);
    s[who] = account.session;
    ids[who] = (await prisma.user.findUniqueOrThrow({ where: { email: account.email } })).id;
  }
  const top = await prisma.category.create({ data: { name: 'Tb Exam Topic', slug: 'tb-exam-topic' } });
  const sub = await prisma.category.create({ data: { name: 'Tb Exam Courses', slug: 'tb-exam-courses', parentId: top.id } });
  const draft = await ok('teacher', 'POST', '/studio/drafts', { title: 'TB Exam Course' });
  const questions = [
    { q: 'What does a tester look for first?', options: ['Risk', 'Colour', 'Luck'], answer: [0], explain: 'SECRETEXPLANATION' },
    { q: 'Which two are test levels?', options: ['Unit', 'Lunch', 'System'], answer: [0, 2] },
    { type: 'blank-typed', q: '___ compares the result with what was expected.', options: [], answer: [], accept: ['Assert', 'SECRETACCEPTED'] },
  ];
  await ok('teacher', 'PUT', `/studio/drafts/${draft.id}`, {
    details: { slug: SLUG, title: 'TB Exam Course', subtitle: 'A course made by the tests.', description: 'A course made by the tests, which ends with an exam taken in front of a camera.', level: 'BEGINNER', outcomes: ['Pass an exam'], requirements: [], priceMinor: 0, codeLanguage: 'NONE', previewPages: 3, categoryId: null, language: 'en' },
    content: {
      modules: [
        {
          id: 'tbexammodule', title: 'Module 1',
          lessons: [
            {
              id: 'tbexamlesson', title: 'Lesson 1',
              pages: [
                { id: 'tbexampage01', title: 'Welcome', kind: 'text', markdown: 'Hello.' },
                { id: EXAM, title: 'Final exam', kind: 'quiz', markdown: '', quiz: { kind: 'Test', minutes: 20, pass: 60, intro: 'Take your time.', proctored: true, questions } },
                { id: PLAIN, title: 'A quiz', kind: 'quiz', markdown: '', quiz: { kind: 'Quiz', minutes: 0, pass: 60, questions: [questions[0]] } },
              ],
            },
          ],
        },
      ],
    },
  });
  ids.draft = draft.id;
  await ok('teacher', 'POST', `/studio/drafts/${draft.id}/submit`);
  await ok('mod', 'POST', `/admin/review/drafts/${draft.id}/approve`, { checklist: ALL_OK, categoryId: sub.id });
  for (const who of ['ann', 'ben', 'cat', 'dev']) await ok(who, 'POST', '/learning/enrollments', { slug: SLUG });
  await launch(['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']);
});

after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeTestData();
  await cleanUp();
});

tc('API-EXM-01', async () => {
  // Nobody finds the questions before starting: not in the player, whoever asks, nor through the quiz's own way in.
  for (const who of ['ann', 'stranger', null]) {
    const res = await fetch(`${API}/learning/player/${SLUG}/content.js`, { headers: who ? { cookie: `qademy_session=${encodeURIComponent(s[who])}` } : {} });
    const text = await res.text();
    assert.equal(res.status, 200);
    assert.ok(text.includes('This is a proctored exam.'));
    for (const secret of ['Which two are test levels', 'SECRETACCEPTED']) assert.ok(!text.includes(secret), `${who}: ${secret}`);
    assert.equal(text.includes(`/learn/${SLUG}/exam/${EXAM}`), who === 'ann');
  }
  await refused(400, 'PROCTORED_EXAM', 'ann', 'POST', `/learning/player/${SLUG}/quiz/start`, { pageId: EXAM });
  await refused(400, 'PROCTORED_EXAM', 'ann', 'POST', `/learning/player/${SLUG}/quiz/submit`, { pageId: EXAM, answers: RIGHT });
  await refused(400, 'QUIZ_NOT_PASSED', 'ann', 'POST', `/learning/player/${SLUG}/progress`, { pageId: EXAM, complete: true });
  await refused(401, 'NOT_SIGNED_IN', null, 'GET', AT);
  await refused(403, 'NOT_ENROLLED', 'stranger', 'GET', AT);
  await refused(404, 'EXAM_NOT_FOUND', 'ann', 'GET', `/learning/courses/${SLUG}/exams/${PLAIN}`);
  const view = await ok('ann', 'GET', AT);
  assert.deepEqual([view.questions, view.minutes, view.passPct, view.open, view.blocked, view.tries.length], [3, 20, 60, false, null, 0]);
  await refused(400, 'NO_CONSENT', 'ann', 'POST', `${AT}/start`, {});
  const paper = await start('ann');
  assert.equal(paper.leavesLeft, 3);
  assert.deepEqual(paper.questions.map((q) => [q.typed, q.choose, q.options.length]), [[false, 1, 3], [false, 2, 3], [true, 0, 0]]);
  assert.ok(!/SECRET|"answer"|"accept"/.test(JSON.stringify(paper)));
  assert.ok(Math.abs(Date.parse(paper.endsAt) - Date.parse(paper.now) - 20 * 60_000) < 2000);
  // The author's preview shows the questions.
  const preview = await fetch(`${API}/studio/drafts/${ids.draft}/preview/content.js`, { headers: { cookie: `qademy_session=${encodeURIComponent(s.teacher)}` } });
  if (preview.status === 200) assert.ok((await preview.text()).includes('Which two are test levels'));
});

tc('API-EXM-02', async () => {
  // Ann carries on with the exam she started, in time.
  const again = await start('ann');
  const { id } = await prisma.examSitting.findFirstOrThrow({ where: { userId: ids.ann } });
  assert.equal(again.id, id);
  assert.equal(await sendPhoto('ann', id), 201);
  assert.equal(await sendPhoto('ann', id, Buffer.from('<svg onload=alert(1)>'.repeat(20))), 400);
  assert.ok([400, 413].includes(await sendPhoto('ann', id, Buffer.concat([JPEG, Buffer.alloc(400_000)]))));
  assert.equal(await sendPhoto('ben', id), 404);
  await refused(404, 'EXAM_NOT_FOUND', 'ben', 'POST', `/learning/exams/${id}/submit`, { answers: RIGHT });
  await refused(400, 'UNKNOWN_EVENT', 'ann', 'POST', `/learning/exams/${id}/events`, { kind: 'cheated' });
  await refused(400, 'INVALID_ANSWERS', 'ann', 'POST', `/learning/exams/${id}/submit`, { answers: [[0], [9], []] });
  const result = await submit('ann', id, [[0], [0, 2], ['assert ']]);
  assert.deepEqual([result.status, result.scorePct, result.correct, result.total, result.late, result.endedBy], ['REVIEW', 100, 3, 3, false, 'learner']);
  await refused(409, 'EXAM_OVER', 'ann', 'POST', `/learning/exams/${id}/submit`, { answers: RIGHT });
  await refused(409, 'EXAM_IN_REVIEW', 'ann', 'POST', `${AT}/start`, { consent: true });
  assert.equal((await told('teacher', 'exam.submitted')).filter((n) => n.link === `/instructor/exams/${id}`).length, 1);
  // Not complete until the instructor accepts it.
  const state = await ok('ann', 'GET', `/learning/courses/${SLUG}/state`);
  assert.ok(!state.completedPageIds.includes(EXAM));

  // The review: only the course's instructor.
  await refused(403, null, 'ann', 'GET', '/studio/exams');
  const { file } = await prisma.examPhoto.findFirstOrThrow({ where: { sittingId: id } });
  assert.equal((await call('ben', 'GET', `/learning/exam-photos/${file}`)).status, 404);
  assert.equal((await call(null, 'GET', `/learning/exam-photos/${file}`)).status, 401);
  for (const who of ['ann', 'teacher']) {
    const photo = await fetch(`${API}/learning/exam-photos/${file}`, { headers: { cookie: `qademy_session=${encodeURIComponent(s[who])}` } });
    assert.equal(photo.status, 200);
    assert.match(photo.headers.get('cache-control'), /no-store/);
    assert.equal(photo.headers.get('content-type'), 'image/jpeg');
  }
  const detail = await ok('teacher', 'GET', `/studio/exams/${id}`);
  assert.deepEqual([detail.photos.length, detail.events.map((e) => e.kind), detail.flags], [1, ['reloaded'], ['Opened the page again']]);
  await refused(400, 'BAD_DECISION', 'teacher', 'POST', `/studio/exams/${id}/decision`, { accept: false });
  assert.equal((await ok('teacher', 'POST', `/studio/exams/${id}/decision`, { accept: false, note: 'Two people are in the photos.' })).status, 'REJECTED');
  await refused(409, 'EXAM_REVIEWED', 'teacher', 'POST', `/studio/exams/${id}/decision`, { accept: true });
  assert.match((await told('ann', 'exam.rejected'))[0].body, /Two people are in the photos/);

  // The second try is accepted: the page completes, and the score counts as the quiz's.
  const second = await start('ann');
  await submit('ann', second.id);
  assert.equal((await ok('teacher', 'POST', `/studio/exams/${second.id}/decision`, { accept: true })).status, 'ACCEPTED');
  const after = await ok('ann', 'GET', `/learning/courses/${SLUG}/state`);
  assert.ok(after.completedPageIds.includes(EXAM));
  assert.equal(after.quizBest[EXAM], 100);
  assert.equal((await told('ann', 'exam.accepted')).length, 1);
  await refused(409, 'EXAM_ACCEPTED', 'ann', 'POST', `${AT}/start`, { consent: true });
  const exported = await ok('ann', 'GET', '/account/export');
  assert.equal(exported.learning.exams.length, 2);
});

tc('API-EXM-03', async () => {
  // Leaving three times ends the time: the answers still count for a moment, then no more.
  const first = await start('ben');
  const leave = () => ok('ben', 'POST', `/learning/exams/${first.id}/events`, { kind: 'left' });
  assert.deepEqual([(await leave()).leavesLeft, (await leave()).leavesLeft, (await leave()).leavesLeft], [2, 1, 0]);
  await refused(409, 'EXAM_OVER', 'ben', 'POST', `${AT}/start`, { consent: true });
  const r = await submit('ben', first.id, [[1], [], []]);
  assert.deepEqual([r.status, r.scorePct, r.endedBy, r.late], ['FAILED', 0, 'leaving', false]);

  // Too late: right answers score 0.
  const second = await start('ben');
  await prisma.examSitting.update({ where: { id: second.id }, data: { endsAt: new Date(Date.now() - 60_000) } });
  const late = await submit('ben', second.id);
  assert.deepEqual([late.status, late.scorePct, late.late, late.endedBy], ['FAILED', 0, true, 'time']);

  // Never handed in: it ends by itself. Three starts in 24 hours are the limit.
  const third = await start('ben');
  await prisma.examSitting.update({ where: { id: third.id }, data: { endsAt: new Date(Date.now() - 60_000) } });
  const view = await ok('ben', 'GET', AT);
  assert.deepEqual([view.open, view.blocked, view.tries.map((x) => x.status)], [false, 'limit', ['FAILED', 'FAILED', 'FAILED']]);
  await refused(409, 'EXAM_LIMIT', 'ben', 'POST', `${AT}/start`, { consent: true });

  // Two windows starting at once get the same exam.
  const both = await Promise.all([start('dev'), start('dev')]);
  assert.equal(both[0].id, both[1].id);
  // Answers to an exam that was changed meanwhile are not marked.
  await prisma.examSitting.update({ where: { id: both[0].id }, data: { paper: 'changed' } });
  await refused(409, 'EXAM_CHANGED', 'dev', 'POST', `/learning/exams/${both[0].id}/submit`, { answers: RIGHT });
  assert.notEqual((await start('dev')).id, both[0].id);
});

tc('API-EXM-04', async () => {
  // The daily clean-up deletes the photos 30 days after the review, and keeps the result.
  const { cleanUpExamPhotos } = createRequire(import.meta.url)('../../apps/worker/dist/jobs/housekeeping.js');
  const paper = await start('dev');
  assert.equal(await sendPhoto('dev', paper.id), 201);
  await submit('dev', paper.id);
  const { file } = await prisma.examPhoto.findFirstOrThrow({ where: { sittingId: paper.id } });
  await ok('teacher', 'POST', `/studio/exams/${paper.id}/decision`, { accept: false, note: 'The photos are too dark.' });
  const reviewed = (days) => prisma.examSitting.update({ where: { id: paper.id }, data: { reviewedAt: new Date(Date.now() - days * 86_400_000) } });
  await reviewed(29);
  await cleanUpExamPhotos();
  assert.ok(existsSync(photoFile(file)));
  await reviewed(31);
  await cleanUpExamPhotos();
  assert.ok(!existsSync(photoFile(file)));
  const detail = await ok('teacher', 'GET', `/studio/exams/${paper.id}`);
  assert.deepEqual([detail.photos.length, detail.photosDeleted, detail.status, detail.flags.includes('Photos are missing')], [0, true, 'REJECTED', false]);
});

tc('UI-175', async () => {
  const j = await journey('UI-175', { session: s.cat });
  const { page: p } = j;
  const clean = async () => {
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
  };
  try {
    await j.go(`/learn/${SLUG}?page=${EXAM}`);
    const link = (await playerFrame(p)).getByRole('link', { name: 'Go to the exam' });
    await link.waitFor();
    await j.step('The exam’s page in the course');
    await link.click();
    await p.getByRole('heading', { name: 'How this exam works' }).waitFor();
    const begin = p.getByRole('button', { name: 'Start the exam' });
    assert.ok(await begin.isDisabled());
    await p.getByRole('button', { name: 'Turn on the camera' }).click();
    await p.getByText('Check that your face is well lit').waitFor();
    assert.ok(await begin.isDisabled(), 'needs the agreement too');
    await p.getByRole('checkbox', { name: /^I agree that Qademy/ }).check();
    await j.step('The rules, the camera and the agreement', { fullPage: true });
    await clean();
    await begin.click();
    await p.getByRole('timer').waitFor();
    assert.ok(await p.evaluate(() => !!document.fullscreenElement));
    await p.getByRole('radio', { name: 'Risk' }).check();
    await p.getByRole('checkbox', { name: 'Unit' }).check();
    await j.step('Taking the exam');
    await clean();

    // Leaving full screen hides the questions until the learner comes back; the answers stay.
    await p.evaluate(() => document.exitFullscreen());
    await p.getByRole('heading', { name: 'You left the exam' }).waitFor();
    assert.equal(await p.getByRole('radio', { name: 'Risk' }).count(), 0);
    await j.step('After leaving full screen');
    await clean();
    await p.getByRole('button', { name: 'Go back to the exam' }).click();
    assert.ok(await p.getByRole('radio', { name: 'Risk' }).isChecked());

    // Reloading: the time goes on, and the answers are still there.
    await p.reload();
    await p.getByRole('button', { name: 'Turn on the camera' }).click();
    await p.getByRole('checkbox', { name: /^I agree that Qademy/ }).check();
    await p.getByRole('button', { name: 'Go on with the exam' }).click();
    await p.getByRole('timer').waitFor();
    assert.ok(await p.getByRole('radio', { name: 'Risk' }).isChecked());
    await p.getByRole('checkbox', { name: 'System' }).check();
    await p.getByRole('button', { name: 'Hand in the exam' }).click();
    await p.getByText('1 questions have no answer yet. Hand in anyway?').waitFor();
    await p.getByRole('button', { name: 'Keep working' }).click();
    await p.getByLabel('Your answer to question 3').fill('assert');
    await p.getByRole('button', { name: 'Hand in the exam' }).click();
    await p.getByRole('button', { name: 'Yes, hand in' }).click();
    await p.getByRole('heading', { name: 'You passed, with 100%' }).waitFor();
    assert.ok(await p.evaluate(() => !document.fullscreenElement));
    await j.step('The result');
    await clean();
    const sitting = await prisma.examSitting.findFirstOrThrow({ where: { userId: ids.cat }, include: { events: true, photos: true } });
    assert.equal(sitting.status, 'REVIEW');
    assert.ok(sitting.photos.length >= 2, `${sitting.photos.length} photos`);
    assert.equal(sitting.events.filter((e) => e.kind === 'reloaded').length, 1);
    assert.ok(sitting.events.some((e) => e.kind === 'left'));
  } finally {
    await j.close();
  }
});

tc('UI-176', async () => {
  const j = await journey('UI-176', { session: s.teacher });
  const { page: p } = j;
  const clean = async () => {
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
  };
  try {
    await j.go('/instructor');
    await p.getByRole('link', { name: 'Exams to review' }).click();
    await p.getByRole('heading', { name: 'Proctored exams' }).waitFor();
    await j.step('Exams waiting for review');
    await clean();
    await p.getByRole('link', { name: /Final exam/ }).first().click();
    await p.getByRole('heading', { name: 'What happened' }).waitFor();
    const photo = p.getByRole('img', { name: /^The learner’s camera at/ }).first();
    await photo.scrollIntoViewIfNeeded();
    await p.waitForFunction(() => [...document.images].some((i) => i.src.includes('/exam-photos/') && i.naturalWidth > 100));
    await j.step('Reviewing an exam', { fullPage: true });
    await clean();
    await p.getByRole('button', { name: 'Don’t accept' }).click();
    await p.getByText('Tell the learner why, in at least 10 characters.').waitFor();
    await p.getByRole('button', { name: 'Accept the exam' }).click();
    await p.getByText('Accepted', { exact: true }).waitFor();
    await j.step('The exam is accepted');
    assert.equal((await prisma.examSitting.findFirstOrThrow({ where: { userId: ids.cat } })).status, 'ACCEPTED');
  } finally {
    await j.close();
  }
});
