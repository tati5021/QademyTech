/**
 * Course titles and descriptions in other languages (FR-ADV-008) (API-CTR-01, UI-166).
 *
 * The seeded test instructor publishes a course (tb-ctr-course) with its details in Hindi; the seeded moderator approves
 * it. Everything is deleted afterwards.
 */
import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { SESSION_COOKIE } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { ALL_OK, api, assertStackUp, cleanUp, createAccount, login, prisma, WEB } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const SLUG = 'tb-ctr-course';
const TITLE = 'TB Translated Course';
const HINDI = { title: 'टीबी अनुवादित कोर्स', subtitle: 'जाँच के लिए बना कोर्स।', description: 'यह कोर्स जाँच के लिए बना है, ताकि इसका हिन्दी विवरण देखा जा सके।', outcomes: ['हिन्दी शीर्षक देखना'], requirements: [] };
const s = {};
const ids = {};
const inHindi = { cookies: { qademy_language: 'hi' } };

const details = (over = {}) => ({
  slug: SLUG, title: TITLE, subtitle: 'A course made by the tests.', description: 'A course made by the tests, to see its title in Hindi.',
  level: 'BEGINNER', outcomes: ['See a title in Hindi'], requirements: ['A browser'], priceMinor: 0, codeLanguage: 'NONE', previewPages: 1, categoryId: null, language: 'en', ...over,
});
const content = { modules: [{ id: 'tbctrmodule1', title: 'Module 1', lessons: [{ id: 'tbctrlesson1', title: 'Lesson 1', pages: [{ id: 'tbctrpage001', title: 'Welcome', kind: 'text', markdown: 'Hello.' }] }] }] };
const call = (who, method, path, body) => api(method, path, { session: s[who], body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-ctr' } }, select: { id: true } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: drafts.map((d) => d.id) } } });
  const courses = await prisma.course.findMany({ where: { slug: { startsWith: 'tb-ctr' } }, select: { id: true } });
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...courses, ...drafts].map((c) => c.id) } } });
  await prisma.enrollment.deleteMany({ where: { courseId: { in: courses.map((c) => c.id) } } });
  await prisma.course.deleteMany({ where: { id: { in: courses.map((c) => c.id) } } });
  await prisma.notification.deleteMany({ where: { link: { contains: 'tb-ctr' } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-ctr' }, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-ctr' } } });
  if (COURSES_DIR) rmSync(join(COURSES_DIR, 'tb-ctr-topic'), { recursive: true, force: true });
  if (PREVIEWS_DIR && existsSync(PREVIEWS_DIR)) for (const { id } of drafts) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
}

before(async () => {
  await assertStackUp();
  await removeTestData();
  for (const [who, email, password] of [['teacher', TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password], ['mod', TEST_MODERATOR.email, TEST_MODERATOR.password]]) {
    const res = await login(email, password);
    assert.equal(res.status, 200, `log in as ${email}`);
    s[who] = res.session.value;
  }
  const top = await prisma.category.create({ data: { name: 'Tb Ctr Topic', slug: 'tb-ctr-topic' } });
  ids.sub = (await prisma.category.create({ data: { name: 'Tb Ctr Courses', slug: 'tb-ctr-courses', parentId: top.id } })).id;
  ids.draft = (await ok('teacher', 'POST', '/studio/drafts', { title: TITLE })).id;
  await ok('teacher', 'PUT', `/studio/drafts/${ids.draft}`, { details: details(), content });
});

after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeTestData();
  await cleanUp();
  await prisma.$disconnect();
});

const save = (translations) => call('teacher', 'PUT', `/studio/drafts/${ids.draft}`, { details: details(translations === undefined ? {} : { translations }), content });

tc('UI-166', async () => {
  const j = await journey('UI-166', { session: s.teacher });
  const { page: p } = j;
  p.setDefaultTimeout(8000);
  try {
    await j.go(`/instructor/courses/${ids.draft}`);
    const open = p.getByRole('button', { name: 'Show', exact: true }).first();
    if (await open.isVisible()) await open.click();
    const section = p.getByRole('group', { name: 'Title and description in other languages (optional)' });
    await section.getByText('Details in हिन्दी').click();
    await section.getByLabel('Subtitle').fill(HINDI.subtitle);
    await p.getByText('Details in हिन्दी: give the title too, or clear the rest.').waitFor({ state: 'attached' });
    await section.getByLabel('Course title').fill(HINDI.title);
    await section.getByLabel('Description').fill(HINDI.description);
    await section.getByLabel('What learners will be able to do').fill(`${HINDI.outcomes[0]}\n\n`);
    await p.getByText('All changes saved').waitFor();
    await section.scrollIntoViewIfNeeded();
    await j.step('The course’s title and description in Hindi, in the course builder');
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await p.reload({ waitUntil: 'load' });
    await settle(p);
    const stored = await prisma.courseDraft.findUnique({ where: { id: ids.draft }, select: { translations: true } });
    assert.deepEqual(stored.translations, { hi: HINDI });
  } finally {
    await j.close();
  }
});

tc('API-CTR-01', async () => {
  for (const bad of [{ xx: HINDI }, { hi: 'text' }, { hi: { ...HINDI, title: 'x'.repeat(121) } }, { hi: { ...HINDI, outcomes: [1] } }]) assert.equal((await save(bad)).status, 400, JSON.stringify(bad).slice(0, 60));
  assert.equal((await save({ hi: { ...HINDI, title: '' } })).status, 200, 'saved while it is being written');
  const early = await call('teacher', 'POST', `/studio/drafts/${ids.draft}/submit`);
  assert.equal(early.status, 400);
  assert.deepEqual(early.body.problems, ['Details in हिन्दी: give the title too, or clear the rest.']);
  assert.equal((await save({ hi: HINDI })).status, 200);
  assert.equal((await save()).status, 200);
  assert.deepEqual((await ok('teacher', 'GET', `/studio/drafts/${ids.draft}`)).translations, { hi: HINDI }, 'left out of a save: unchanged');
  await ok('teacher', 'POST', `/studio/drafts/${ids.draft}/submit`);
  assert.deepEqual((await ok('mod', 'GET', `/studio/drafts/${ids.draft}`)).translations, { hi: HINDI }, 'the reviewer sees them');
  await ok('mod', 'POST', `/admin/review/drafts/${ids.draft}/approve`, { checklist: ALL_OK, categoryId: ids.sub });

  const hindi = (await api('GET', `/catalog/courses/${SLUG}`, inHindi)).body;
  for (const key of ['title', 'subtitle', 'description', 'outcomes']) assert.deepEqual(hindi[key], HINDI[key], key);
  assert.deepEqual(hindi.requirements, ['A browser'], 'not translated: in the course’s own language');
  assert.equal((await api('GET', `/catalog/courses/${SLUG}`)).body.title, TITLE, 'English is unchanged');
  const listed = async (q, options) => (await api('GET', `/catalog/courses?q=${encodeURIComponent(q)}`, options)).body.courses.find((c) => c.slug === SLUG)?.title;
  assert.equal(await listed('अनुवादित', inHindi), HINDI.title, 'found by its Hindi title');
  assert.equal(await listed('TB Translated', inHindi), HINDI.title, 'and by its own');
  const learner = await createAccount('ctr');
  assert.ok((await api('POST', '/learning/enrollments', { session: learner.session, body: { slug: SLUG } })).status < 300);
  const mine = JSON.stringify((await api('GET', '/learning/my-courses', { ...inHindi, session: learner.session })).body);
  assert.ok(mine.includes(HINDI.title) && !mine.includes(TITLE), 'My learning');
  const taught = JSON.stringify((await api('GET', '/studio/courses', { ...inHindi, session: s.teacher })).body);
  assert.ok(taught.includes(TITLE) && !taught.includes(HINDI.title), 'the instructor works with the course’s own title');

  const edit = await ok('teacher', 'POST', `/studio/courses/${SLUG}/edit`);
  assert.deepEqual(edit.translations, { hi: HINDI }, 'a new change starts from them');
  await ok('teacher', 'PUT', `/studio/drafts/${edit.id}`, { details: details({ translations: { hi: { ...HINDI, title: 'नया शीर्षक' } } }), content });
  const compared = await ok('teacher', 'GET', `/studio/courses/${SLUG}/versions/compare`);
  assert.ok(JSON.stringify(compared).includes('Details in हिन्दी'), 'shown when versions are compared');
  assert.equal((await api('GET', `/catalog/courses/${SLUG}`, inHindi)).body.title, HINDI.title, 'readers see the change once it is approved');

  const j = await journey('API-CTR-01');
  try {
    await j.context.addCookies([{ name: 'qademy_language', value: 'hi', url: WEB }]);
    await j.go(`/courses/${SLUG}`);
    await j.page.getByRole('heading', { name: HINDI.title, level: 1 }).waitFor();
    await j.step('The course page in Hindi', { fullPage: true });
    // An enrolled learner's progress is drawn over by the site as well: in Hindi, and once, not for ever.
    await j.context.addCookies([{ name: SESSION_COOKIE, value: encodeURIComponent(learner.session), url: WEB }]);
    await j.go(`/learn/${SLUG}`);
    const player = j.page.frames().find((f) => f.url().includes('/learn-player/'));
    await player.waitForFunction(() => /^कोर्स · \d+%$/.test(document.getElementById('course-label')?.textContent ?? ''));
    const changes = await player.evaluate(() => new Promise((done) => {
      let n = 0;
      const seen = new MutationObserver((r) => (n += r.length));
      seen.observe(document.body, { subtree: true, childList: true, characterData: true });
      setTimeout(() => (seen.disconnect(), done(n)), 1000);
    }));
    assert.ok(changes < 20, `${changes} changes in a second with nothing happening`);
    await j.step('A lesson in Hindi, for an enrolled learner');
  } finally {
    await j.close();
  }
});

tc('UI-167', async () => {
  // Titles and words of the course that are also words of the player: they stay as the instructor wrote them.
  const page = { id: 'tbctrplay001', title: 'Output', kind: 'lab', file: 'main', code: '# Run\nprint("Correct")\n', solution: 'print("Correct")\n', checks: [{ name: 'Output', expected: 'Correct' }], markdown: 'Run\n\n```js\nconsole.log("Copy");\n```\n' };
  const quiz = { id: 'tbctrplay002', title: 'Next', kind: 'quiz', markdown: '', quiz: { kind: 'Quiz', minutes: 5, pass: 60, intro: 'Submit', questions: [{ type: 'choice', q: 'Correct', options: ['Run', 'Copy'], answer: [0], explain: 'Passed' }, { type: 'choice', q: 'Hide', options: ['Show', 'Lab'], answer: [1], explain: '' }] } };
  const { id } = await ok('teacher', 'POST', '/studio/drafts', { title: 'TB Translated Player' });
  await ok('teacher', 'PUT', `/studio/drafts/${id}`, {
    details: details({ slug: 'tb-ctr-player', title: 'TB Translated Player', codeLanguage: 'PYTHON' }),
    content: { modules: [{ id: 'tbctrplaymod', title: 'Module', lessons: [{ id: 'tbctrplayles', title: 'Lab', pages: [page, quiz] }] }] },
  });
  const j = await journey('UI-167', { session: s.teacher });
  const { page: p } = j;
  p.setDefaultTimeout(10_000);
  const address = `${WEB}/course-preview/${id}/index.html`;
  const text = async (selector) => (await p.locator(selector).first().innerText()).trim();
  /** The words in Latin letters that are left in the player's own parts, without the course's. */
  const english = () => p.evaluate(() => {
    const course = 'nav[aria-label="आप यहाँ हैं"], #toc span:not(.tag, .toc-time), .toc-module > button, .toc-section > button, #mod-label, #top-title, .kicker, #lesson h1, #lesson > p, pre, code, textarea, .qc-item > b, .qc-text, .file-name, .quiz-top b, .quiz-splash h1, .quiz-splash p, .quiz-q, .opt span:not(.verdict), .explain, script, style, .nm, small, .tryit-lang, .tryit-code';
    const out = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const el = walk.currentNode.parentElement;
      if (/[A-Za-z]{3}/.test(walk.currentNode.data) && !el.closest(course) && el.getClientRects().length) out.push(walk.currentNode.data.trim());
    }
    document.querySelectorAll('[title], [aria-label], [placeholder]').forEach((el) => ['title', 'aria-label', 'placeholder'].forEach((name) => {
      const value = el.getAttribute(name);
      if (value && /[A-Za-z]{3}/.test(value.replace(/Ctrl\+Enter|JavaScript|Esc|\.zip|\.py/g, '')) && !/^(top|foot)-(prev|next)$/.test(el.id) && !el.closest('.explain, .quiz-q')) out.push(`${name}: ${value}`);
    }));
    return [...new Set(out)];
  });
  try {
    await p.goto(address, { waitUntil: 'load' });
    await p.locator('.qc').waitFor();
    assert.equal(await text('#foot-next'), 'Next ›', 'English for a reader of English');
    assert.equal(await p.locator('script[src*="qademy-language"]').count(), 0);

    await j.context.addCookies([{ name: 'qademy_language', value: 'hi', url: WEB }]);
    await p.reload({ waitUntil: 'load' });
    await p.locator('.qc').waitFor();
    await p.waitForFunction(() => document.querySelector('#foot-next').textContent.includes('अगला'));
    assert.equal(await text('#page-count'), 'पेज 2 में से 1');
    assert.match(await text('#btn-run'), /^▶ चलाएँ$/);
    assert.deepEqual([await text('#lesson h1').then((x) => x.split('\n')[0].replace(/\s*लैब$/, '')), await text('#top-title'), await text('.qc-item > b'), await p.locator('#mod-label').textContent()].map((x) => x.replace(/ · \d+%/, '')), ['Output', 'Output', 'Output', 'Module'], 'the course’s own words');
    assert.match(await p.locator('#code').inputValue(), /^# Run\nprint\("Correct"\)/);
    assert.deepEqual(await english(), [], 'on a page with code');
    await j.step('A page with code: the player in Hindi, the course in its own words', { fullPage: true });
    // It settles: the player, the bridge and the translation don't go on rewriting each other.
    const changes = await p.evaluate(() => new Promise((done) => {
      let n = 0;
      const seen = new MutationObserver((r) => (n += r.length));
      seen.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
      setTimeout(() => (seen.disconnect(), done(n)), 1000);
    }));
    assert.ok(changes < 20, `${changes} changes in a second with nothing happening`);

    await p.locator('#foot-next').click();
    await p.locator('#q-start').waitFor();
    await p.waitForFunction(() => document.querySelector('#q-start').textContent === 'क्विज़ शुरू करें');
    assert.deepEqual([await text('.quiz-splash h1'), await text('.quiz-splash p')], ['Next', 'Submit'], 'its title and introduction are the course’s');
    assert.deepEqual(await english(), [], 'before a quiz');
    await p.locator('#q-start').click();
    await p.locator('.quiz-opts input[value="0"]').check();
    assert.deepEqual((await p.locator('.opt > span:nth-of-type(2)').allInnerTexts()).sort(), ['Copy', 'Run'], 'the options are the course’s');
    assert.match(await text('.quiz-top .timer'), /^बचा समय \d:\d\d$/);
    await p.waitForTimeout(1200);
    assert.match(await text('.quiz-top .timer'), /^बचा समय 4:\d\d$/, 'the clock goes on in Hindi');
    assert.deepEqual(await english(), [], 'in a quiz');
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('A quiz in Hindi');
    await p.locator('#q-next').click();
    const asked = new Promise((done) => p.once('dialog', (d) => done(d.message())));
    await p.locator('#q-submit').click();
    assert.equal(await asked, '1 प्रश्नों के उत्तर बाकी हैं। फिर भी जमा करें?');
    await p.locator('#q-review').waitFor();
    assert.equal(await text('.quiz-splash h1'), 'आपका परिणाम');
    assert.deepEqual(await english(), [], 'the result');
    await p.locator('#q-review').click();
    assert.match(await text('.explain'), /^क्यों:\s+Passed\s+▶ Python में खुद आज़माएँ/, 'the explanation is the course’s');
    assert.deepEqual(await english(), [], 'the review');
  } finally {
    await j.close();
  }
});
