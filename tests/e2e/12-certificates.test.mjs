/**
 * Certificates (suite API-CRT, WEB-27 and UI-22).
 *
 * A learner completes a free course and gets a certificate with a public page, a PDF and an email; in UI-22 a learner
 * completes a course by passing its quizzes, marked on the server (scores kept only in the browser don't count).
 *
 * Uses the seeded test instructor and moderator to publish a course, and throwaway learners. Everything it creates
 * is named tb-cr… (drafts, courses, categories, folders under COURSES_DIR) and is deleted afterwards.
 */
import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { CERTIFICATE_CODE } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, playerFrame, saveEvidence } from './browser.mjs';
import { ALL_OK, API, api, assertStackUp, cleanUp, createAccount, inbox, login, page, prisma, waitForMail, WEB } from './helpers.mjs';
import { quizzesOf, rightAnswers, takeQuiz } from './quiz.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const FREE = 'tb-cr-free'; // 2 pages, free: completed for a certificate

const s = {}; // sessions: teacher, mod, learner, other
const who = {}; // accounts: learner, other
const ids = {};
let draftIds = [];
let certificate = null;
const call = (as, method, path, body) => api(method, path, { session: as ? s[as] : undefined, body });
const pageId = (slug, n) => `${slug.replace(/-/g, '')}p${n}`.slice(0, 12).padEnd(12, 'q');
const open = (as, slug, n) => call(as, 'POST', `/learning/player/${slug}/progress`, { pageId: pageId(slug, n) });

/** Build, submit and approve a course of `pages` pages as the test instructor. */
async function publish(slug, title, pages, priceMinor) {
  const draft = await call('teacher', 'POST', '/studio/drafts', { title });
  assert.equal(draft.status, 201, JSON.stringify(draft.body));
  draftIds.push(draft.body.id);
  const details = {
    slug,
    title,
    subtitle: 'A course made by the tests.',
    description: 'A course made by the tests, to earn a certificate.',
    level: 'BEGINNER',
    outcomes: ['Check certificates'],
    requirements: [],
    priceMinor,
    codeLanguage: 'PYTHON',
    previewPages: 0,
    categoryId: null,
  };
  const content = {
    modules: [
      {
        id: `${slug.replace(/-/g, '')}m1`.slice(0, 12).padEnd(12, 'q'),
        title: 'Module 1',
        lessons: [
          {
            id: `${slug.replace(/-/g, '')}l1`.slice(0, 12).padEnd(12, 'q'),
            title: 'Lesson 1',
            pages: Array.from({ length: pages }, (_, i) => ({ id: pageId(slug, i + 1), title: `Page ${i + 1}`, kind: 'text', markdown: `Page ${i + 1}.` })),
          },
        ],
      },
    ],
  };
  const saved = await call('teacher', 'PUT', `/studio/drafts/${draft.body.id}`, { details, content });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.equal((await call('teacher', 'POST', `/studio/drafts/${draft.body.id}/submit`)).status, 200);
  const approved = await call('mod', 'POST', `/admin/review/drafts/${draft.body.id}/approve`, { checklist: ALL_OK, categoryId: ids.sub });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  ids[slug] = (await prisma.course.findUnique({ where: { slug }, select: { id: true } })).id;
}

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-cr' } }, select: { id: true } });
  draftIds = [...new Set([...draftIds, ...drafts.map((d) => d.id)])];
  await prisma.courseDraft.deleteMany({ where: { id: { in: draftIds } } });
  const courses = await prisma.course.findMany({ where: { slug: { startsWith: 'tb-cr' } }, select: { id: true } });
  const courseIds = courses.map((c) => c.id);
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...courseIds, ...draftIds] } } });
  await prisma.order.deleteMany({ where: { items: { some: { courseId: { in: courseIds } } } } });
  await prisma.enrollment.deleteMany({ where: { courseId: { in: courseIds } } });
  await prisma.course.deleteMany({ where: { id: { in: courseIds } } });
  await prisma.notification.deleteMany({ where: { type: { startsWith: 'course.' }, user: { email: { in: [TEST_INSTRUCTOR.email, TEST_MODERATOR.email] } } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-cr' }, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-cr' } } });
  if (COURSES_DIR) rmSync(join(COURSES_DIR, 'tb-cr-topic'), { recursive: true, force: true });
  if (PREVIEWS_DIR && existsSync(PREVIEWS_DIR)) for (const id of draftIds) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
}

before(async () => {
  await assertStackUp();
  await removeTestData();
  for (const [as, email, password] of [
    ['teacher', TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password],
    ['mod', TEST_MODERATOR.email, TEST_MODERATOR.password],
  ]) {
    const res = await login(email, password);
    assert.equal(res.status, 200, `log in as ${email}`);
    s[as] = res.session.value;
  }
  for (const as of ['learner', 'other']) {
    who[as] = await createAccount(`cr-${as}`);
    s[as] = who[as].session;
  }
  const top = await prisma.category.create({ data: { name: 'Tb Cr Topic', slug: 'tb-cr-topic' } });
  ids.sub = (await prisma.category.create({ data: { name: 'Tb Cr Courses', slug: 'tb-cr-courses', parentId: top.id } })).id;
  await publish(FREE, 'TB CR Free', 2, 0);
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await cleanUp(); // the tb- learners, with their enrolments, certificates and progress
  await removeTestData();
  await prisma.$disconnect();
});

// ------------------------------------------------------------------------------------------------ certificates

tc('API-CRT-01', async () => {
  assert.equal((await call('learner', 'POST', '/learning/enrollments', { slug: FREE })).status, 200);
  const half = await open('learner', FREE, 1);
  assert.deepEqual([half.status, half.body.progressPct, half.body.completedAt], [200, 50, null]);
  assert.deepEqual((await call('learner', 'GET', '/certificates/mine')).body, [], 'no certificate before the course is complete');

  const done = await open('learner', FREE, 2);
  assert.equal(done.body.progressPct, 100);
  assert.ok(done.body.completedAt, 'the course is complete');
  const mine = await call('learner', 'GET', '/certificates/mine');
  assert.equal(mine.status, 200);
  assert.equal(mine.body.length, 1, 'one certificate');
  certificate = mine.body[0];
  assert.match(certificate.code, CERTIFICATE_CODE);
  assert.deepEqual([certificate.courseTitle, certificate.courseSlug], ['TB CR Free', FREE]);
  const courses = await call('learner', 'GET', '/learning/my-courses');
  assert.equal(courses.body.find((c) => c.slug === FREE)?.certificateCode, certificate.code, 'My learning links to it');

  const [mail] = await waitForMail(who.learner.email, { subject: 'Your certificate for TB CR Free' });
  assert.match(mail.text, new RegExp(certificate.code));
  assert.match(mail.text, new RegExp(`/certificates/${certificate.code}`));
  assert.match(mail.html, /View your certificate/);
});

tc('API-CRT-02', async () => {
  assert.ok(certificate, 'needs API-CRT-01');
  const view = await call(null, 'GET', `/certificates/${certificate.code}`);
  assert.equal(view.status, 200, 'anyone can check it, signed in or not');
  assert.deepEqual(view.body, {
    code: certificate.code,
    learnerName: who.learner.user.name,
    courseTitle: 'TB CR Free',
    courseSlug: FREE,
    instructorName: TEST_INSTRUCTOR.name,
    issuedAt: certificate.issuedAt,
    mine: false,
    linkedIn: null, // only its owner gets the LinkedIn links (FR-CRT-003)
  });
  assert.equal((await call(null, 'GET', `/certificates/${certificate.code.toLowerCase()}`)).body.code, certificate.code, 'the code is not case-sensitive');
  for (const bad of ['ZZZZ-ZZZZ-ZZZZ', 'not-a-code', 'IIII-OOOO-LLLL']) {
    const res = await call(null, 'GET', `/certificates/${bad}`);
    assert.deepEqual([res.status, res.body.code], [404, 'CERTIFICATE_NOT_FOUND'], bad);
  }
  const pdf = await fetch(`${API}/certificates/${certificate.code}/pdf`);
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  assert.match(pdf.headers.get('content-disposition') ?? '', new RegExp(`Qademy-certificate-${certificate.code}\\.pdf`));
  const bytes = Buffer.from(await pdf.arrayBuffer());
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-', 'a PDF file');
  assert.ok(bytes.length > 1500, `a PDF with content (${bytes.length} bytes)`);
  assert.equal((await fetch(`${API}/certificates/ZZZZ-ZZZZ-ZZZZ/pdf`)).status, 404);
});

tc('API-CRT-03', async () => {
  assert.ok(certificate, 'needs API-CRT-01');
  // Opening pages again changes nothing: still one certificate, one email.
  await open('learner', FREE, 1);
  await open('learner', FREE, 2);
  assert.equal((await call('learner', 'GET', '/certificates/mine')).body.length, 1);
  assert.equal(await prisma.certificate.count({ where: { enrollment: { course: { slug: FREE } } } }), 1);
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal((await inbox(who.learner.email, 'Your certificate')).length, 1, 'one email');
  // A course completed before certificates existed gets one when the learner looks, without an email.
  await prisma.certificate.deleteMany({ where: { verifyCode: certificate.code } });
  const again = await call('learner', 'GET', '/learning/my-courses');
  const code = again.body.find((c) => c.slug === FREE)?.certificateCode;
  assert.match(code ?? '', CERTIFICATE_CODE, 'issued again');
  assert.notEqual(code, certificate.code, 'with a new code');
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal((await inbox(who.learner.email, 'Your certificate')).length, 1, 'still one email');
  certificate = (await call('learner', 'GET', '/certificates/mine')).body[0];
  // Someone else's certificates and a guest.
  assert.deepEqual((await call('other', 'GET', '/certificates/mine')).body, []);
  assert.equal((await call(null, 'GET', '/certificates/mine')).status, 401);
});

tc('WEB-27', async () => {
  assert.ok(certificate, 'needs API-CRT-03');
  const view = await page(`/certificates/${certificate.code}`);
  assert.equal(view.status, 200, 'public');
  assert.match(view.main, /Valid certificate/);
  assert.ok(view.main.includes(who.learner.user.name), 'the learner’s name');
  assert.match(view.main, /TB CR Free/);
  assert.ok(view.main.includes(certificate.code));
  assert.ok(view.main.includes(`href="/certificate-pdf/${certificate.code}"`), 'a Download PDF link');
  const pdf = await fetch(`${WEB}/certificate-pdf/${certificate.code}`);
  assert.equal(pdf.status, 200, 'the PDF downloads from the site');
  assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
  assert.equal((await page('/certificates/ZZZZ-ZZZZ-ZZZZ')).status, 404, 'an unknown code is not found');
  assert.equal((await page('/certificates/whatever')).status, 404);
  const mine = await page('/my-learning', { session: s.learner });
  assert.ok(mine.main.includes(`href="/certificates/${certificate.code}"`), 'My learning links to the certificate');
  assert.match(mine.main, /View certificate/);
});

tc('UI-22', async () => {
  // Quizzes are marked on the server (FR-LRN-007): scores kept only in the browser are not sent, and passing the
  // quizzes in the player completes the course and earns its certificate.
  const me = await createAccount('cr-quiz');
  const course = await prisma.course.findUnique({ where: { slug: 'python-essentials-1' }, select: { id: true } });
  await prisma.enrollment.create({ data: { userId: me.user.id, courseId: course.id } });
  const lectures = await prisma.lecture.findMany({ where: { section: { courseId: course.id } }, select: { id: true, sourceKey: true, quiz: { select: { id: true } } } });
  const lessons = lectures.filter((l) => !l.quiz);
  const quizzes = await quizzesOf('python-essentials-1');
  const quizPages = quizzes.map((q) => q.pageId);
  assert.ok(quizPages.length > 0, 'the course has quizzes');
  await prisma.lectureProgress.createMany({ data: lessons.map((l) => ({ userId: me.user.id, lectureId: l.id, completedAt: new Date() })) });
  const other = await createAccount('cr-quiz2');
  await prisma.enrollment.create({ data: { userId: other.user.id, courseId: course.id } });
  /** Pass a quiz through the player's own routes (start, then hand in every right answer). */
  const pass = async (quiz) => {
    const headers = { cookie: `qademy_session=${encodeURIComponent(me.session)}`, 'content-type': 'application/json' };
    const at = (what, body) => fetch(`${WEB}/learn-player/python-essentials-1/quiz/${what}`, { method: 'POST', headers, body: JSON.stringify(body) });
    assert.equal((await at('start', { pageId: quiz.pageId })).status, 200);
    const res = await at('submit', { pageId: quiz.pageId, answers: rightAnswers(quiz.questions) });
    assert.equal((await res.json()).passed, true, `${quiz.pageId} is passed`);
  };

  const j = await journey('UI-22', { session: me.session });
  try {
    const { page: p, context } = j;
    // Scores kept in this browser from before quizzes were marked on the server.
    await context.addInitScript((ids) => {
      if (!localStorage.getItem('qademy:seeded')) {
        ids.forEach((id) => localStorage.setItem('qademy:best:' + id, '90'));
        localStorage.setItem('qademy:seeded', '1');
      }
    }, quizPages);
    const signInAs = async (session) => {
      await context.clearCookies();
      await context.addCookies([{ name: 'qademy_session', value: session, url: WEB }]);
    };
    const openCourse = async (pageId) => {
      await j.go(`/learn/python-essentials-1${pageId ? `?page=${pageId}` : ''}`);
      await p.waitForTimeout(2000); // time for anything the player would send once it has loaded
    };
    await j.go('/my-learning');
    await p.getByText(`Pass the ${quizPages.length} quizzes and tests still open`).waitFor();
    await j.step('My learning: every lesson is done, and it says how many quizzes and tests are left');

    const last = quizzes[quizzes.length - 1];
    await openCourse(last.pageId);
    assert.equal(await prisma.quizAttempt.count({ where: { userId: me.user.id } }), 0, 'no score kept in the browser is sent');
    let player = await playerFrame(p);
    await player.locator('#q-start').waitFor();
    assert.match(await player.locator('.quiz-splash').innerText(), /Your best score\s*–/, 'the browser’s own score is not shown');
    assert.equal((await prisma.enrollment.findUnique({ where: { userId_courseId: { userId: me.user.id, courseId: course.id } } })).completedAt, null);
    await j.step('Opening the course sends none of the scores kept in this browser: the best score is the server’s, none yet');

    for (const quiz of quizzes.slice(0, -1)) await pass(quiz);
    await openCourse(last.pageId);
    player = await playerFrame(p);
    await takeQuiz(player, rightAnswers(last.questions));
    await player.locator('.quiz-splash').getByText('Passed').waitFor();
    const done = await prisma.enrollment.findUnique({ where: { userId_courseId: { userId: me.user.id, courseId: course.id } }, include: { certificate: true } });
    assert.ok(done.completedAt, 'the course is complete');
    assert.match(done.certificate?.verifyCode ?? '', CERTIFICATE_CODE, 'with a certificate');
    assert.equal(await prisma.quizAttempt.count({ where: { userId: me.user.id } }), quizPages.length, 'one marked try per quiz');
    await waitForMail(me.email, { subject: 'Your certificate for Python Essentials 1' });
    // The player's own bar and ticks follow at once, without a reload, and agree with the bar above it.
    await player.locator('#course-label', { hasText: /100%/ }).waitFor();
    assert.equal(await player.locator('#course-label').innerText().then((x) => x.toLowerCase()), 'course · 100%');
    assert.equal(await player.locator('.toc-page .tick', { hasText: '✓' }).count(), lectures.length, 'every page is ticked');
    await j.step('Pass the last quiz in the player, marked on the server: the course is complete, and its bar says 100%');

    await j.go('/my-learning');
    await p.getByRole('link', { name: 'View certificate' }).waitFor();
    await j.step('My learning: the course is complete, with its certificate');
    await p.getByRole('link', { name: 'View certificate' }).click();
    await p.waitForURL((u) => u.pathname === `/certificates/${done.certificate.verifyCode}`);
    await j.step('The certificate for Python Essentials 1');

    // Someone else using the same browser does not get these scores.
    await signInAs(other.session);
    await openCourse();
    assert.equal(await prisma.quizAttempt.count({ where: { userId: other.user.id } }), 0);
    // Opening a quiz without passing it does not tick it or move the bar.
    const theirs = await playerFrame(p);
    await theirs.evaluate((id) => (location.hash = '#' + id), quizPages[0]);
    await theirs.locator(`.toc-page.current[data-id="${quizPages[0]}"]`).waitFor({ state: 'attached' });
    await p.waitForTimeout(1000);
    assert.equal(await theirs.locator('.toc-page .tick', { hasText: '✓' }).count(), 1, 'only the page they read is ticked');
    assert.equal(await theirs.locator('#course-bar').evaluate((e) => e.style.width), `${Math.round(100 / lectures.length)}%`);
    assert.equal((await prisma.enrollment.findUnique({ where: { userId_courseId: { userId: other.user.id, courseId: course.id } } })).completedAt, null);
    await j.go('/my-learning');
    assert.equal(await p.getByRole('link', { name: 'View certificate' }).count(), 0, 'no certificate for them');
    await j.step('Another learner in the same browser: none of those scores, and no certificate');
  } finally {
    await j.close();
  }
});
