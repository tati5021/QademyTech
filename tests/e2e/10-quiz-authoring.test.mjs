/**
 * Quiz authoring and what learners get from it (suite API-INS-23/24, WEB-24, UI-16 to UI-21):
 * the three question kinds, no time limit, code in any language, explanations with examples, the runnable examples
 * in lessons and in the answer review (js/try-it.js in the player templates), the grouped course lists, the one-page
 * rule at approval, live categories in the Explore menu and the footer's "Coming soon" topics.
 *
 * Uses the seeded test instructor and moderator. Everything it creates is named tb-qa… (drafts, courses, categories,
 * folders) and is deleted afterwards. The player checks need the templates in COURSE_TEMPLATES_DIR (or next to
 * COURSES_DIR); the package file checks need COURSES_DIR.
 */
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import vm from 'node:vm';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { loadCoursePackage } from '@qademy/db/dist/course-package.js';
import { syncCurriculum } from '@qademy/db/dist/course-sync.js';
import { questionType, SESSION_COOKIE } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { ALL_OK, API, api, assertStackUp, login, page as webPage, prisma, reseed } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const TEMPLATES_DIR = process.env.COURSE_TEMPLATES_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'templates'));
const IMPORTED = 'tb-qa-imported';
const IMPORTED_PATH = 'tb-qa-imports/tb-qa-imported/tb-qa-imported';
const F = '```';

const s = {}; // sessions: teacher, mod (and their users)
const ids = {}; // drafts and categories made here
let draftIds = [];
const rid = () => Math.random().toString(36).slice(2, 14).padEnd(12, 'q');
const call = (who, method, path, body) => api(method, path, { session: s[who], body });

async function newDraft(title) {
  const res = await call('teacher', 'POST', '/studio/drafts', { title });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  draftIds.push(res.body.id);
  return res.body;
}
const details = (over = {}) => ({
  slug: 'tb-qa-course',
  title: 'TB QA Course',
  subtitle: 'Quizzes with every kind of question.',
  description: 'A course made by the tests: a lesson with examples and a quiz with every kind of question and explanations.',
  level: 'BEGINNER',
  outcomes: ['Answer quiz questions'],
  requirements: [],
  priceMinor: 0,
  codeLanguage: 'PYTHON',
  previewPages: 5,
  categoryId: null,
  ...over,
});
/** Save a draft's details and content as the builder does; returns the saved draft. */
async function save(draft, over, content) {
  const res = await call('teacher', 'PUT', `/studio/drafts/${draft.id}`, { details: details({ slug: draft.slug, title: draft.title, ...over }), content });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body;
}

// ------------------------------------------------------------------------------------------------ course content

/** A lesson with a JSON part, a JavaScript example and a C example (which runs only in C and C++ courses). */
const lessonPage = () => ({
  id: rid(),
  title: 'Examples',
  kind: 'text',
  markdown: `A part of a JSON document:\n\n${F}json\n"firstName": "Alice",\n"age": 30\n${F}\n\nDoubling:\n\n${F}javascript\nconsole.log([1, 2, 3].map((n) => n * 2));\n${F}\n\nIn C:\n\n${F}c\nint main(void) { return 0; }\n${F}`,
});
/** Four questions, one of each kind, with explanations that teach with examples. */
const questions = () => [
  {
    q: 'Which numbers are even?',
    options: ['2', '3', '4'],
    answer: [0, 2],
    explain: `Even numbers divide by 2:\n\n${F}javascript\nconsole.log([2, 3, 4].filter((n) => n % 2 === 0));\n${F}\n\n::: tip Tip\nZero is even too.\n:::`,
  },
  { type: 'blank-choice', q: 'Use ___ to show text in Python.', options: ['`print`', '`echo`'], answer: [0], explain: `A JSON example:\n\n${F}json\n{"name": "Ada", "langs": ["en", "fr",]}\n${F}` },
  { type: 'blank-typed', q: `Complete the code:\n\n${F}python\nname = ___("Your name? ")\n${F}`, options: [], answer: [], accept: [' input ', 'raw_input'], matchCase: true, explain: 'input() reads a line.' },
  {
    q: `What does this Rust program print?\n\n${F}rust\nfn main() { let v = vec![1, 2, 3]; println!("{}", v.iter().sum::<i32>()); }\n${F}`,
    options: ['6', '3'],
    answer: [0],
    explain: `The sum of 1, 2 and 3:\n\n${F}output\n6\n${F}\n\nA program that never ends is stopped:\n\n${F}javascript\nwhile (true) {}\n${F}`,
  },
];
const quizPage = (qs = questions(), minutes = 0) => ({ id: rid(), title: 'Check yourself', kind: 'quiz', markdown: '', quiz: { kind: 'Quiz', minutes, pass: 60, intro: '', questions: qs } });
const course = (pages) => ({ modules: [{ id: rid(), title: 'Module 1', lessons: [{ id: rid(), title: 'Lesson 1', pages }] }] });

/** Run a course package's content scripts (course.js, then the module files) and return window.QADEMY. */
function runContent(scripts) {
  const ctx = vm.createContext({});
  ctx.window = ctx;
  for (const js of scripts) vm.runInContext(js, ctx);
  return JSON.parse(JSON.stringify(ctx.QADEMY)); // plain objects of this realm, so deepEqual compares values
}
const quizOf = (qademy) => qademy.modules.flatMap((m) => m.sections.flatMap((x) => x.pages)).find((p) => p.type === 'quiz').quiz;
const previewFile = async (draftId, file) => {
  const res = await fetch(`${API}/studio/drafts/${draftId}/preview/${file}`, { headers: { cookie: `${SESSION_COOKIE}=${s.teacher}` } });
  return { status: res.status, text: await res.text() };
};

// ------------------------------------------------------------------------------------------------ set-up and clean-up

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-qa' } }, select: { id: true } });
  draftIds = [...new Set([...draftIds, ...drafts.map((d) => d.id)])];
  await prisma.courseDraft.deleteMany({ where: { id: { in: draftIds } } });
  const courses = await prisma.course.findMany({ where: { slug: { startsWith: 'tb-qa' } }, select: { id: true } });
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...courses.map((c) => c.id), ...draftIds] } } });
  await prisma.course.deleteMany({ where: { id: { in: courses.map((c) => c.id) } } });
  await prisma.notification.deleteMany({ where: { type: { startsWith: 'course.' }, user: { email: { in: [TEST_INSTRUCTOR.email, TEST_MODERATOR.email] } } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-qa' }, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-qa' } } });
  if (COURSES_DIR) for (const top of ['tb-qa-topic', 'tb-qa-imports']) rmSync(join(COURSES_DIR, top), { recursive: true, force: true });
  if (PREVIEWS_DIR && existsSync(PREVIEWS_DIR)) for (const id of draftIds) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
}

before(async () => {
  await assertStackUp();
  await reseed();
  await removeTestData();
  for (const [who, email, password] of [
    ['teacher', TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password],
    ['mod', TEST_MODERATOR.email, TEST_MODERATOR.password],
  ]) {
    const res = await login(email, password);
    assert.equal(res.status, 200, `log in as ${email}`);
    s[who] = res.session.value;
    s[`${who}User`] = res.body.user;
  }
  const top = await prisma.category.create({ data: { name: 'Tb Qa Topic', slug: 'tb-qa-topic' } });
  const sub = await prisma.category.create({ data: { name: 'Tb Qa Quizzes', slug: 'tb-qa-quizzes', parentId: top.id } });
  ids.sub = sub.id;
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeTestData();
  await prisma.$disconnect();
});

/** Run a browser journey and always close it, also when a check fails. */
async function run(id, options, fn) {
  const j = await journey(id, options);
  try {
    await fn(j);
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
}
const needsTemplates = (t) => {
  if (TEMPLATES_DIR && existsSync(join(TEMPLATES_DIR, 'python', 'js', 'try-it.js'))) return true;
  t.skip('needs the player templates with js/try-it.js (COURSE_TEMPLATES_DIR or COURSES_DIR)');
  return false;
};

// ------------------------------------------------------------------------------------------------ API

tc('API-INS-23', async () => {
  const draft = await newDraft('TB QA Publish');
  await save(draft, { slug: 'tb-qa-publish' }, course([lessonPage(), quizPage()]));

  // The preview is the package learners will get.
  const content = await previewFile(draft.id, 'content.js');
  assert.equal(content.status, 200);
  const quiz = quizOf(runContent([content.text]));
  assert.equal(quiz.minutes, undefined, 'no time limit: no minutes');
  const [choice, picked, typed, rust] = quiz.questions;

  assert.deepEqual(choice.answer, [0, 2], 'both right answers');
  assert.equal(choice.gap ?? choice.typed, undefined);
  assert.match(choice.explain, /<pre><code class="language-javascript">/);
  assert.match(choice.explain, /<div class="callout tip"><b>Tip<\/b>/);

  assert.equal(picked.gap, true);
  assert.match(picked.q, /Use <span class="gap"><\/span> to show text/);
  assert.deepEqual(picked.answer, [0]);
  assert.match(picked.options[0], /<code>print<\/code>/);
  assert.match(picked.explain, /language-json/);

  assert.equal(typed.typed, true);
  assert.match(typed.q, /<pre><code class="language-python">name = <span class="gap"><\/span>\(/, 'the gap is in the code');
  assert.deepEqual(typed.accept, ['input', 'raw_input'], 'trimmed');
  assert.equal(typed.matchCase, true);
  assert.deepEqual([typed.options, typed.answer], [[], []]);

  assert.match(rust.q, /<pre><code class="language-rust">fn main\(\)/);
  assert.match(rust.explain, /<pre class="out"><code>6<\/code><\/pre>/);

  // The player loads the code runner after itself (when the templates have it).
  const index = await previewFile(draft.id, 'index.html');
  assert.equal(index.status, 200);
  if (index.text.includes('js/try-it.js')) {
    assert.ok(index.text.indexOf('js/player.js') < index.text.indexOf('js/try-it.js'), 'try-it.js after player.js');
    assert.equal((await previewFile(draft.id, 'js/try-it.js')).status, 200);
  }

  // Submitted and approved into a new category: the published files hold the same quiz.
  assert.equal((await call('teacher', 'POST', `/studio/drafts/${draft.id}/submit`)).status, 200);
  const approved = await call('mod', 'POST', `/admin/review/drafts/${draft.id}/approve`, { checklist: ALL_OK, categoryId: ids.sub });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  assert.equal(approved.body.contentPath, 'tb-qa-topic/tb-qa-quizzes/tb-qa-publish');
  if (COURSES_DIR) {
    const dir = join(COURSES_DIR, approved.body.contentPath);
    const html = readFileSync(join(dir, 'index.html'), 'utf8');
    const files = [...html.matchAll(/<script src="(content\/[^"]+\.js)"><\/script>/g)].map((m) => readFileSync(join(dir, m[1]), 'utf8'));
    assert.deepEqual(quizOf(runContent(files)), quiz, 'published as previewed');
  }
});

tc('API-INS-24', async (t) => {
  if (!COURSES_DIR || !TEMPLATES_DIR) return t.skip('needs COURSES_DIR and the player templates');
  // A hand-made package, as the imported courses are: a quiz with no minutes, a picked blank and a typed blank.
  const dir = join(COURSES_DIR, IMPORTED_PATH);
  cpSync(join(TEMPLATES_DIR, 'python'), dir, { recursive: true });
  const index = readFileSync(join(dir, 'index.html'), 'utf8');
  const tags = [...index.matchAll(/[ \t]*<script[^>]*\ssrc="content\/[^"]+\.js"[^>]*><\/script>\r?\n?/g)];
  writeFileSync(join(dir, 'index.html'), index.slice(0, tags[0].index) + '<script src="content/course.js"></script>\n<script src="content/module1.js"></script>\n' + index.slice(tags.at(-1).index + tags.at(-1)[0].length));
  rmSync(join(dir, 'content'), { recursive: true, force: true });
  mkdirSync(join(dir, 'content'));
  writeFileSync(join(dir, 'content', 'course.js'), `window.QADEMY = { title: 'TB QA Imported', modules: [] };\n`);
  const module1 = {
    id: 'tbq-m1',
    title: 'Module 1',
    sections: [
      {
        title: '1.1 Start',
        pages: [
          { id: 'tbq-intro', title: 'Introduction', html: '<p>Hello.</p>' },
          {
            id: 'tbq-quiz',
            title: 'Quiz',
            type: 'quiz',
            quiz: {
              kind: 'Quiz',
              pass: 60,
              questions: [
                { q: '<p>Pick it: <span class="gap"></span>("hi")</p>', gap: true, options: ['<code>print</code>', '<code>echo</code>'], answer: [0] },
                { q: '<p>Type it: <span class="gap"></span>("hi")</p>', typed: true, accept: ['print', 'Print'], matchCase: true, options: [], answer: [], explain: '<p>It <b>prints</b>.</p>' },
              ],
            },
          },
        ],
      },
    ],
  };
  writeFileSync(join(dir, 'content', 'module1.js'), `QADEMY.modules.push(${JSON.stringify(module1)});\n`);
  const top = await prisma.category.create({ data: { name: 'Tb Qa Imports', slug: 'tb-qa-imports' } });
  const sub = await prisma.category.create({ data: { name: 'Tb Qa Imported', slug: 'tb-qa-imported', parentId: top.id } });
  const row = await prisma.course.create({
    data: {
      slug: IMPORTED,
      title: 'TB QA Imported',
      subtitle: 'A hand-made package',
      description: 'A hand-made course package with a quiz of blanks, to open it in the builder.',
      level: 'BEGINNER',
      outcomes: ['Fill blanks'],
      requirements: [],
      priceMinor: 0,
      status: 'PUBLISHED',
      publishedAt: new Date(),
      contentPath: IMPORTED_PATH,
      stats: { position: 9, prerequisites: [] },
      instructorId: s.teacherUser.id,
      categoryId: sub.id,
    },
  });
  await prisma.$transaction((tx) => syncCurriculum(tx, { courseId: row.id, slug: IMPORTED, pkg: loadCoursePackage(dir), previewPages: 1 }));

  const opened = await call('teacher', 'POST', `/studio/courses/${IMPORTED}/edit`);
  assert.equal(opened.status, 200, JSON.stringify(opened.body));
  draftIds.push(opened.body.id);
  const quiz = opened.body.content.modules[0].lessons[0].pages.find((p) => p.kind === 'quiz').quiz;
  assert.equal(quiz.minutes, 0, 'no minutes: no time limit');
  const [picked, typed] = quiz.questions;
  assert.equal(questionType(picked), 'blank-choice');
  assert.equal(typed.type, 'blank-typed');
  assert.deepEqual(typed.accept, ['print', 'Print']);
  assert.equal(typed.matchCase, true);
  assert.deepEqual([typed.options, typed.answer], [[], []]);
  assert.match(typed.explain, /<b>prints<\/b>/);
  assert.match(typed.q, /<span class="gap"><\/span>/, 'the gap is kept');
});

tc('WEB-24', async () => {
  // API-INS-23 published a course into Tb Qa Topic › Tb Qa Quizzes.
  const home = await webPage('/');
  assert.equal(home.status, 200);
  assert.match(home.html, /href="\/courses\?category=tb-qa-topic"[^>]*>Tb Qa Topic</, 'the new category is in the Explore menu');
  // Its subcategory shows when the menu opens; the category's page lists it with its course.
  const listed = await webPage('/courses?category=tb-qa-topic');
  assert.equal(listed.status, 200);
  assert.match(listed.html, /href="\/courses\?category=tb-qa-topic&amp;sub=tb-qa-quizzes"[^>]*>[\s\S]{0,200}Tb Qa Quizzes/);
  assert.ok(listed.html.includes('href="/courses/tb-qa-publish"'), 'its course is listed');
});

// ------------------------------------------------------------------------------------------------ browser

tc('UI-16', (t) =>
  run('UI-16', { session: s.teacher }, async (j) => {
    if (!needsTemplates(t)) return;
    const { page } = j;
    const draft = await newDraft('TB QA Compose');
    await save(draft, { slug: 'tb-qa-compose' }, course([{ ...quizPage([{ q: 'Pick one', options: ['A', 'B'], answer: [0] }], 15), title: 'Compose check' }]));
    await j.go(`/instructor/courses/${draft.id}`);
    await page.locator('button, a', { hasText: 'Compose check' }).first().click();
    await page.getByLabel('Question 1: kind of question').waitFor();
    await j.step('Open the quiz page in the builder');

    await page.getByLabel('No limit', { exact: true }).check();
    await page.getByLabel('Question 1: kind of question').selectOption('blank-typed');
    const box = page.getByLabel('Question 1', { exact: true });
    await box.fill('Complete the Rust code:');
    await box.press('End');
    await page.getByRole('button', { name: 'Code ▾' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Insert a code block' });
    await dialog.locator('select').selectOption('__other');
    await dialog.getByLabel('Language name').fill('Rust');
    await dialog.getByLabel('Code', { exact: true }).fill('fn main() {\n    println!("{}", ___(2, 3));\n}');
    await j.step('No limit; a typed blank; Code ▾ › Other… "Rust" with ___ in the code');
    await dialog.getByRole('button', { name: 'Insert' }).click();
    const preview = page.locator('.lesson-html pre code.language-rust').first();
    await preview.waitFor();
    assert.match(await preview.innerText(), /println!/);
    await page.getByLabel('Accepted answer 1').fill('add');
    await page.getByLabel(/Letter case must match/).check();
    await j.step('Inserted: the preview shows the Rust code with its blank; accepted answer "add", letter case must match');

    await page.getByRole('button', { name: /^Explanation/ }).click();
    const explain = page.locator('[id^="qx-"]').first();
    await explain.getByRole('button', { name: 'Code ▾' }).click();
    const d2 = page.getByRole('dialog', { name: 'Insert a code block' });
    await d2.locator('select').selectOption('rust');
    await d2.getByLabel('Code', { exact: true }).fill('fn add(a: i32, b: i32) -> i32 { a + b }');
    await d2.getByRole('button', { name: 'Insert' }).click();
    await explain.locator('.lesson-html pre code.language-rust').waitFor();
    await page.getByText('All changes saved').waitFor();
    await j.step('The explanation opens into the lesson editor; a Rust example is added and shown in its preview', { fullPage: true });

    const saved = (await call('teacher', 'GET', `/studio/drafts/${draft.id}`)).body.content;
    const quiz = saved.modules[0].lessons[0].pages[0].quiz;
    const q = quiz.questions[0];
    assert.equal(quiz.minutes, 0);
    assert.equal(q.type, 'blank-typed');
    assert.match(q.q, /^Complete the Rust code:\n\n```rust\nfn main\(\) \{\n {4}println!\("\{\}", ___\(2, 3\)\);\n\}\n```/);
    assert.deepEqual(q.accept, ['add']);
    assert.equal(q.matchCase, true);
    assert.match(q.explain, /```rust\nfn add\(a: i32, b: i32\) -> i32 \{ a \+ b \}\n```/);
  }),
);

/** The preview's player frame. */
const playerOf = (page) => page.frameLocator('iframe[title$=": preview"]');
/** Wait until a runner box has finished (its Run button is enabled again) and return its output. */
async function outputOf(box, timeout = 30_000) {
  await box.locator('[data-act="run"]:not([disabled])').waitFor({ timeout });
  return box.locator('.tryit-out').innerText();
}

tc('UI-17', (t) =>
  run('UI-17', { session: s.teacher }, async (j) => {
    if (!needsTemplates(t)) return;
    const { page } = j;
    const draft = await newDraft('TB QA Player');
    await save(draft, { slug: 'tb-qa-player' }, course([lessonPage(), quizPage()]));
    await j.go(`/instructor/courses/${draft.id}/preview`);
    const f = playerOf(page);

    // The lesson: every example box has a Run (or Check) button.
    const runs = f.locator('.codebox .tryit-run');
    await runs.first().waitFor();
    assert.deepEqual((await runs.allInnerTexts()).map((x) => x.trim()), ['✓ Check', '▶ Run', '▶ Run']);
    await runs.nth(0).click();
    const json = f.locator('.tryit').first();
    assert.match(await json.locator('.tryit-out').innerText(), /This is a part of a JSON document: the members of an object\. It is valid inside \{ \}/);
    await runs.nth(1).click();
    // Each box opens where its example was: JSON, JavaScript, C.
    assert.match(await outputOf(f.locator('.tryit').nth(1)), /\[\s*2,\s*4,\s*6\s*\]/);
    await runs.nth(2).click();
    assert.match(await outputOf(f.locator('.tryit').nth(2)), /C examples can be run in C and C\+\+ courses only/);
    await j.step('Lesson: check a JSON part, run the JavaScript example, and the C example says where C runs', { fullPage: true });

    // The quiz: no time limit, no Run buttons while it is taken.
    await f.locator('#foot-next').click(); // the player's own page navigation
    await f.getByText('No limit').first().waitFor();
    await f.locator('#q-start').click();
    await f.getByText('No time limit').first().waitFor();
    assert.equal(await f.locator('#quiz-view .tryit-bar, #quiz-view .tryit').count(), 0, 'nothing runs during the quiz');
    await f.locator('.quiz-opts input[value="0"]').check();
    await f.locator('.quiz-opts input[value="2"]').check();
    await j.step('Start the quiz: "No time limit"; question 1 has two right answers');
    await f.locator('#q-next').click();
    await f.locator('.quiz-opts input[value="0"]').check();
    assert.equal((await f.locator('.quiz-q .gap').first().innerText()).trim(), 'print');
    await j.step('Question 2: picking "print" fills the blank');
    await f.locator('#q-next').click();
    await f.locator('#q-typed').fill('Input');
    assert.equal((await f.locator('.quiz-q .gap').first().innerText()).trim(), 'Input');
    await j.step('Question 3: the typed answer "Input" fills the blank in the code');
    await f.locator('#q-next').click();
    await f.locator('.quiz-q pre code.language-rust').waitFor();
    await f.locator('.quiz-opts input[value="0"]').check();
    await j.step('Question 4: Rust code shown in the question');
    await f.getByRole('button', { name: 'Submit' }).click();
    await f.getByText(/3 of 4 correct/).waitFor();
    await j.step('Submit: 3 of 4 correct ("Input" is wrong when letter case must match)');

    // The review: explanations with runnable examples.
    await f.getByRole('button', { name: 'Review answers' }).click();
    const why = f.locator('#quiz-view .explain');
    await why.getByText('Why:').waitFor();
    await why.locator('.callout.tip').waitFor();
    await why.getByRole('button', { name: /Run this example/ }).click();
    assert.match(await outputOf(why.locator('.tryit')), /\[\s*2,\s*4\s*\]/);
    await j.step('Review question 1: the explanation\'s example runs and prints [2, 4]');

    await f.locator('#q-next').click();
    await why.getByRole('button', { name: /Check this JSON/ }).click();
    const jbox = why.locator('.tryit').first();
    assert.match(await jbox.locator('.tryit-out').innerText(), /Not valid JSON \(line 1, column 38\): there is a comma before “\]”/);
    await j.step('Review question 2: the broken JSON is located (line 1, column 38)');
    await jbox.locator('.tryit-code').fill('{"name": "Ada", "langs": ["en", "fr"]}');
    await jbox.locator('[data-act="run"]').click();
    assert.match(await jbox.locator('.tryit-out').innerText(), /Valid JSON: an object with 2 keys/);
    await jbox.locator('[data-act="js"]').click();
    const data = why.locator('.tryit').nth(1);
    assert.match(await outputOf(data), /Keys:[\s\S]*name[\s\S]*langs/);
    await j.step('Fixed, it is valid; "Use this data in JavaScript" runs a program on it', { fullPage: true });

    await f.locator('#q-next').click();
    await f.getByText(/Correct answer: input/).waitFor();
    await why.getByRole('button', { name: /Try it yourself in Python/ }).waitFor();
    await j.step('Review question 3: the right answer is shown, and Try it yourself in Python is offered');

    await f.locator('#q-next').click();
    await why.getByRole('button', { name: /Run this example/ }).click();
    assert.match(await outputOf(why.locator('.tryit'), 20_000), /Stopped: the program ran for more than 10 seconds/);
    await j.step('Review question 4: a program that never ends is stopped after 10 seconds');
  }),
);

tc('UI-18', (t) =>
  run('UI-18', { session: s.teacher }, async (j) => {
    if (!needsTemplates(t)) return;
    const { page } = j;
    const draft = await newDraft('TB QA C');
    const square = `${F}c\n#include <stdio.h>\nint main(void) {\n    int n;\n    scanf("%d", &n);\n    printf("%d squared is %d\\n", n, n * n);\n    return 0;\n}\n${F}`;
    await save(draft, { slug: 'tb-qa-c', codeLanguage: 'C' }, course([quizPage([{ q: 'Does scanf read input?', options: ['Yes', 'No'], answer: [0], explain: `Try it:\n\n${square}` }])]));
    await j.go(`/instructor/courses/${draft.id}/preview`);
    const f = playerOf(page);
    await f.locator('#q-start').click();
    await f.locator('.quiz-opts input[value="0"]').check();
    await f.getByRole('button', { name: 'Submit' }).click();
    await f.getByRole('button', { name: 'Review answers' }).click();
    const why = f.locator('.explain');
    await why.getByRole('button', { name: /Run this example/ }).click();
    const box = why.locator('.tryit');
    assert.match(await box.locator('.tryit-out').innerText(), /This program reads input/);
    await box.locator('.tryit-in textarea').fill('7');
    await j.step('The C example waits for input: type 7');
    await box.locator('[data-act="run"]').click();
    assert.match(await outputOf(box), /7 squared is 49/);
    await j.step('Run: "7 squared is 49"');
    await box.locator('.tryit-code').fill('int main(void) { int x = ; return 0; }');
    await box.locator('[data-act="run"]').click();
    assert.match(await outputOf(box), /main\.c:1:\d+: error:/);
    await j.step('Broken code: a compile error with its line and column');
  }),
);

tc('UI-19', () =>
  run('UI-19', { session: s.mod }, async (j) => {
    const { page } = j;
    const draft = await newDraft('TB QA Empty');
    await save(draft, { slug: 'tb-qa-empty' }, course([lessonPage()]));
    assert.equal((await call('teacher', 'POST', `/studio/drafts/${draft.id}/submit`)).status, 200);
    ids.empty = draft.id;
    // Its pages are taken away while it waits (as a rule change would leave it).
    await prisma.courseDraft.update({ where: { id: draft.id }, data: { content: { modules: [] } } });

    await j.go('/admin/review');
    const titles = (await page.locator('details > summary h2').allInnerTexts()).map((x) => x.replace(/\s*\(\d+\)\s*$/, '').trim());
    assert.deepEqual(titles, ['Review under progress', 'Awaiting review', 'Awaiting instructor’s response', 'Published courses']);
    await j.step('Course review: four groups, in order');
    const open = () => page.locator('details').evaluateAll((ds) => ds.map((d) => d.open));
    await page.getByRole('button', { name: /Collapse all/ }).click();
    assert.ok((await open()).every((o) => !o), 'all closed');
    await j.step('Collapse all closes every group');
    await page.getByRole('button', { name: /Expand all/ }).click();
    assert.ok((await open()).every((o) => o), 'all open');
    await j.step('Expand all opens them again');

    await j.go(`/admin/review/${draft.id}`);
    await page.getByText('A course needs at least one page.').waitFor();
    assert.equal(await page.getByRole('button', { name: 'Approve and publish' }).isDisabled(), true);
    await j.step('A course with no pages: the reason is shown and Approve and publish is disabled', { fullPage: true });
  }),
);

tc('UI-20', () =>
  run('UI-20', { session: s.teacher }, async (j) => {
    const { page } = j;
    if (!draftIds.length) await newDraft('TB QA Building');
    await j.go('/instructor');
    const groups = page.locator('details');
    const titles = (await groups.locator('summary h2').allInnerTexts()).map((x) => x.replace(/\s*\(\d+\)\s*$/, '').trim());
    assert.deepEqual(titles, ['Building under progress', 'Awaiting moderator’s response', 'Moderator waiting for my response', 'Published']);
    const building = page.locator('details#building');
    assert.ok((await building.innerText()).includes('TB QA'), 'a course being built is in its group');
    if (ids.empty) assert.ok((await page.locator('details#awaiting-moderator').innerText()).includes('TB QA Empty'), 'the submitted course waits for the moderator');
    await j.step('My courses: four groups, in order, with the courses in their groups', { fullPage: true });

    const isOpen = () => building.evaluate((d) => d.open);
    if (!(await isOpen())) await building.locator('summary').click();
    await building.locator('summary').click();
    assert.equal(await isOpen(), false, '− closes it');
    await j.step('− closes "Building under progress"');
    await building.locator('summary').click();
    assert.equal(await isOpen(), true, '+ opens it');
    await j.step('+ opens it again');
  }),
);

tc('UI-21', () =>
  run('UI-21', {}, async (j) => {
    const { page } = j;
    await j.go('/');
    const footer = page.locator('footer');
    await footer.getByRole('link', { name: 'Cloud engineer', exact: true }).click();
    await page.waitForURL(/\/courses\?topic=Cloud(%20|\+)engineer/);
    await settle(page);
    await page.getByText('Cloud engineer courses are coming soon').waitFor();
    await page.getByText('Coming soon', { exact: true }).waitFor();
    assert.equal(await page.locator('a[href^="/courses/"]').count(), 0, 'no course is listed');
    await j.step('Cloud engineer: Coming soon, with a link to all courses');

    await j.go('/');
    await page.locator('footer').getByRole('link', { name: 'Python', exact: true }).click();
    await page.waitForURL(/\/courses\?topic=Python/);
    await settle(page);
    await page.getByRole('heading', { name: 'Python courses' }).waitFor();
    assert.ok((await page.locator('a[href^="/courses/"]').count()) > 0, 'Python courses are listed');
    await j.step('Python: the Python courses');
  }),
);
