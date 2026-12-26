/**
 * Automatic checks of a lab's code (FR-LRN-011, suite API-CCK, UI-159 to UI-161): the test instructor builds a Python
 * course with labs, the moderator publishes it, and learners' output is compared on the server. The players of the other
 * languages are tried in the previews of drafts.
 *
 * Uses the seeded instructor and moderator, and tb- learners made for the run. Everything is named tb-cck… (drafts, the
 * course, categories, its folder under COURSES_DIR) and deleted afterwards.
 */
import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { CHECK_LIMITS, SESSION_COOKIE } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, playerFrame, saveEvidence } from './browser.mjs';
import { ALL_OK, api, assertStackUp, cleanUp, createAccount, login, prisma, reseed, WEB } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const SLUG = 'tb-cck-course';
const TITLE = 'TB Code Checks Course';
const LAB = 'tbccklab0001';
const FREE = 'tbccklab0002'; // a free preview, with a hidden check
const PLAIN = 'tbccklab0003'; // no checks
const SECRET = 'SECRET-41';

const s = {};
const people = {};
const ids = { drafts: [] };
const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const send = (who, pageId, runs) => call(who, 'POST', `/learning/player/${SLUG}/checks`, { pageId, runs });
const completed = async (who, pageId) =>
  !!(await prisma.lectureProgress.findFirst({ where: { userId: people[who].user.id, completedAt: { not: null }, lecture: { sourceKey: `${SLUG}/${pageId}` } } }));

const SOLUTION = 'a = int(input())\nb = int(input())\nprint("Sum:", a + b)\n';
const checks = [
  { name: 'Adds two numbers', input: '2\n3', expected: 'Sum: 5' },
  { name: 'Says it is a sum', input: '1\n1', expected: 'Sum', match: 'contains' },
  { name: 'Works with negative numbers', input: '-50\n9', expected: 'Sum: -41', hidden: true },
];
const lab = (id, title, more) => ({ id, title, kind: 'lab', markdown: 'Read two numbers and print their sum.', file: 'main', code: '# Your code\n', solution: SOLUTION, ...more });
const contentOf = (pages, id = 'main') => ({ modules: [{ id: `tbcckm${id}`, title: 'Module 1', lessons: [{ id: `tbcckl${id}`, title: 'Lesson 1', pages }] }] });
const content = contentOf([
  lab(LAB, 'Add two numbers', { checks }),
  lab(FREE, 'Try it free', { preview: true, checks: [{ name: 'Open one', expected: 'open' }, { name: 'Kept back', expected: SECRET, hidden: true }] }),
  lab(PLAIN, 'Play with it'),
]);
const detailsOf = (slug, title, codeLanguage = 'PYTHON') => ({
  slug, title, subtitle: 'A course made by the code check tests.', description: 'A free course made by the tests, with labs whose code is checked automatically.',
  level: 'BEGINNER', outcomes: ['Write programs'], requirements: [], priceMinor: 0, codeLanguage, previewPages: 0, categoryId: null,
});
async function makeDraft(slug, title, language, body) {
  const draft = await call('teacher', 'POST', '/studio/drafts', { title });
  assert.equal(draft.status, 201, JSON.stringify(draft.body));
  ids.drafts.push(draft.body.id);
  const saved = await call('teacher', 'PUT', `/studio/drafts/${draft.body.id}`, { details: detailsOf(slug, title, language), content: body });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  return draft.body.id;
}

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-cck' } }, select: { id: true } });
  const draftIds = [...new Set([...ids.drafts, ...drafts.map((d) => d.id)])];
  const courseIds = (await prisma.course.findMany({ where: { slug: { startsWith: 'tb-cck' } }, select: { id: true } })).map((c) => c.id);
  await prisma.lectureProgress.deleteMany({ where: { lecture: { section: { courseId: { in: courseIds } } } } });
  await prisma.certificate.deleteMany({ where: { enrollment: { courseId: { in: courseIds } } } });
  await prisma.enrollment.deleteMany({ where: { courseId: { in: courseIds } } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: draftIds } } });
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...draftIds, ...courseIds] } } });
  await prisma.course.deleteMany({ where: { id: { in: courseIds } } });
  await prisma.notification.deleteMany({ where: { body: { contains: TITLE } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-cck' }, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-cck' } } });
  if (COURSES_DIR) rmSync(join(COURSES_DIR, 'tb-cck-topic'), { recursive: true, force: true });
  if (PREVIEWS_DIR && existsSync(PREVIEWS_DIR)) for (const id of draftIds) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
}

before(async () => {
  await assertStackUp();
  await reseed();
  await cleanUp();
  await removeTestData();
  for (const [who, person] of [['teacher', TEST_INSTRUCTOR], ['mod', TEST_MODERATOR]]) {
    const res = await login(person.email, person.password);
    assert.equal(res.status, 200, `log in as ${person.email}`);
    s[who] = res.session.value;
  }
  const top = await prisma.category.create({ data: { name: 'Tb Cck Topic', slug: 'tb-cck-topic' } });
  const sub = await prisma.category.create({ data: { name: 'Tb Cck Courses', slug: 'tb-cck-courses', parentId: top.id } });
  for (const who of ['a', 'b', 'out']) {
    people[who] = await createAccount(`cck-${who}`);
    s[who] = people[who].session;
  }
  ids.main = await makeDraft(SLUG, TITLE, 'PYTHON', content);
  const submitted = await call('teacher', 'POST', `/studio/drafts/${ids.main}/submit`);
  assert.equal(submitted.status, 200, JSON.stringify(submitted.body));
  const approved = await call('mod', 'POST', `/admin/review/drafts/${ids.main}/approve`, { checklist: ALL_OK, categoryId: sub.id });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  for (const who of ['a', 'b']) assert.equal((await call(who, 'POST', '/learning/enrollments', { slug: SLUG })).status, 200);
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeTestData();
  await cleanUp();
  await prisma.$disconnect();
});

/** content.js as someone gets it: its text, and its pages by id. */
async function served(who, path) {
  const res = await fetch(WEB + path, { headers: who ? { cookie: `${SESSION_COOKIE}=${encodeURIComponent(s[who])}` } : {} });
  assert.equal(res.status, 200, path);
  const text = await res.text();
  const w = {};
  new Function('window', text)(w);
  return { text, pages: Object.fromEntries(w.QADEMY.modules.flatMap((m) => m.sections.flatMap((x) => x.pages)).map((p) => [p.id, p])) };
}

tc('API-CCK-01', async () => {
  const learner = await served('a', `/learn-player/${SLUG}/content.js`);
  assert.deepEqual(learner.pages[LAB].checks, [checks[0], checks[1], { name: checks[2].name, input: checks[2].input, hidden: true }]);
  assert.ok(!learner.text.includes('Sum: -41') && !learner.text.includes(SECRET), 'no hidden output anywhere');
  assert.equal(learner.pages[PLAIN].checks, undefined);

  const visitor = await served(null, `/learn-player/${SLUG}/content.js`);
  assert.deepEqual(visitor.pages[FREE].checks, [{ name: 'Open one', expected: 'open' }]);
  assert.equal(visitor.pages[FREE].moreChecks, 1);
  assert.ok(!visitor.text.includes(SECRET) && !visitor.text.includes('Kept back'));
  assert.equal(visitor.pages[LAB].checks, undefined, 'a locked page has nothing');

  const author = await served('teacher', `/course-preview/${ids.main}/content.js`);
  assert.deepEqual(author.pages[LAB].checks, checks);
  assert.equal(author.pages[FREE].checks.length, 2);
});

tc('API-CCK-02', async () => {
  const progress = (body) => call('a', 'POST', `/learning/player/${SLUG}/progress`, body);
  const mine = async () => (await call('a', 'GET', '/learning/my-courses')).body.find((c) => c.slug === SLUG);
  assert.equal((await mine()).labsToSolve, 2);

  const opened = await progress({ pageId: LAB });
  assert.deepEqual([opened.status, opened.body.pageCompleted], [200, false], 'opening does not complete it');
  const marked = await progress({ pageId: LAB, complete: true });
  assert.deepEqual([marked.status, marked.body.code], [400, 'CHECKS_NOT_PASSED']);
  assert.equal((await progress({ pageId: PLAIN })).body.pageCompleted, true, 'a lab without checks completes when opened');

  const right = [{ output: 'Sum: 5\n' }, { output: 'Sum: 2\n' }, { output: 'Sum: -41\n' }];
  const oneWrong = await send('a', LAB, [right[0], right[1], { output: 'Sum: 59\n' }]);
  assert.equal(oneWrong.status, 200, JSON.stringify(oneWrong.body));
  assert.deepEqual([oneWrong.body.results, oneWrong.body.passed, oneWrong.body.total, oneWrong.body.allPassed, oneWrong.body.pageCompleted], [[true, true, false], 2, 3, false, false]);
  assert.ok(!JSON.stringify(oneWrong.body).includes('-41'), 'the reply does not say what was expected');
  const broke = await send('a', LAB, [right[0], { ...right[1], error: 'ValueError: x' }, right[2]]);
  assert.deepEqual([broke.body.results, broke.body.pageCompleted], [[true, false, true], false]);
  assert.equal(await completed('a', LAB), false);

  const all = await send('a', LAB, right);
  assert.deepEqual([all.body.allPassed, all.body.pageCompleted, all.body.progressPct], [true, true, 67]);
  assert.equal(await completed('a', LAB), true);
  assert.equal((await mine()).labsToSolve, 1);
  assert.deepEqual((({ allPassed, pageCompleted }) => [allPassed, pageCompleted])((await send('a', LAB, [{ output: '' }, { output: '' }, { output: '' }])).body), [false, true], 'it stays complete');

  const last = await send('a', FREE, [{ output: 'open' }, { output: SECRET }]);
  assert.ok(last.body.completedAt, 'the last lab completes the course');
  assert.equal((await mine()).labsToSolve, 0);
});

tc('API-CCK-03', async () => {
  const runs = [{ output: 'Sum: 5' }, { output: 'Sum: 2' }, { output: 'Sum: -41' }];
  for (const [what, who, page, body, status, code] of [
    ['signed out', null, LAB, runs, 401, 'NOT_SIGNED_IN'],
    ['not enrolled', 'out', LAB, runs, 403, 'NOT_ENROLLED'],
    ['no such page', 'b', 'no-such-page', runs, 404, 'PAGE_NOT_FOUND'],
    ['no checks', 'b', PLAIN, runs, 400, 'NO_CHECKS'],
    ['too few', 'b', LAB, runs.slice(1), 409, 'CHECKS_CHANGED'],
    ['malformed', 'b', LAB, ['Sum: 5', 'Sum: 2', 'Sum: -41'], 400, 'INVALID_RUNS'],
    ['too long', 'b', LAB, [{ output: 'x'.repeat(CHECK_LIMITS.output + 1) }, runs[1], runs[2]], 400, 'INVALID_RUNS'],
    ['not a list', 'b', LAB, 'all right', 400, undefined],
    ['too many', 'b', LAB, Array(CHECK_LIMITS.perPage + 1).fill(runs[0]), 400, undefined],
  ]) {
    const res = await send(who, page, body);
    assert.equal(res.status, status, `${what}: ${JSON.stringify(res.body)}`);
    if (code) assert.equal(res.body.code, code, what);
  }
  assert.equal(await completed('b', LAB), false);
});

const finished = /passed\.|passed:|complete\.|could not|can't/;
/** Put a program in the editor and check it; returns the status and each check's text. */
async function checkCode(frame, program) {
  if (program !== null) await frame.locator('#code').fill(program);
  await frame.locator('#btn-check').click();
  await frame.waitForFunction((re) => new RegExp(re).test(document.querySelector('.qc-status').textContent) && !document.querySelector('.qc-go').disabled, finished.source, { timeout: 100_000 });
  return { status: await frame.locator('.qc-status').textContent(), items: await frame.locator('.qc-item').allTextContents() };
}

tc('UI-159', async () => {
  const j = await journey('UI-159', { session: s.b });
  try {
    await j.go(`/learn/${SLUG}?page=${LAB}`);
    let frame = await playerFrame(j.page);
    await frame.getByRole('heading', { name: 'Check your code' }).waitFor();
    await j.step('A lab with its checks under the instructions');

    const empty = await checkCode(frame, null);
    assert.equal(empty.status, '0 of 3 checks passed.');
    assert.match(empty.items[0], /Not passed.*Expected output.*Sum: 5.*Your output.*\(nothing\)/s);
    const wrong = await checkCode(frame, 'a = int(input())\nb = int(input())\nprint("Sum:", a + abs(b))\nprint("x" if a < 0 else "", end="")\n');
    assert.equal(wrong.status, '2 of 3 checks passed.');
    assert.match(wrong.items[2], /Hidden check/);
    assert.ok(!/Your output|-41/.test(wrong.items[2]), 'a hidden check gives nothing away');
    const tick = () => frame.locator(`.toc-page[data-id="${LAB}"] .tick`).textContent();
    assert.equal((await tick()) ?? '', '');
    const found = await axeViolations(j.page);
    assert.equal(found.length, 0, describeViolations(found));
    await j.step('A program with a mistake: two of three checks pass; no accessibility problems');

    const right = await checkCode(frame, SOLUTION);
    assert.equal(right.status, 'All checks passed: this page is complete.');
    assert.equal(await tick(), '✓');
    await j.step('All checks pass and the page is ticked');

    await j.go(`/learn/${SLUG}?page=${LAB}`);
    frame = await playerFrame(j.page);
    assert.equal(await frame.locator('.qc-status').textContent(), 'Solved');
    assert.equal(await tick(), '✓');
    // A page without checks has neither the button nor the list.
    await j.go(`/learn/${SLUG}?page=${PLAIN}`);
    frame = await playerFrame(j.page);
    assert.equal(await frame.locator('.qc').count(), 0);
    assert.equal(await frame.locator('#btn-check').isVisible(), false);
  } finally {
    await j.close();
  }
});

const ADD = [{ name: 'Adds', input: '2\n3', expected: '5' }, { name: 'Adds more', input: '10\n-4', expected: '6', hidden: true }];
const LANGUAGES = {
  PYTHON: {
    solution: 'def main():\n    print(int(input()) + int(input()))\n\nif __name__ == "__main__":\n    main()\n',
    wrong: 'print(int(input()) * int(input()))',
    breaks: ['x = int(input())\nprint(1 // 0)', /ZeroDivisionError: .* \(line 2\)/],
    endless: 'while True:\n    pass',
    // What one check leaves behind isn't there in the next, and the site can't be reached.
    more: [
      ['import os, sys, builtins\nn = len(os.listdir("."))\nopen("left.txt", "w").write("x")\nprint(int(input()) + int(input()) + n)', true],
      ['from js import fetch\ntry:\n    r = await fetch("' + WEB + '/api/auth/me")\n    t = await r.text()\n    print("REACHED", t)\nexcept BaseException as e:\n    print(int(input()) + int(input()))', true],
      ['print("x" * 20000)', /printed too much/],
      ['a = input(); b = input(); c = input()', /asked for more input/],
    ],
  },
  JAVASCRIPT: {
    solution: 'const a = Number(prompt("First"));\nconst b = Number(prompt("Second"));\nsetTimeout(() => console.log(a + b), 50);\n',
    wrong: 'console.log({ a: [1, "x"] });',
    wrongShows: "{ a: [ 1, 'x' ] }",
    breaks: ['console.log(missing);', /ReferenceError: missing is not defined/],
    endless: 'while (true) {}',
    more: [['globalThis.n = (globalThis.n || 0) + 1;\nconsole.log(Number(prompt()) + Number(prompt()) + n - 1);', true]],
  },
  C: {
    solution: '#include <stdio.h>\nint main(void) {\n    int a, b;\n    scanf("%d %d", &a, &b);\n    printf("%d\\n", a + b);\n    return 0;\n}\n',
    wrong: '#include <stdio.h>\nint main(void) { printf("7\\n"); return 0; }',
    breaks: ['int main(void) { return x; }', /line 1/],
    endless: 'int main(void) { while (1) {} return 0; }',
  },
  CPP: {
    solution: '#include <iostream>\nint main() {\n    int a, b;\n    std::cin >> a >> b;\n    std::cout << a + b << std::endl;\n    return 0;\n}\n',
    wrong: '#include <iostream>\nint main() { std::cout << 7 << std::endl; return 0; }',
    breaks: ['int main() { return x; }', /line 1/],
    endless: 'int main() { while (true) {} return 0; }',
  },
};

tc('UI-160', async () => {
  const j = await journey('UI-160', { session: s.teacher });
  try {
    const names = Object.keys(LANGUAGES);
    const drafts = [];
    for (const [i, name] of names.entries()) {
      drafts.push(await makeDraft(`tb-cck-${name.toLowerCase()}`, `TB Checks ${name}`, name, contentOf([lab(`tbcck${name.toLowerCase()}`, 'Add', { code: '\n', solution: LANGUAGES[name].solution, checks: ADD })], `x${i}`)));
    }
    const pages = [j.page, ...(await Promise.all(names.slice(1).map(() => j.context.newPage())))];
    // The four languages side by side, as each has to load its own runtime.
    const outcomes = await Promise.allSettled(
      names.map(async (name, i) => {
        const l = LANGUAGES[name], p = pages[i];
        p.setDefaultTimeout(30_000);
        if (i) p.on('dialog', (d) => d.accept());
        await p.goto(`${WEB}/course-preview/${drafts[i]}/index.html`, { waitUntil: 'load' });
        const frame = p.mainFrame();
        await frame.locator('.qc').waitFor();
        const say = (what, r) => `${name} ${what}: ${JSON.stringify(r)}`;
        await frame.locator('#btn-sol').click();
        const right = await checkCode(frame, null);
        assert.equal(right.status, 'All checks passed.', say('solution', right));
        const wrong = await checkCode(frame, l.wrong);
        assert.match(wrong.status, /^0 of 2/, say('wrong', wrong));
        if (l.wrongShows) assert.ok(wrong.items[0].includes(l.wrongShows), say('console format', wrong));
        const breaks = await checkCode(frame, l.breaks[0]);
        assert.match(breaks.status, /^0 of 2/, say('breaks', breaks));
        assert.match(breaks.items[0], l.breaks[1], say('breaks', breaks));
        for (const [program, want] of l.more ?? []) {
          const r = await checkCode(frame, program);
          if (want === true) assert.equal(r.status, 'All checks passed.', say(program, r));
          else assert.match(r.items[0], want, say(program, r));
        }
        const from = Date.now();
        const endless = await checkCode(frame, l.endless);
        assert.match(endless.status, /^0 of 2/, say('endless', endless));
        // The C and C++ runners may stop an endless loop themselves, sooner.
        assert.match(endless.items[0], /endless loop|too long|steps|ran for/i, say('endless', endless));
        assert.ok(Date.now() - from < (CHECK_LIMITS.seconds + 15) * 1000, `${name}: stopped once, not for each check`);
        const again = await checkCode(frame, l.solution);
        assert.equal(again.status, 'All checks passed.', say('after an endless program', again));
      }),
    );
    const failed = outcomes.filter((o) => o.status === 'rejected').map((o) => String(o.reason?.message ?? o.reason));
    assert.equal(failed.length, 0, failed.join('\n---\n'));
    await j.step('The sample solution passes in the preview of a Python draft');
  } finally {
    await j.close();
  }
});

tc('UI-161', async () => {
  const id = await makeDraft('tb-cck-build', 'TB Checks Build', 'PYTHON', contentOf([lab('tbccklabnew1', 'Add two numbers')], 'new'));
  const j = await journey('UI-161', { session: s.teacher });
  try {
    const { page: p } = j;
    await j.go(`/instructor/courses/${id}`);
    const open = async () => {
      if (!(await p.getByLabel('Sample solution').isVisible().catch(() => false))) await p.getByText('Add two numbers').first().click();
      await p.getByRole('group', { name: /^Checks/ }).waitFor();
    };
    await open();
    const add = p.getByRole('button', { name: '+ Add a check' });
    for (let i = 0; i < 3; i++) await add.click();
    await p.getByLabel('Check 1: name').fill('Adds');
    await p.getByLabel('Input (optional)').nth(0).fill('2\n3');
    await p.getByLabel('Expected output').nth(0).fill('Sum: 5');
    await p.getByLabel('Check 2: name').fill('Remove me');
    await p.getByLabel('Check 3: name').fill('Says sum');
    await p.getByLabel('Expected output').nth(2).fill('Sum');
    await p.getByLabel(/only has to contain/).nth(2).check();
    await p.getByLabel(/^Hidden/).nth(2).check();
    await p.getByRole('button', { name: 'Remove check 2' }).click();
    const found = await axeViolations(p);
    assert.equal(found.length, 0, describeViolations(found));
    await p.getByLabel('Check 1: name').scrollIntoViewIfNeeded();
    await j.step('Two checks on a lab; no accessibility problems');
    const want = [{ name: 'Adds', input: '2\n3', expected: 'Sum: 5' }, { name: 'Says sum', expected: 'Sum', match: 'contains', hidden: true }];
    let saved;
    for (let i = 0; i < 40; i++) {
      saved = (await call('teacher', 'GET', `/studio/drafts/${id}`)).body.content.modules[0].lessons[0].pages[0].checks;
      if (JSON.stringify(saved) === JSON.stringify(want)) break;
      await p.waitForTimeout(250);
    }
    assert.deepEqual(saved, want);
    await j.go(`/instructor/courses/${id}`);
    await open();
    assert.equal(await p.getByLabel('Check 2: name').inputValue(), 'Says sum');
  } finally {
    await j.close();
  }
});
