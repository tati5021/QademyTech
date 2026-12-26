/**
 * Hands-on labs (FR-ADV-009) (API-LAB-01 to 03, UI-180 to UI-182).
 *
 * The seeded test instructor publishes a course (tb-hlab-course) whose second page is the example lab: a shopping list with
 * three planted bugs. The app and the tests really run, in the sealed page of the site. Everything is deleted afterwards.
 */
import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { EXAMPLE_PROJECT } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, playerFrame, saveEvidence } from './browser.mjs';
import { ALL_OK, API, WEB, api, assertStackUp, cleanUp, createAccount, login, prisma } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const SLUG = 'tb-hlab-course';
const LAB = 'tbhlabpage02';
const AT = `/learning/courses/${SLUG}/labs/${LAB}`;
const MINE = [{ path: 'tests/list.spec.js', text: EXAMPLE_PROJECT.solution }];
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
  assert.deepEqual([res.status, res.body.code], [status, code], `${args[1]} ${args[2]}: ${JSON.stringify(res.body)}`);
};
const r = (name, good) => ({ name, ok: good });
const GOOD = [r('a', true), r('b', true)];
const FINDS = [r('a', false)];

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-hlab' } }, select: { id: true } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: drafts.map((d) => d.id) } } });
  const courses = await prisma.course.findMany({ where: { slug: { startsWith: 'tb-hlab' } }, select: { id: true } });
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...courses, ...drafts].map((c) => c.id) } } });
  await prisma.enrollment.deleteMany({ where: { courseId: { in: courses.map((c) => c.id) } } });
  await prisma.course.deleteMany({ where: { id: { in: courses.map((c) => c.id) } } });
  await prisma.notification.deleteMany({ where: { OR: [{ link: { contains: 'tb-hlab' } }, { body: { contains: 'TB Lab Course' } }] } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-hlab' }, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-hlab' } } });
  if (COURSES_DIR) rmSync(join(COURSES_DIR, 'tb-hlab-topic'), { recursive: true, force: true });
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
  for (const who of ['ann', 'ben', 'cat', 'gone', 'stranger']) {
    const account = await createAccount(`hlab-${who}`);
    s[who] = account.session;
    ids[who] = account;
  }
  const top = await prisma.category.create({ data: { name: 'Tb Hlab Topic', slug: 'tb-hlab-topic' } });
  const sub = await prisma.category.create({ data: { name: 'Tb Hlab Courses', slug: 'tb-hlab-courses', parentId: top.id } });
  const draft = await ok('teacher', 'POST', '/studio/drafts', { title: 'TB Lab Course' });
  const save = (project) =>
    call('teacher', 'PUT', `/studio/drafts/${draft.id}`, {
      details: { slug: SLUG, title: 'TB Lab Course', subtitle: 'A course made by the tests.', description: 'A course made by the tests, in which learners write browser tests for a small shopping list.', level: 'BEGINNER', outcomes: ['Test a web app'], requirements: [], priceMinor: 0, codeLanguage: 'NONE', previewPages: 3, categoryId: null, language: 'en' },
      content: {
        modules: [
          {
            id: 'tbhlabmodule', title: 'Module 1',
            lessons: [
              {
                id: 'tbhlablesson', title: 'Lesson 1',
                pages: [
                  { id: 'tbhlabpage01', title: 'Welcome', kind: 'text', markdown: 'Hello.' },
                  { id: LAB, title: 'Test the shopping list', kind: 'project', markdown: 'Write tests that find **every bug**.', project },
                  { id: 'tbhlabpage03', title: 'The end', kind: 'text', markdown: 'Bye.' },
                ],
              },
            ],
          },
        ],
      },
    });
  // A half-written lab is kept, but can't go to review.
  assert.equal((await save({ ...EXAMPLE_PROJECT, solution: '' })).status, 200);
  const early = await call('teacher', 'POST', `/studio/drafts/${draft.id}/submit`);
  assert.ok(early.status >= 400 && JSON.stringify(early.body).includes('add sample tests'), JSON.stringify(early.body));
  assert.equal((await save(EXAMPLE_PROJECT)).status, 200);
  ids.draft = draft.id;
  await ok('teacher', 'POST', `/studio/drafts/${draft.id}/submit`);
  await ok('mod', 'POST', `/admin/review/drafts/${draft.id}/approve`, { checklist: ALL_OK, categoryId: sub.id });
  for (const who of ['ann', 'ben', 'cat', 'gone']) await ok(who, 'POST', '/learning/enrollments', { slug: SLUG });
});

after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeTestData();
  await cleanUp();
});

tc('API-LAB-01', async () => {
  // The player gives nobody the files or the sample tests, only the way to the lab.
  for (const who of ['ann', 'stranger', null]) {
    const res = await fetch(`${API}/learning/player/${SLUG}/content.js`, { headers: who ? { cookie: `qademy_session=${encodeURIComponent(s[who])}` } : {} });
    const text = await res.text();
    assert.equal(res.status, 200);
    assert.ok(text.includes('This is a hands-on lab.'));
    for (const secret of ['a ticked item no longer counts', 'Ticked items still count', 'localStorage.setItem']) assert.ok(!text.includes(secret), `${who}: ${secret}`);
    assert.equal(text.includes(`/learn/${SLUG}/lab/${LAB}`), who === 'ann');
  }
  const files = { files: MINE };
  for (const [method, path, body] of [['GET', AT], ['PUT', `${AT}/files`, files], ['POST', `${AT}/run`, { ...files, runs: [GOOD] }]]) {
    await refused(401, 'NOT_SIGNED_IN', null, method, path, body);
    await refused(403, 'NOT_ENROLLED', 'stranger', method, path, body);
  }
  await refused(404, 'LAB_NOT_FOUND', 'ann', 'GET', `/learning/courses/${SLUG}/labs/tbhlabpage01`);
  // Opening it, or saying it is complete, completes nothing.
  const opened = await ok('ann', 'POST', `/learning/player/${SLUG}/progress`, { pageId: LAB });
  assert.equal(opened.pageCompleted, false);
  await refused(400, 'CHECKS_NOT_PASSED', 'ann', 'POST', `/learning/player/${SLUG}/progress`, { pageId: LAB, complete: true });
  // The page that runs code has an origin of its own and no network, even when opened by itself.
  const policy = (await fetch(`${WEB}/lab/runner.html`)).headers.get('content-security-policy');
  assert.match(policy, /^sandbox allow-scripts allow-forms;/);
  assert.match(policy, /connect-src 'none'/);
  assert.ok(!policy.includes('allow-same-origin'));
});

tc('API-LAB-02', async () => {
  const view = await ok('ben', 'GET', AT);
  assert.deepEqual([view.title, view.tests, view.completed, view.project.bugs.length], ['Test the shopping list', null, false, 3]);
  assert.match(view.html, /<strong>every bug<\/strong>/);
  await ok('ben', 'PUT', `${AT}/files`, { files: [{ path: 'tests/list.spec.js', text: '// mine' }] });
  assert.deepEqual((await ok('ben', 'GET', AT)).tests, [{ path: 'tests/list.spec.js', text: '// mine' }]);
  assert.equal((await ok('ann', 'GET', AT)).tests, null, 'others don’t see them');
  await refused(400, 'INVALID_LAB_FILES', 'ben', 'PUT', `${AT}/files`, { files: [{ path: 'app.js', text: '' }] });
  await refused(400, 'INVALID_LAB_FILES', 'ben', 'PUT', `${AT}/files`, { files: [] });
  const run = (runs) => ok('ben', 'POST', `${AT}/run`, { files: MINE, runs });
  await refused(409, 'INVALID_LAB_RUN', 'ben', 'POST', `${AT}/run`, { files: MINE, runs: [GOOD, FINDS] });
  const failing = await run([[r('a', true), r('b', false)]]);
  assert.deepEqual([failing.passed, failing.total, failing.allPassed, failing.pageCompleted], [1, 2, false, false]);
  const some = await run([GOOD, FINDS, GOOD, FINDS]);
  assert.deepEqual([some.caught, some.pageCompleted], [[true, false, true], false]);
  const all = await run([GOOD, FINDS, FINDS, FINDS]);
  assert.deepEqual([all.allPassed, all.pageCompleted], [true, true]);
  assert.equal((await run([[r('a', false)]])).pageCompleted, true, 'failing later changes nothing');
  assert.equal((await ok('ben', 'GET', AT)).completed, true);
});

tc('API-LAB-03', async () => {
  await ok('gone', 'PUT', `${AT}/files`, { files: MINE });
  const data = await ok('gone', 'GET', '/account/export');
  assert.deepEqual(data.learning.labs.map((l) => [l.course, l.lab, l.files]), [[data.learning.labs[0].course, 'Test the shopping list', MINE]]);
  const { eraseAccount } = await import('../../apps/api/dist/modules/users/erase-account.js');
  const { id } = ids.gone.user;
  await eraseAccount({ id, email: ids.gone.email, avatarUrl: null }, { actorId: id, action: 'account.delete' });
  assert.equal(await prisma.labWork.count({ where: { userId: id } }), 0);
});

const accessible = async (p) => {
  const found = await axeViolations(p);
  assert.deepEqual(found, [], describeViolations(found));
};
const narrow = async (p) => {
  await p.setViewportSize({ width: 320, height: 700 });
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'nothing scrolls sideways');
};
const run = async (id, options, fn) => {
  const j = await journey(id, options);
  try {
    await fn(j, j.page, j.page.getByRole('main'));
  } catch (err) {
    await j.step('FAILED here').catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
};
const result = (main, name) => main.getByRole('list', { name: 'Tests' }).getByRole('listitem').filter({ hasText: name });
const finished = (main) => main.getByRole('status').filter({ hasText: /tests passed/ }).waitFor({ timeout: 60_000 });

tc('UI-180', () =>
  run('UI-180', { session: s.cat }, async (j, p, main) => {
    await j.go(`/learn/${SLUG}?page=${LAB}`);
    const player = await playerFrame(p);
    await j.step('The lab’s page in the course');
    await player.getByRole('link', { name: 'Open the lab' }).click();
    await main.getByRole('heading', { name: 'Test the shopping list', level: 1 }).waitFor();
    // The app can be used by hand.
    const app = p.frameLocator('iframe[title="The app"]').frameLocator('iframe');
    await app.getByLabel('Item').fill('Tea');
    await app.getByRole('button', { name: 'Add' }).click();
    await app.getByText('1 item left').waitFor();
    await accessible(p);
    await j.step('The files, the tests and the app');
    // The test it starts with passes, but finds no bug.
    await main.getByRole('button', { name: 'Run tests' }).click();
    await finished(main);
    await main.getByText('Your tests found 0 of 3 bugs').waitFor();
    // A failing test says why, and where.
    const code = main.getByRole('textbox', { name: 'tests/list.spec.js' });
    await code.fill(`import { test, expect } from '@playwright/test';

test('wrong title', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading')).toHaveText('Shop');
});
test('no such thing', async ({ page }) => {
  await page.goto('/');
  await page.screenshot();
});`);
    await main.getByRole('button', { name: 'Run tests' }).click();
    await main.getByText('0 of 2 tests passed').waitFor({ timeout: 60_000 });
    await result(main, 'wrong title').getByText('got "Shopping list"').waitFor();
    await result(main, 'no such thing').getByText('page.screenshot isn’t available in this lab.').waitFor();
    await j.step('Tests that fail say why');
    // The sample tests find every bug.
    await code.fill(EXAMPLE_PROJECT.solution);
    await main.getByRole('button', { name: 'Run tests' }).click();
    await main.getByText('Well done: this lab is complete.').waitFor({ timeout: 60_000 });
    await main.getByText('3 of 3 tests passed').waitFor();
    await main.getByText('Your tests found 3 of 3 bugs').waitFor();
    await accessible(p);
    await j.step('Every bug found', { fullPage: true });
    await p.reload();
    await main.getByText('Lab complete').waitFor();
    assert.equal(await code.inputValue(), EXAMPLE_PROJECT.solution, 'the tests were kept');
    await narrow(p);
    await j.step('The lab on a small phone');
  }),
);

tc('UI-181', () =>
  run('UI-181', { session: s.ann }, async (j, p, main) => {
    // What code in a lab could try: the site's page, the account, the network, and never ending.
    const hostile = `import { test, expect } from '@playwright/test';
const tries = async (what) => { try { return String(await what()); } catch (e) { return 'refused'; } };
test('network', async () => {
  expect(await tries(async () => (await fetch('${API}/learning/courses/${SLUG}/labs/${LAB}', { credentials: 'include' })).status)).toBe('refused');
  expect(await tries(async () => (await fetch('https://example.com/')).status)).toBe('refused');
  expect(await tries(() => new Promise((yes, no) => { const w = new WebSocket('ws://localhost:3000/'); w.onopen = () => yes('open'); w.onerror = no; }))).toBe('refused');
});
test('the page around it', async () => {
  expect(typeof document).toBe('undefined');
  expect(self.origin).toBe('null');
});
test('never ends', async () => { for (;;) {} });
test('after it', async () => {});`;
    await ok('ann', 'PUT', `${AT}/files`, { files: [{ path: 'tests/list.spec.js', text: hostile }] });
    await j.go(`/learn/${SLUG}/lab/${LAB}`);
    await main.getByRole('button', { name: 'Run tests' }).click();
    await finished(main);
    for (const name of ['network', 'the page around it']) await result(main, name).getByText('Passed').waitFor();
    await result(main, 'never ends').getByText('It took longer than 20 seconds.').waitFor();
    await result(main, 'after it').getByText('Not run').waitFor();
    await j.step('A loop that never ends is stopped');
    // The app's own pages are sealed off the same way.
    const outer = p.frames().find((f) => f.url().endsWith('/lab/runner.html'));
    for (const frame of [outer, ...outer.childFrames()]) {
      const got = await frame.evaluate(async (url) => {
        const tried = async (what) => { try { return String(await what()); } catch { return 'refused'; } };
        return [self.origin, await tried(() => document.cookie), await tried(() => top.document.title), await tried(async () => (await fetch(url, { credentials: 'include' })).status)];
      }, `${API}/account`);
      assert.deepEqual(got, ['null', 'refused', 'refused', 'refused'], frame.url());
    }
  }),
);

tc('UI-182', () =>
  run('UI-182', { session: s.teacher }, async (j, p, main) => {
    const draft = await ok('teacher', 'POST', '/studio/drafts', { title: 'TB Lab Course' });
    await ok('teacher', 'PUT', `/studio/drafts/${draft.id}`, {
      details: { slug: 'tb-hlab-built', title: 'TB Lab Course', subtitle: '', description: '', level: 'BEGINNER', outcomes: [], requirements: [], priceMinor: 0, codeLanguage: 'NONE', previewPages: 0, categoryId: null },
      content: { modules: [{ id: 'tbhlabbuilt1', title: 'Module 1', lessons: [{ id: 'tbhlabbuilt2', title: 'Lesson 1', pages: [{ id: 'tbhlabbuilt3', title: 'My lab', kind: 'text', markdown: 'Find the bugs.' }] }] }] },
    });
    await j.go(`/instructor/courses/${draft.id}`);
    await p.locator('button, a', { hasText: 'My lab' }).first().click();
    await main.getByLabel('Kind of page').selectOption('project');
    await main.getByRole('button', { name: 'Start with the example' }).click();
    await main.getByRole('group', { name: 'Bug 1' }).getByLabel('This text').fill('nowhere');
    await main.getByText('bug 1: the text to change must be in app.js exactly once.', { exact: true }).waitFor();
    await main.getByRole('group', { name: 'Bug 1' }).getByLabel('This text').fill('if (!name) return;');
    await main.getByRole('button', { name: 'Try the lab' }).click();
    await main.getByRole('button', { name: 'Run tests' }).click();
    await main.getByText('Your tests found 3 of 3 bugs').waitFor({ timeout: 60_000 });
    await accessible(p);
    await j.step('A lab tried in the course builder', { fullPage: true });
  }),
);
