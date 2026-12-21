/**
 * Quizzes marked on the server (FR-LRN-007, finding F-12; suite API-QZM and UI-96).
 *
 * An enrolled learner's player gets the questions of C Essentials 1 without their answers; the answers handed in are
 * marked on the server against the course's package, the score is recorded, and the right answers and explanations
 * come back for the answer review. The time limit is counted on the server. A score sent by the browser is refused.
 *
 * Uses throwaway tb- learners enrolled straight in the database; cleanUp() removes them and what they did.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { QUIZ_LIMITS, SESSION_COOKIE } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, playerFrame } from './browser.mjs';
import { assertStackUp, cleanUp, createAccount, prisma, WEB } from './helpers.mjs';
import { quizzesOf, rightAnswers, takeQuiz, wrongAnswers } from './quiz.mjs';

const SLUG = 'c-essentials-1';
let course; // { id }
let quizzes; // the course's quiz pages, answers included
let learner, other, outsider; // two enrolled learners, and one who isn't

/** A request through the web app's /learn-player proxy, as the player makes it. */
async function viaWeb(method, path, { session, body } = {}) {
  const headers = {};
  if (session) headers.cookie = `${SESSION_COOKIE}=${encodeURIComponent(session)}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(WEB + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = undefined;
  }
  return { status: res.status, text, body: json };
}
const post = (what, body, who = learner) => viaWeb('POST', `/learn-player/${SLUG}/${what}`, { session: who?.session, body });
const start = (pageId, who) => post('quiz/start', { pageId }, who);
const submit = (pageId, answers, who) => post('quiz/submit', { pageId, answers }, who);
const attempts = (who, quiz) => prisma.quizAttempt.findMany({ where: { userId: who.user.id, quiz: { lecture: { sourceKey: `${SLUG}/${quiz.pageId}` } } }, orderBy: { createdAt: 'asc' } });
const completed = async (who, quiz) =>
  !!(await prisma.lectureProgress.findFirst({ where: { userId: who.user.id, completedAt: { not: null }, lecture: { sourceKey: `${SLUG}/${quiz.pageId}` } } }));

before(async () => {
  await assertStackUp();
  course = await prisma.course.findUniqueOrThrow({ where: { slug: SLUG }, select: { id: true } });
  quizzes = await quizzesOf(SLUG);
  assert.ok(quizzes.length >= 2, `${SLUG} has quizzes: run npm run import:courses -w @qademy/db first`);
  assert.ok(quizzes.every((q) => q.minutes > 0), 'its quizzes have a time limit');
  [learner, other, outsider] = await Promise.all([createAccount('qzm'), createAccount('qzm2'), createAccount('qzm3')]);
  await prisma.enrollment.createMany({ data: [learner, other].map((a) => ({ userId: a.user.id, courseId: course.id })) });
});
after(async () => {
  await closeBrowser();
  await cleanUp();
  await prisma.$disconnect();
});

/** Run a content.js and return what it sets on window. */
function runContent(js) {
  const w = {};
  new Function('window', js)(w);
  return w;
}
const quizPagesOf = (Q) => Q.modules.flatMap((m) => m.sections.flatMap((s) => s.pages)).filter((p) => p.type === 'quiz' && p.quiz?.questions);

tc('API-QZM-01', async () => {
  const { status, text } = await viaWeb('GET', `/learn-player/${SLUG}/content.js`, { session: learner.session });
  assert.equal(status, 200);
  const w = runContent(text);
  assert.equal(w.QADEMY_SITE.markOnServer, true, 'the bridge is told to send answers to the server');
  const served = quizPagesOf(w.QADEMY);
  assert.equal(served.length, quizzes.length, 'every quiz is there');
  for (const [k, page] of served.entries()) {
    const own = quizzes[k].questions;
    assert.equal(page.quiz.questions.length, own.length);
    page.quiz.questions.forEach((q, i) => {
      assert.equal(q.explain, undefined, `${page.id} question ${i + 1}: no explanation before marking`);
      assert.ok(q.answer.every((n) => n === -1), `${page.id} question ${i + 1}: no right answer`);
      assert.equal(q.answer.length, own[i].answer.length, 'only how many options to choose');
      if (q.typed) assert.deepEqual(q.accept, [], 'no accepted typed answers');
      assert.equal(q.q, own[i].q, 'the question itself is there');
    });
  }
  const rights = quizzes.flatMap((q) => q.questions.filter((x) => x.explain).map((x) => x.explain));
  assert.ok(rights.length > 0 && rights.every((e) => !text.includes(e)), 'no explanation appears anywhere in the file');

  // The player the site serves sends the answers to the server when the bridge asks it to.
  const player = await viaWeb('GET', `/learn-player/${SLUG}/js/player.js`, { session: learner.session });
  assert.equal(player.status, 200);
  assert.match(player.text, /window\.__qademyQuiz\.start\(Q\.p\)/);
  assert.match(player.text, /window\.__qademyQuiz\.submit\(T,/);
  const bridge = await viaWeb('GET', `/learn-player/${SLUG}/qademy-site.js`, { session: learner.session });
  assert.match(bridge.text, /quiz\/submit/);
  assert.doesNotMatch(bridge.text, /scorePct\s*:/, 'the bridge never sends a score');
});

tc('API-QZM-02', async () => {
  const [quiz] = quizzes;
  // A try with every answer wrong: marked, recorded, not passed.
  assert.equal((await start(quiz.pageId)).status, 200);
  const failed = await submit(quiz.pageId, wrongAnswers(quiz.questions));
  assert.equal(failed.status, 200, JSON.stringify(failed.body));
  assert.deepEqual([failed.body.correct, failed.body.total, failed.body.scorePct, failed.body.passed, failed.body.late], [0, quiz.questions.length, 0, false, false]);
  assert.equal(failed.body.pageCompleted, false);
  assert.equal(await completed(learner, quiz), false, 'a failing try does not complete the page');
  // The right answers and explanations come back for the answer review.
  assert.equal(failed.body.questions.length, quiz.questions.length);
  failed.body.questions.forEach((k, i) => {
    const q = quiz.questions[i];
    assert.deepEqual(k.answer, q.answer);
    if (q.typed) assert.deepEqual(k.accept, q.accept);
    assert.equal(k.explain, q.explain || undefined);
  });

  // A try with every answer right: passed, and the page completes.
  await start(quiz.pageId);
  const passed = await submit(quiz.pageId, rightAnswers(quiz.questions));
  assert.deepEqual([passed.body.correct, passed.body.scorePct, passed.body.passed, passed.body.bestPct], [quiz.questions.length, 100, true, 100]);
  assert.equal(passed.body.pageCompleted, true);
  assert.equal(passed.body.passPct, quiz.pass);
  assert.ok(passed.body.progressPct > 0);
  assert.equal(await completed(learner, quiz), true);

  // A worse try afterwards is recorded, the best score stays, and the page stays complete.
  await start(quiz.pageId);
  const half = rightAnswers(quiz.questions).map((a, i) => (i % 2 ? wrongAnswers(quiz.questions)[i] : a));
  const later = await submit(quiz.pageId, half);
  assert.equal(later.body.passed, Math.round((100 * Math.ceil(quiz.questions.length / 2)) / quiz.questions.length) >= quiz.pass);
  assert.equal(later.body.bestPct, 100);
  assert.equal(later.body.pageCompleted, true);
  const kept = await attempts(learner, quiz);
  assert.deepEqual(kept.map((a) => a.scorePct), [0, 100, later.body.scorePct], 'every try is recorded with the server’s score');
  assert.equal(kept[1].answers.source, 'server');
  assert.deepEqual(kept[1].answers.given, rightAnswers(quiz.questions), 'with the answers handed in');

  // Typed answers ignore letter case and extra spaces unless the question says otherwise.
  const typed = quiz.questions.findIndex((q) => q.typed && !q.matchCase);
  if (typed >= 0) {
    const loose = rightAnswers(quiz.questions);
    loose[typed] = [`  ${String(loose[typed][0]).toUpperCase().replace(/ /g, '   ')} `];
    await start(quiz.pageId);
    assert.equal((await submit(quiz.pageId, loose)).body.correct, quiz.questions.length);
  }

  // The learner's state has the best score, for the player to show on any device.
  const site = runContent((await viaWeb('GET', `/learn-player/${SLUG}/content.js`, { session: learner.session })).text).QADEMY_SITE;
  assert.equal(site.best[quiz.pageId], 100);
});

tc('API-QZM-03', async () => {
  const [, quiz] = quizzes;
  const before = await prisma.quizAttempt.count({ where: { userId: other.user.id } });
  // A score from the browser is refused: it no longer completes a quiz.
  const sent = await post('progress', { pageId: quiz.pageId, scorePct: 100 }, other);
  assert.deepEqual([sent.status, sent.body.code], [400, 'QUIZ_MARKED_ON_SERVER']);
  await start(quiz.pageId, other);
  const right = rightAnswers(quiz.questions);
  const n = quiz.questions.length;
  const choice = quiz.questions.findIndex((q) => !q.typed);
  const bad = (i, a) => right.map((x, k) => (k === i ? a : x));
  const cases = [
    ['signed out', null, quiz.pageId, right, 401, 'NOT_SIGNED_IN'],
    ['not enrolled', outsider, quiz.pageId, right, 403, 'NOT_ENROLLED'],
    ['no such page', other, 'no-such-page', right, 404, 'PAGE_NOT_FOUND'],
    ['a lesson, not a quiz', other, (await prisma.lecture.findFirstOrThrow({ where: { section: { courseId: course.id }, quiz: null }, select: { sourceKey: true } })).sourceKey.split('/')[1], [], 400, 'NOT_A_QUIZ'],
    ['too few answers', other, quiz.pageId, right.slice(1), 409, 'QUIZ_CHANGED'],
    ['too many answers', other, quiz.pageId, [...right, [0]], 409, 'QUIZ_CHANGED'],
    ['not a list', other, quiz.pageId, 'all right', 400, undefined],
    ['an option that is not there', other, quiz.pageId, bad(choice, [quiz.questions[choice].options.length]), 400, 'INVALID_ANSWERS'],
    ['an option twice', other, quiz.pageId, bad(choice, [0, 0]), 400, 'INVALID_ANSWERS'],
    ['text for a choice', other, quiz.pageId, bad(choice, ['A']), 400, 'INVALID_ANSWERS'],
  ];
  const typed = quiz.questions.findIndex((q) => q.typed);
  if (typed >= 0) {
    cases.push(['a typed answer too long', other, quiz.pageId, bad(typed, ['x'.repeat(QUIZ_LIMITS.typedMax + 1)]), 400, 'INVALID_ANSWERS']);
    cases.push(['two typed answers', other, quiz.pageId, bad(typed, ['a', 'b']), 400, 'INVALID_ANSWERS']);
  }
  for (const [what, who, pageId, answers, status, code] of cases) {
    const res = await post('quiz/submit', { pageId, answers }, who);
    assert.equal(res.status, status, `${what}: ${JSON.stringify(res.body)}`);
    if (code) assert.equal(res.body.code, code, what);
  }
  assert.equal(n, right.length);
  assert.equal((await start('no-such-page', other)).status, 404);
  assert.equal((await start(quiz.pageId, outsider)).status, 403);
  assert.equal(await prisma.quizAttempt.count({ where: { userId: other.user.id } }), before, 'nothing was recorded');
  assert.equal(await completed(other, quiz), false);
});

tc('API-QZM-04', async () => {
  const [, quiz] = quizzes;
  const key = async () => prisma.quizStart.findFirst({ where: { userId: other.user.id, quiz: { lecture: { sourceKey: `${SLUG}/${quiz.pageId}` } } } });
  // Starting a try: the server counts the time limit from now.
  const started = await start(quiz.pageId, other);
  assert.equal(started.status, 200);
  assert.equal(Date.parse(started.body.endsAt) - Date.parse(started.body.startedAt), quiz.minutes * 60_000);
  assert.ok(await key(), 'the start is kept');

  // Too late: the time limit and its grace are over, so the try scores 0 but is still marked for the review.
  await prisma.quizStart.updateMany({ where: { userId: other.user.id }, data: { startedAt: new Date(Date.now() - (quiz.minutes * 60 + QUIZ_LIMITS.graceSeconds + 5) * 1000) } });
  const late = await submit(quiz.pageId, rightAnswers(quiz.questions), other);
  assert.deepEqual([late.status, late.body.late, late.body.scorePct, late.body.passed, late.body.correct], [200, true, 0, false, quiz.questions.length]);
  assert.equal(late.body.questions.length, quiz.questions.length, 'the review still has the answers');
  assert.equal(await key(), null, 'the start is used up');

  // No try started: the time can't be counted, so the try scores 0.
  const unstarted = await submit(quiz.pageId, rightAnswers(quiz.questions), other);
  assert.deepEqual([unstarted.body.late, unstarted.body.scorePct], [true, 0]);
  assert.equal(await completed(other, quiz), false);

  // Within the time, just after it runs out (the grace lets the player's own submit at 0:00 arrive): it counts.
  await start(quiz.pageId, other);
  await prisma.quizStart.updateMany({ where: { userId: other.user.id }, data: { startedAt: new Date(Date.now() - (quiz.minutes * 60 + QUIZ_LIMITS.graceSeconds - 10) * 1000) } });
  const onTime = await submit(quiz.pageId, rightAnswers(quiz.questions), other);
  assert.deepEqual([onTime.body.late, onTime.body.scorePct, onTime.body.passed, onTime.body.pageCompleted], [false, 100, true, true]);
  assert.deepEqual((await attempts(other, quiz)).map((a) => [a.scorePct, a.answers.late]), [[0, true], [0, true], [100, false]]);
});

tc('UI-96', async () => {
  const quiz = quizzes[quizzes.length - 1];
  const j = await journey('UI-96', { session: learner.session });
  try {
    const { page } = j;
    await j.go(`/learn/${SLUG}?page=${quiz.pageId}`);
    const frame = await playerFrame(page);
    await frame.locator('#q-start').waitFor();
    const hidden = await frame.evaluate((id) => {
      const p = window.QADEMY.modules.flatMap((m) => m.sections.flatMap((s) => s.pages)).find((x) => x.id === id);
      return p.quiz.questions.every((q) => !q.explain && q.answer.every((n) => n === -1));
    }, quiz.pageId);
    assert.equal(hidden, true, 'the player has the questions without their answers');
    await j.step(`Open ${quiz.title}: the player has the questions, but not their answers`);

    // One wrong answer: the server marks it.
    const answers = rightAnswers(quiz.questions);
    answers[0] = wrongAnswers(quiz.questions)[0];
    await takeQuiz(frame, answers, { step: () => j.step('Start: the time limit is counted on the server from now; answer each question') });
    const n = quiz.questions.length, pct = Math.round((100 * (n - 1)) / n);
    const splash = frame.locator('.quiz-splash');
    await splash.getByText(`${n - 1} of ${n} correct`).waitFor();
    assert.match(await splash.innerText(), new RegExp(`${pct}%`));
    await j.step(`Submit: the server marks the answers, ${n - 1} of ${n} correct (${pct}%)`);
    const [tried] = await attempts(learner, quiz);
    assert.deepEqual([tried.scorePct, tried.answers.source], [pct, 'server'], 'the server’s score is recorded');

    // The review shows the right answers and explanations the server sent back.
    await frame.locator('#q-review').click();
    await frame.locator('.qdot.no').first().waitFor();
    assert.equal(await frame.locator('.qdot.no').count(), 1, 'one answer is wrong');
    assert.equal(await frame.locator('.qdot.ok').count(), n - 1);
    if (quiz.questions[0].explain) await frame.locator('.explain').waitFor();
    assert.ok((await frame.locator('.opt.correct, .typed.correct, .typed.wrong').count()) > 0, 'the right answer is shown');
    await j.step('Review answers: the right answer and its explanation, sent by the server once the answers were marked');

    await frame.locator('.qdot').last().click();
    await frame.locator('#q-next', { hasText: 'Back to result' }).click();
    await takeQuiz(frame, rightAnswers(quiz.questions)); // Try again
    await frame.locator('.quiz-splash').getByText('Passed').waitFor();
    await j.step('Try again with every answer right: Passed, and the page is ticked in the contents list');
    assert.equal(await completed(learner, quiz), true);
    await frame.locator(`.toc-page[data-id="${quiz.pageId}"] .tick`, { hasText: '✓' }).waitFor();
    assert.match(await frame.locator('.quiz-splash').innerText(), /100%/);
  } finally {
    await j.close();
  }
});
