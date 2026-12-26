/**
 * Skill and placement tests (FR-ADV-006) and career tracks (FR-ADV-007) (API-CAR-01 to 04, UI-177 to UI-179).
 *
 * Free one-page courses, a path, tests and tracks named tb-car-*; all are deleted afterwards, with the audit log entries
 * made here. This database may hold others, so the tests look only for their own.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { TEST_FINANCE, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { readTestQuestions, readTrackItems } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, login, prisma } from './helpers.mjs';

const [A, B, DRAFT] = ['tb-car-a', 'tb-car-b', 'tb-car-draft'];
const TITLE = { [A]: 'TB Career Alpha', [B]: 'TB Career Beta', [DRAFT]: 'TB Career Draft' };
const TESTS = '/admin/skill-tests';
const TRACKS = '/admin/career-tracks';
const QUESTIONS = `? What does \`assert\` do?
@ Basics
* SECRETRIGHT compares results
- Opens the browser

? Which two are test levels?
@ Basics
* Unit
- Lunch
* System

? What finds an element?
@ Tools
* A locator
- A report

? What makes a test wait well?
@ Tools
* Waiting for a condition
- Sleeping

? What is a flaky test?
@ Tools
* One that passes and fails without a change
- One that always fails`;
const RIGHT = [[0], [0, 2], [0], [0], [0]];
const PROJECTS = '# A test suite for a shop\nAutomate the log-in with `npm test`.\n\nThen the checkout.\n# An API test\nCheck each reply.';
const INTERVIEW = '? What makes a test flaky?\nIt depends on something it doesn’t control.\n? Why test at all?\nTo find out what is true.';
const s = {};
const people = {};
const started = new Date();
const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const refused = async (status, code, ...args) => {
  const res = await call(...args);
  assert.deepEqual([res.status, res.body.code], [status, code], `${args[1]} ${args[2]}: ${JSON.stringify(res.body)}`);
  return res.body;
};
const level = (from, name, courses) => ({ from, name, advice: `Advice for ${name}.`, courses });
const testInput = (more = {}) => ({ kind: 'PLACEMENT', title: 'TB Placement', summary: 'Made by the tests.', questions: readTestQuestions(QUESTIONS).items, levels: [level(0, 'Starter', [A, B]), level(80, 'Expert', [B])], published: true, ...more });
const trackInput = (more = {}) => ({ title: 'TB Test Engineer', summary: 'Made by the tests.', body: 'First words.\n\n## The work\n\nMore words.', paths: ['tb-car-path'], projects: readTrackItems(PROJECTS, '#', 'project').items, interview: readTrackItems(INTERVIEW, '?', 'question').items, test: 'tb-car-place', published: true, ...more });
const own = (list, slug) => list.find((x) => x.slug === slug);

const removeAll = async () => {
  await prisma.careerTrack.deleteMany({ where: { slug: { startsWith: 'tb-car' } } });
  await prisma.skillTest.deleteMany({ where: { slug: { startsWith: 'tb-car' } } });
  await prisma.learningPath.deleteMany({ where: { slug: { startsWith: 'tb-car' } } });
  const cid = (await prisma.course.findMany({ where: { slug: { startsWith: 'tb-car-' } }, select: { id: true } })).map((c) => c.id);
  await prisma.learnerActivity.deleteMany({ where: { courseId: { in: cid } } });
  await prisma.lectureProgress.deleteMany({ where: { lecture: { section: { courseId: { in: cid } } } } });
  await prisma.enrollment.deleteMany({ where: { courseId: { in: cid } } });
  await prisma.course.deleteMany({ where: { id: { in: cid } } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  for (const [key, who] of [['mod', TEST_MODERATOR], ['finance', TEST_FINANCE]]) {
    const res = await login(who.email, who.password);
    s[key] = res.session.value;
    people[key] = { id: res.body.user.id };
  }
  for (const key of ['teacher', 'learner', 'ui', 'gone']) {
    const a = await createAccount(`car-${key}`);
    s[key] = a.session;
    people[key] = { id: a.user.id, email: a.email, password: a.password };
  }
  await prisma.user.update({ where: { id: people.teacher.id }, data: { roles: ['LEARNER', 'INSTRUCTOR'] } });
  for (const [slug, title] of Object.entries(TITLE)) {
    const live = slug !== DRAFT;
    await prisma.course.create({
      data: {
        slug, title, priceMinor: 0, status: live ? 'PUBLISHED' : 'DRAFT', publishedAt: live ? new Date() : null, instructorId: people.teacher.id,
        sections: { create: [{ title: 'Basics', position: 0, lectures: { create: [{ title: 'Page 1', type: 'ARTICLE', position: 0, sourceKey: `${slug}/p1` }] } }] },
      },
    });
  }
  await ok('mod', 'POST', '/admin/learning-paths', { slug: 'tb-car-path', title: 'TB Career Path', summary: 'Two courses.', body: '', courses: [A, B], published: true });
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await prisma.auditLog.deleteMany({ where: { targetType: { in: ['LearningPath', 'SkillTest', 'CareerTrack'] }, actorId: people.mod?.id, createdAt: { gte: started } } });
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-CAR-01', async () => {
  for (const [at, body] of [[TESTS, testInput()], [TRACKS, trackInput()]]) {
    for (const [method, path, b] of [['GET', at], ['POST', at, { slug: 'tb-car-no', ...body }], ['GET', `${at}/x/preview`], ['PATCH', `${at}/x`, body], ['DELETE', `${at}/x`]]) {
      assert.equal((await call(null, method, path, b)).status, 401, `${method} ${path} signed out`);
      for (const who of ['learner', 'teacher', 'finance']) assert.equal((await call(who, method, path, b)).status, 403, `${method} ${path} as ${who}`);
    }
  }
  await refused(400, 'SKILL_TEST_INVALID', 'mod', 'POST', TESTS, { slug: 'mine', ...testInput() });
  await refused(400, 'SKILL_TEST_INVALID', 'mod', 'POST', TESTS, { slug: 'tb-car-x', ...testInput({ levels: [level(0, 'Starter', [DRAFT])] }) });
  await refused(400, 'SKILL_TEST_INVALID', 'mod', 'POST', TESTS, { slug: 'tb-car-x', ...testInput({ questions: [] }) });
  assert.equal((await call('mod', 'POST', TESTS, { slug: 'tb-car-x', ...testInput({ questions: 'all' }) })).status, 400);
  const made = own((await ok('mod', 'POST', TESTS, { slug: 'tb-car-place', ...testInput({ published: false }) })).tests, 'tb-car-place');
  assert.deepEqual(made.levels[0].courses.map((c) => [c.slug, c.published]), [[A, true], [B, true]]);
  await refused(409, 'SKILL_TEST_ADDRESS_TAKEN', 'mod', 'POST', TESTS, { slug: 'tb-car-place', ...testInput() });
  // Unpublished: only staff see it, and their results aren't kept.
  await refused(404, 'SKILL_TEST_NOT_FOUND', 'learner', 'GET', '/skill-tests/tb-car-place');
  await refused(404, 'SKILL_TEST_NOT_FOUND', 'learner', 'POST', '/skill-tests/tb-car-place/submit', { answers: RIGHT });
  assert.equal((await ok('mod', 'GET', `${TESTS}/tb-car-place/preview`)).published, false);
  assert.equal((await ok('mod', 'POST', '/skill-tests/tb-car-place/submit', { answers: RIGHT })).saved, false);
  await ok('mod', 'PATCH', `${TESTS}/${made.id}`, testInput());
  assert.ok(own(await ok(null, 'GET', '/skill-tests'), 'tb-car-place'));
  await refused(404, 'SKILL_TEST_NOT_FOUND', 'mod', 'PATCH', `${TESTS}/nobody`, testInput());

  await refused(400, 'CAREER_TRACK_INVALID', 'mod', 'POST', TRACKS, { slug: 'tb-car-track', ...trackInput({ paths: ['tb-car-nowhere'] }) });
  await refused(400, 'CAREER_TRACK_INVALID', 'mod', 'POST', TRACKS, { slug: 'tb-car-track', ...trackInput({ projects: [] }) });
  const track = own((await ok('mod', 'POST', TRACKS, { slug: 'tb-car-track', ...trackInput({ published: false }) })).tracks, 'tb-car-track');
  await refused(404, 'CAREER_TRACK_NOT_FOUND', 'learner', 'GET', '/career-tracks/tb-car-track');
  await ok('mod', 'PATCH', `${TRACKS}/${track.id}`, trackInput());
  assert.ok(own(await ok(null, 'GET', '/career-tracks'), 'tb-car-track'));
  const map = await ok(null, 'GET', '/catalog/sitemap');
  assert.ok(own(map.tests, 'tb-car-place') && own(map.tracks, 'tb-car-track'));
  const actions = (await prisma.auditLog.findMany({ where: { targetId: { in: [made.id, track.id] } }, orderBy: { createdAt: 'asc' } })).map((x) => x.action);
  assert.deepEqual(actions, ['skill-test.create', 'skill-test.update', 'career-track.create', 'career-track.update']);
});

tc('API-CAR-02', async () => {
  // The right answers are never sent.
  const view = await ok(null, 'GET', '/skill-tests/tb-car-place');
  assert.deepEqual(view.items.map((i) => i.choose), [1, 2, 1, 1, 1]);
  assert.ok(!/"answer"|"levels"/.test(JSON.stringify(view)));
  // A visitor gets a result, which isn't kept.
  const poor = await ok(null, 'POST', '/skill-tests/tb-car-place/submit', { answers: [[0], [0, 2], [], [1], []] });
  assert.deepEqual([poor.scorePct, poor.right, poor.total, poor.level, poor.saved, poor.courses.map((c) => c.slug)], [40, 2, 5, 'Starter', false, [A, B]]);
  assert.deepEqual(poor.topics, [{ topic: 'Tools', right: 0, total: 3 }, { topic: 'Basics', right: 2, total: 2 }]);
  // A learner's last result is kept, and replaced by the next.
  await ok('learner', 'POST', '/skill-tests/tb-car-place/submit', { answers: [[1], [0], [1], [1], [1]] });
  const good = await ok('learner', 'POST', '/skill-tests/tb-car-place/submit', { answers: RIGHT });
  assert.deepEqual([good.scorePct, good.level, good.saved, good.courses.map((c) => c.slug)], [100, 'Expert', true, [B]]);
  assert.deepEqual((await ok('learner', 'GET', '/skill-tests/mine')).map((x) => [x.slug, x.last.scorePct, x.last.level]), [['tb-car-place', 100, 'Expert']]);
  assert.equal((await call(null, 'GET', '/skill-tests/mine')).status, 401);
  for (const answers of [undefined, [], [[0], [0], [0], [0], [7]]]) await refused(409, 'SKILL_TEST_CHANGED', 'learner', 'POST', '/skill-tests/tb-car-place/submit', { answers });
  // A course taken out of the catalog is no longer recommended.
  await prisma.course.update({ where: { slug: A }, data: { status: 'UNPUBLISHED' } });
  assert.deepEqual((await ok(null, 'POST', '/skill-tests/tb-car-place/submit', { answers: [[], [], [], [], []] })).courses.map((c) => c.slug), [B]);
  await prisma.course.update({ where: { slug: A }, data: { status: 'PUBLISHED' } });
});

tc('API-CAR-03', async () => {
  const at = '/career-tracks/tb-car-track';
  const view = await ok('learner', 'GET', at);
  assert.deepEqual([view.paths, view.courses, view.projects, view.interview, view.pct, view.test.slug, view.pathCards.map((p) => p.slug)], [1, 2, 2, 2, null, 'tb-car-place', ['tb-car-path']]);
  const [p1, p2] = view.projectItems.map((x) => x.id);
  const [q1, q2] = view.interviewItems.map((x) => x.id);
  assert.equal((await call(null, 'POST', `${at}/progress`, { item: p1, done: true })).status, 401);
  await refused(400, 'NO_SUCH_ITEM', 'learner', 'POST', `${at}/progress`, { item: 'other', done: true });
  await refused(400, 'NO_SUCH_ITEM', 'learner', 'POST', `${at}/progress`, { item: p1 });
  for (const link of ['javascript:alert(1)', 'http://example.com']) await refused(400, 'CAREER_TRACK_INVALID', 'learner', 'POST', `${at}/progress`, { item: p1, done: true, link });
  assert.deepEqual(await ok('learner', 'GET', '/career-tracks/mine'), []);
  // Ticks at the same moment are all kept.
  await Promise.all([ok('learner', 'POST', `${at}/progress`, { item: p1, done: true, link: 'https://github.com/someone/shop' }), ok('learner', 'POST', `${at}/progress`, { item: q1, done: true }), ok('learner', 'POST', `${at}/progress`, { item: q2, done: true })]);
  const now = await ok('learner', 'GET', at);
  assert.equal(now.pct, 50); // half the projects and every question
  assert.equal(now.progress.projects[p1].link, 'https://github.com/someone/shop');
  await ok('learner', 'POST', '/learning/enrollments', { slug: A });
  await ok('learner', 'POST', `/learning/player/${A}/progress`, { pageId: 'p1' });
  assert.equal((await ok('learner', 'GET', at)).pct, 66);
  assert.equal((await ok('learner', 'POST', `${at}/progress`, { item: p1, done: false })).pct, 50);
  assert.deepEqual((await ok('learner', 'GET', '/career-tracks/mine')).map((x) => x.slug), ['tb-car-track']);
  assert.equal((await ok('teacher', 'GET', at)).pct, null);
  // Changing one project's text keeps the ticks; an unpublished test isn't shown.
  await ok('learner', 'POST', `${at}/progress`, { item: p2, done: true });
  const board = await ok('mod', 'GET', TRACKS);
  const projects = readTrackItems(PROJECTS.replace('Check each reply.', 'Check each reply twice.'), '#', 'project').items;
  await ok('mod', 'PATCH', `${TRACKS}/${own(board.tracks, 'tb-car-track').id}`, trackInput({ projects }));
  assert.ok((await ok('learner', 'GET', at)).progress.projects[p2]);
  await prisma.skillTest.update({ where: { slug: 'tb-car-place' }, data: { published: false } });
  assert.equal((await ok('learner', 'GET', at)).test, null);
  await prisma.skillTest.update({ where: { slug: 'tb-car-place' }, data: { published: true } });
});

tc('API-CAR-04', async () => {
  const track = await ok('gone', 'GET', '/career-tracks/tb-car-track');
  await ok('gone', 'POST', '/career-tracks/tb-car-track/progress', { item: track.projectItems[0].id, done: true });
  await ok('gone', 'POST', '/skill-tests/tb-car-place/submit', { answers: RIGHT });
  const data = await ok('gone', 'GET', '/account/export');
  assert.deepEqual([data.learning.skillTests[0].test, data.learning.careerTracks[0].projects[0].project], ['TB Placement', 'A test suite for a shop']);
  const { eraseAccount } = await import('../../apps/api/dist/modules/users/erase-account.js');
  await eraseAccount({ id: people.gone.id, email: people.gone.email, avatarUrl: null }, { actorId: people.gone.id, action: 'account.delete' });
  assert.equal(await prisma.skillTestResult.count({ where: { userId: people.gone.id } }), 0);
  assert.equal(await prisma.careerProgress.count({ where: { userId: people.gone.id } }), 0);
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
  } finally {
    await j.close();
  }
};

tc('UI-177', () =>
  run('UI-177', { session: s.ui }, async (j, p, main) => {
    await j.go('/skill-tests');
    await main.getByRole('link', { name: 'TB Placement' }).click();
    await main.getByRole('heading', { name: 'TB Placement', level: 1 }).waitFor();
    await accessible(p);
    await main.getByRole('radio', { name: 'SECRETRIGHT compares results' }).check();
    await main.getByRole('checkbox', { name: 'Unit' }).check();
    await main.getByRole('checkbox', { name: 'System' }).check();
    await j.step('A placement test', { fullPage: true });
    await main.getByRole('button', { name: 'See my result' }).click();
    await main.getByText('3 questions have no answer yet').waitFor();
    await main.getByRole('button', { name: 'See my result' }).click();
    await main.getByRole('heading', { name: 'Your level: Starter' }).waitFor();
    await main.getByRole('link', { name: TITLE[A] }).waitFor();
    await accessible(p);
    await j.step('The level and the courses to start with');
    await narrow(p);
    await j.step('The result on a small phone');
    await p.setViewportSize({ width: 1280, height: 800 });
    await j.go('/my-learning');
    await main.getByText('Your last result: Starter, 40%').waitFor();
    await accessible(p);
    await j.step('My learning keeps the last result');
  }),
);

tc('UI-178', () =>
  run('UI-178', { session: s.ui }, async (j, p, main) => {
    await j.go('/career-tracks');
    await main.getByRole('link', { name: 'TB Test Engineer' }).click();
    await main.getByRole('heading', { name: 'TB Test Engineer', level: 1 }).waitFor();
    await accessible(p);
    await j.step('A career track', { fullPage: true });
    const project = main.getByRole('listitem').filter({ has: p.getByRole('heading', { name: 'A test suite for a shop' }) });
    await project.getByLabel('Link to your work (optional)').fill('http://example.com/shop');
    await project.getByRole('button', { name: /^I’ve done this/ }).click();
    await project.getByRole('alert').filter({ hasText: 'must be a web address that starts with https://' }).waitFor();
    await project.getByLabel('Link to your work (optional)').fill('https://example.com/shop');
    await project.getByRole('button', { name: /^I’ve done this/ }).click();
    await project.getByRole('link', { name: 'https://example.com/shop' }).waitFor();
    await main.getByText('What makes a test flaky?').click();
    await main.getByRole('checkbox', { name: 'I can answer this' }).check();
    await main.getByText('You have done 33% of this track').waitFor();
    await accessible(p);
    await j.step('A project and a question ticked off', { fullPage: true });
    await narrow(p);
    await j.step('The track on a small phone');
  }),
);

tc('UI-179', () =>
  run('UI-179', { session: s.mod }, async (j, p, main) => {
    await j.go('/admin');
    await main.getByRole('link', { name: /^Skill tests/ }).click();
    await main.getByRole('button', { name: '+ Skill test' }).click();
    let form = main.getByRole('form', { name: 'New skill test' });
    await form.getByLabel('Title').fill('Tb car quick check');
    await form.getByLabel('Summary').fill('A quick check.');
    await form.getByLabel('Questions').fill(QUESTIONS.replace('* A locator', '- A locator'));
    await form.getByRole('button', { name: 'Save' }).click();
    await main.getByRole('alert').filter({ hasText: 'The question on line 12: mark a right choice with *.' }).waitFor();
    await form.getByLabel('Questions').fill(QUESTIONS);
    for (const n of [1, 2, 3]) await form.getByRole('group', { name: `Level ${n}`, exact: true }).getByLabel('Advice').fill('Start here.');
    const first = form.getByRole('group', { name: 'Courses to start with at level 1' });
    await first.getByRole('searchbox').fill(TITLE[A]);
    await first.getByRole('button', { name: 'Find' }).click();
    await first.getByRole('button', { name: `Add ${TITLE[A]}` }).click();
    await form.getByRole('checkbox', { name: /^Published/ }).check();
    await accessible(p);
    await j.step('A new skill test', { fullPage: true });
    await form.getByRole('button', { name: 'Save' }).click();
    await main.getByRole('status').filter({ hasText: 'It is at /skill-tests/tb-car-quick-check.' }).waitFor();

    await j.go('/admin/career-tracks');
    await main.getByRole('button', { name: '+ Career track' }).click();
    form = main.getByRole('form', { name: 'New career track' });
    await form.getByLabel('Job role').fill('Tb car role');
    await form.getByLabel('Summary').fill('A role.');
    await form.getByLabel('Test to begin with (optional)').selectOption('tb-car-quick-check');
    await form.getByLabel('Add a learning path').selectOption('tb-car-path');
    await form.getByLabel('Projects').fill(PROJECTS);
    await form.getByRole('checkbox', { name: /^Published/ }).check();
    await form.getByRole('button', { name: 'Save' }).click();
    await main.getByRole('alert').filter({ hasText: 'one interview question' }).waitFor();
    await form.getByLabel('Interview questions').fill(INTERVIEW);
    await accessible(p);
    await j.step('A new career track', { fullPage: true });
    await form.getByRole('button', { name: 'Save' }).click();
    await main.getByRole('status').filter({ hasText: 'It is at /career-tracks/tb-car-role.' }).waitFor();
    await narrow(p);
    await j.step('The list on a small phone');
    await p.setViewportSize({ width: 1280, height: 800 });
    await main.getByRole('button', { name: 'Delete Tb car role' }).click();
    await main.getByRole('button', { name: 'Yes, delete Tb car role' }).click();
    await main.getByRole('status').filter({ hasText: 'Deleted “Tb car role”.' }).waitFor();
  }),
);
