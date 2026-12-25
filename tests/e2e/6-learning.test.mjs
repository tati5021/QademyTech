import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { formatDuration, SESSION_COOKIE } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { WEB, api, assertStackUp, cleanUp, createAccount, makeFree, page, prisma } from './helpers.mjs';
import { quizzesOf, rightAnswers, wrongAnswers } from './quiz.mjs';

// Every catalog course has a price, so these two are made free while this file runs.
const FREE = 'c-essentials-1';
const FREE_2 = 'c-essentials-2';
let restorePrices;
const PAID = 'python-essentials-1';

let learner; // test account, enrolled in FREE during these tests
let pages = {}; // slug -> [{ pageId, type, isFreePreview }] in syllabus order

before(async () => {
  await assertStackUp();
  restorePrices = await makeFree([FREE, FREE_2]);
  for (const slug of [FREE, FREE_2, PAID]) {
    const { status, body } = await api('GET', `/catalog/courses/${slug}`);
    assert.equal(status, 200, `${slug} is in the catalog: run npm run import:courses -w @qademy/db first`);
    pages[slug] = body.sections.flatMap((s) => s.lectures);
  }
  learner = await createAccount('lrn');
});
after(async () => {
  await restorePrices?.();
  await cleanUp(); // also removes the test accounts' enrolments and progress, and fixes the learner counts
  await prisma.$disconnect();
});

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
  return { status: res.status, headers: res.headers, text, body: json };
}

/** Run a content.js and return what it sets on window. */
function runContent(js) {
  const w = {};
  new Function('window', js)(w);
  return w;
}
const allPages = (Q) => Q.modules.flatMap((m) => m.sections.flatMap((s) => s.pages));
/** POST progress through the web app; session defaults to the test learner's, null sends none. */
const progress = (slug, body, session = learner.session) => viaWeb('POST', `/learn-player/${slug}/progress`, { session: session ?? undefined, body });
const userId = () => prisma.user.findUniqueOrThrow({ where: { email: learner.email } }).then((u) => u.id);
const textOf = (html) => html.replace(/<!--[\s\S]*?-->/g, '').replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');

// ------------------------------------------------------------------------------------------------ guests and previews

tc('API-LRN-01', async () => {
  for (const [slug, free] of [[FREE, true], [PAID, false]]) {
    const { status, body } = await api('GET', `/learning/courses/${slug}/state`);
    assert.equal(status, 200);
    assert.equal(body.signedIn, false);
    assert.equal(body.enrolled, false);
    assert.equal(body.free, free);
    assert.deepEqual(body.previewPageIds, pages[slug].slice(0, 5).map((l) => l.pageId));
    assert.equal(body.resumePageId, pages[slug][0].pageId);
    assert.deepEqual(body.completedPageIds, []);
  }
});

tc('API-LRN-02', async () => {
  const res = await viaWeb('GET', `/learn-player/${PAID}/content.js`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('cache-control') ?? '', /no-store/);
  const { QADEMY, QADEMY_SITE } = runContent(res.text);
  const list = allPages(QADEMY);
  assert.equal(list.length, pages[PAID].length, 'every page is listed');
  const titles = new Map(pages[PAID].map((l) => [l.pageId, l.title]));
  const preview = new Set(pages[PAID].filter((l) => l.isFreePreview).map((l) => l.pageId));
  assert.equal(preview.size, 5);
  for (const p of list) {
    if (preview.has(p.id)) {
      assert.ok(!QADEMY_SITE.locked.includes(p.id), `${p.id} is open`);
      assert.doesNotMatch(p.html, /part of the full course/);
      continue;
    }
    assert.ok(QADEMY_SITE.locked.includes(p.id), `${p.id} is listed as locked`);
    assert.equal(p.title, titles.get(p.id), `${p.id} keeps its title, with no emoji`);
    for (const key of ['code', 'solution', 'hint', 'quiz', 'lab', 'files', 'file', 'type']) assert.equal(p[key], undefined, `${p.id} has no ${key}`);
    assert.match(p.html, /part of the full course/);
  }
  assert.equal(QADEMY_SITE.enrolled, false);
});

tc('API-LRN-03', async () => {
  const index = await viaWeb('GET', `/learn-player/${FREE}/index.html`);
  assert.equal(index.status, 200);
  assert.match(index.text, /<script src="content\.js"><\/script>/);
  // The sealed runner for lesson code (NFR-004) comes before the player that uses it.
  assert.match(index.text, /<script src="qademy-site\.js"><\/script>\s*<script src="qademy-sealed\.js"><\/script>\s*<script src="js\/player\.js">/);
  assert.doesNotMatch(index.text, /access-gate\.js|learning-record\.js|dashboard-return\.js|src="content\//);
  assert.match(index.headers.get('content-security-policy') ?? '', /frame-ancestors 'self'/);
  assert.equal(index.headers.get('x-frame-options'), 'SAMEORIGIN');

  assert.equal((await viaWeb('GET', `/learn-player/${FREE}/css/qademy.css`)).status, 200);
  for (const path of ['js/access-gate.js', 'content/module1.js', 'js%2F..%2F..%2FREADME.md', 'README.md', 'tools/verify.js']) {
    assert.equal((await viaWeb('GET', `/learn-player/${FREE}/${path}`)).status, 404, path);
  }
  assert.equal((await viaWeb('GET', '/learn-player/no-such-course/index.html')).status, 404);
});

// ------------------------------------------------------------------------------------------------ enrolment

tc('API-LRN-04', async () => {
  const before = (await prisma.course.findUniqueOrThrow({ where: { slug: FREE } })).enrollmentCount;
  for (let i = 0; i < 2; i++) {
    const { status, body } = await api('POST', '/learning/enrollments', { session: learner.session, body: { slug: FREE } });
    assert.equal(status, 200);
    assert.equal(body.enrolled, true);
    assert.equal(body.signedIn, true);
  }
  const course = await prisma.course.findUniqueOrThrow({ where: { slug: FREE } });
  assert.equal(course.enrollmentCount, before + 1);
  assert.equal(await prisma.enrollment.count({ where: { courseId: course.id, userId: await userId() } }), 1);
});

tc('API-LRN-05', async () => {
  const cases = [
    [{ slug: FREE }, undefined, 401, 'NOT_SIGNED_IN'],
    [{ slug: 'no-such-course' }, learner.session, 404, 'COURSE_NOT_FOUND'],
    [{ slug: PAID }, learner.session, 402, 'PAYMENT_REQUIRED'],
    [{ slug: '../Bad Slug' }, learner.session, 400, undefined],
  ];
  for (const [body, session, status, code] of cases) {
    const res = await api('POST', '/learning/enrollments', { session, body });
    assert.equal(res.status, status, JSON.stringify(body));
    if (code) assert.equal(res.body.code, code);
  }
  const paid = await prisma.course.findUniqueOrThrow({ where: { slug: PAID } });
  assert.equal(await prisma.enrollment.count({ where: { courseId: paid.id, userId: await userId() } }), 0);
});

// ------------------------------------------------------------------------------------------------ progress

tc('API-LRN-06', async () => {
  const lessons = pages[FREE].filter((l) => l.type === 'ARTICLE').slice(0, 2);
  let last;
  for (const l of lessons) {
    last = await progress(FREE, { pageId: l.pageId });
    assert.equal(last.status, 200);
    assert.equal(last.body.pageCompleted, true);
  }
  assert.equal(last.body.progressPct, Math.round((100 * 2) / pages[FREE].length));
  const { body: state } = await api('GET', `/learning/courses/${FREE}/state`, { session: learner.session });
  assert.deepEqual(state.completedPageIds.sort(), lessons.map((l) => l.pageId).sort());
  assert.equal(state.resumePageId, lessons[1].pageId);
});

tc('API-LRN-07', async () => {
  const quizPage = pages[FREE].find((l) => l.type === 'QUIZ');
  const lecture = await prisma.lecture.findUniqueOrThrow({ where: { sourceKey: `${FREE}/${quizPage.pageId}` }, include: { quiz: true } });
  const pass = lecture.quiz.passPct;

  const viewed = await progress(FREE, { pageId: quizPage.pageId });
  assert.equal(viewed.body.pageCompleted, false, 'opening a quiz does not complete it');
  const byHand = await progress(FREE, { pageId: quizPage.pageId, complete: true });
  assert.deepEqual([byHand.status, byHand.body.code], [400, 'QUIZ_NOT_PASSED'], 'a quiz cannot be marked complete by hand');
  const sent = await progress(FREE, { pageId: quizPage.pageId, scorePct: 100 });
  assert.deepEqual([sent.status, sent.body.code], [400, 'QUIZ_MARKED_ON_SERVER'], 'a score from the browser is refused');

  // Quizzes are marked on the server (FR-LRN-007): a try with every answer wrong, then one with every answer right.
  const quiz = (await quizzesOf(FREE)).find((q) => q.pageId === quizPage.pageId);
  const hand = async (answers) => {
    await viaWeb('POST', `/learn-player/${FREE}/quiz/start`, { session: learner.session, body: { pageId: quiz.pageId } });
    return viaWeb('POST', `/learn-player/${FREE}/quiz/submit`, { session: learner.session, body: { pageId: quiz.pageId, answers } });
  };
  const failed = await hand(wrongAnswers(quiz.questions));
  assert.equal(failed.body.pageCompleted, false, 'a failing score does not complete it');
  const passed = await hand(rightAnswers(quiz.questions));
  assert.equal(passed.body.scorePct, 100);
  assert.ok(passed.body.scorePct >= pass);
  assert.equal(passed.body.pageCompleted, true, 'the pass mark completes it');

  const attempts = await prisma.quizAttempt.findMany({ where: { quizId: lecture.quiz.id, userId: await userId() }, orderBy: { createdAt: 'asc' } });
  assert.deepEqual(attempts.map((a) => a.scorePct), [0, 100]);
});

tc('API-LRN-08', async () => {
  const id = await userId();
  const before = await prisma.lectureProgress.count({ where: { userId: id } });
  const cpp = (await api('GET', '/catalog/courses/cpp-essentials-1')).body.sections[0].lectures[0].pageId;
  const cases = [
    [FREE, { pageId: pages[FREE][2].pageId }, null, 401, 'NOT_SIGNED_IN'],
    ['cpp-essentials-1', { pageId: cpp }, learner.session, 403, 'NOT_ENROLLED'],
    [FREE, { pageId: 'no-such-page' }, learner.session, 404, 'PAGE_NOT_FOUND'],
    [FREE, { pageId: pages[PAID][1].pageId }, learner.session, 404, 'PAGE_NOT_FOUND'],
    [FREE, { pageId: pages[FREE][2].pageId, scorePct: 101 }, learner.session, 400, undefined],
  ];
  for (const [slug, body, session, status, code] of cases) {
    const res = await progress(slug, body, session);
    assert.equal(res.status, status, `${slug} ${JSON.stringify(body)}`);
    if (code) assert.equal(res.body.code, code);
  }
  assert.equal(await prisma.lectureProgress.count({ where: { userId: id } }), before, 'nothing was recorded');
});

tc('API-LRN-09', async () => {
  const res = await viaWeb('GET', `/learn-player/${FREE}/content.js`, { session: learner.session });
  const { QADEMY, QADEMY_SITE } = runContent(res.text);
  assert.equal(QADEMY_SITE.enrolled, true);
  assert.deepEqual(QADEMY_SITE.locked, []);
  assert.ok(allPages(QADEMY).every((p) => !/part of the full course/.test(p.html ?? '')), 'no page is a locked notice');
  assert.ok(allPages(QADEMY).some((p) => p.code !== undefined), 'code is included');
  assert.equal(QADEMY_SITE.completed.length, 3); // two lessons and the passed quiz
  assert.equal(QADEMY_SITE.resume, pages[FREE].find((l) => l.type === 'QUIZ').pageId);
});

tc('API-LRN-13', async () => {
  const { sections } = (await api('GET', `/catalog/courses/${FREE}`)).body;
  for (const session of [learner.session, null]) {
    const { QADEMY, QADEMY_SITE } = runContent((await viaWeb('GET', `/learn-player/${FREE}/content.js`, { session: session ?? undefined })).text);
    const { times } = QADEMY_SITE;
    assert.deepEqual(Object.keys(times.pages), allPages(QADEMY).map((p) => p.id), 'every page, locked ones too');
    for (const l of sections.flatMap((s) => s.lectures)) assert.equal(times.pages[l.pageId], formatDuration(l.durationSeconds), l.pageId);
    assert.deepEqual(times.modules.map((m) => m.time), sections.map((s) => formatDuration(s.durationSeconds)), 'module totals as on the course page');
    assert.deepEqual(times.modules.map((m) => m.lessons.length), QADEMY.modules.map((m) => m.sections.length));
    assert.ok(times.modules.every((m) => m.lessons.every((t) => /^(\d+ h)?( ?\d+ min)?$/.test(t) && t)));
  }
});

tc('API-LRN-10', async () => {
  await api('POST', '/learning/enrollments', { session: learner.session, body: { slug: FREE_2 } });
  const id = await userId();
  const lectures = await prisma.lecture.findMany({
    where: { section: { course: { slug: FREE_2 } } },
    orderBy: [{ section: { position: 'asc' } }, { position: 'asc' }],
    select: { id: true, sourceKey: true, type: true },
  });
  const lastLesson = lectures.filter((l) => l.type === 'ARTICLE').at(-1);
  await prisma.lectureProgress.createMany({
    data: lectures.filter((l) => l.id !== lastLesson.id).map((l) => ({ userId: id, lectureId: l.id, completedAt: new Date() })),
  });
  const res = await progress(FREE_2, { pageId: lastLesson.sourceKey.slice(FREE_2.length + 1) });
  assert.equal(res.status, 200);
  assert.equal(res.body.progressPct, 100);
  assert.ok(res.body.completedAt);
  const enrolment = await prisma.enrollment.findFirstOrThrow({ where: { userId: id, course: { slug: FREE_2 } } });
  assert.ok(enrolment.completedAt);
  assert.equal(enrolment.progressPct, 100);
});

tc('API-LRN-11', async () => {
  const { status, body } = await api('GET', '/learning/my-courses', { session: learner.session });
  assert.equal(status, 200);
  const c = body.find((x) => x.slug === FREE);
  assert.ok(c, 'the free course is listed');
  assert.equal(c.pagesTotal, pages[FREE].length);
  assert.equal(c.pagesCompleted, 3);
  assert.equal(c.progressPct, Math.round((100 * 3) / pages[FREE].length));
  assert.equal(c.resumePageId, pages[FREE].find((l) => l.type === 'QUIZ').pageId);
  assert.ok(body.find((x) => x.slug === FREE_2)?.completedAt, 'the completed course is listed as completed');
  assert.equal((await api('GET', '/learning/my-courses')).status, 401);
});

// ------------------------------------------------------------------------------------------------ web pages

tc('WEB-13', async () => {
  const free = await page(`/courses/${FREE}`);
  assert.ok(textOf(free.html).includes('Log in to enrol for free'));
  assert.ok(free.html.includes(`href="/login?next=${encodeURIComponent(`/courses/${FREE}`)}"`));
  const paid = await page(`/courses/${PAID}`);
  assert.ok(textOf(paid.html).includes('Log in to buy for ₹750'), 'paid: log in to buy');
  assert.ok(paid.html.includes(`href="/login?next=${encodeURIComponent(`/courses/${PAID}`)}"`));
  for (const [slug, html] of [[FREE, free.html], [PAID, paid.html]]) {
    assert.ok(textOf(html).includes('Preview the course'));
    const links = [...new Set([...html.matchAll(new RegExp(`href="/learn/${slug}\\?page=([A-Za-z0-9_-]+)"`, 'g'))].map((m) => m[1]))];
    assert.deepEqual(links, pages[slug].slice(0, 5).map((l) => l.pageId), `${slug} preview links`);
  }
});

tc('WEB-14', async () => {
  const course = await page(`/courses/${FREE}`, { session: learner.session });
  const text = textOf(course.html);
  assert.ok(text.includes('Continue learning'));
  assert.match(text, /\d+% complete/);
  const mine = await page('/my-learning', { session: learner.session });
  assert.equal(mine.status, 200);
  const resume = pages[FREE].find((l) => l.type === 'QUIZ').pageId;
  assert.ok(mine.html.includes(`href="/learn/${FREE}?page=${resume}"`), 'Continue opens the last page');
  assert.ok(textOf(mine.html).includes('C Essentials 1'));
});

tc('WEB-15', async () => {
  const plain = await page(`/learn/${FREE}`);
  assert.equal(plain.status, 200);
  assert.ok(plain.html.includes(`src="/learn-player/${FREE}/index.html"`));
  assert.ok(textOf(plain.html).includes('C Essentials 1'));
  const asked = pages[FREE][3].pageId;
  assert.ok((await page(`/learn/${FREE}?page=${asked}`)).html.includes(`src="/learn-player/${FREE}/index.html#${asked}"`));
  assert.ok((await page(`/learn/${FREE}?page=${encodeURIComponent('<x>')}`)).html.includes(`src="/learn-player/${FREE}/index.html"`));
  assert.equal((await page('/learn/no-such-course')).status, 404);
});

tc('WEB-16', async () => {
  const next = encodeURIComponent(`/courses/${FREE}`);
  assert.ok((await page(`/login?next=${next}`)).html.includes(`href="/signup?next=${next}"`));
  assert.ok((await page(`/signup?next=${next}`)).html.includes(`href="/login?next=${next}"`));
  const evil = (await page(`/login?next=${encodeURIComponent('//evil.example')}`)).html;
  assert.ok(evil.includes('href="/signup"'));
  assert.doesNotMatch(evil, /href="[^"]*evil\.example/, 'no link leads to the other site');
});

// ------------------------------------------------------------------------------------------------ brand

tc('API-LRN-12', async () => {
  const { readFileSync } = await import('node:fs');
  const brand = (rel) => readFileSync(new URL(`../../packages/brand/${rel}`, import.meta.url));
  const base = `/learn-player/${FREE}`;

  const index = (await viaWeb('GET', `${base}/index.html`)).text;
  assert.match(index, /href="css\/qademy\.css">\s*<link rel="stylesheet" href="_brand\/fonts\.css">\s*<link rel="stylesheet" href="qademy-brand\.css">/);
  assert.doesNotMatch(index, /Qademy\.tech/);

  const css = await viaWeb('GET', `${base}/qademy-brand.css`);
  assert.equal(css.status, 200);
  assert.match(css.headers.get('content-type'), /text\/css/);
  assert.match(css.text, /--teal-600:\s*#0d6b63;/i);
  assert.match(css.text, /\[data-theme="classic"\][^{]*\{[^}]*--brand: var\(--teal-600\);[^}]*--brand-dark: var\(--gray-900\);/);

  for (const [path, file] of [['img/logo.svg', 'logos/qademy-logo.svg'], ['img/logo-dark.svg', 'logos/qademy-logo-reversed.svg'], ['img/favicon.svg', 'logos/qademy-mark.svg']]) {
    assert.equal((await viaWeb('GET', `${base}/${path}`)).text, brand(file).toString('utf8'), path);
  }
  const watermark = (await viaWeb('GET', `${base}/img/watermark.svg`)).text;
  assert.match(watermark, /fill="#0D6B63"/, 'the watermark is drawn from the brand logo');
  assert.doesNotMatch(watermark, /qademy\.tech/i);

  const font = await fetch(`${WEB}${base}/_brand/fonts/Inter-Variable.woff2`);
  assert.equal(font.status, 200);
  assert.equal(font.headers.get('content-type'), 'font/woff2');
  for (const path of ['_brand/tokens.json', '_brand/fonts/Nope.woff2', '_brand/README.md']) {
    assert.equal((await viaWeb('GET', `${base}/${path}`)).status, 404, path);
  }
});
