/**
 * Learning paths and their combined certificate (FR-CRT-004) (API-LPA-01 to API-LPA-04, UI-141, UI-142).
 *
 * Free one-page courses, paths and learners named tb-lpa-*; all are deleted afterwards, with the audit log entries made
 * here. This database may hold other paths, so the tests look only for their own.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { TEST_FINANCE, TEST_MODERATOR, TEST_SUPER_ADMIN } from '@qademy/db/dist/test-fixtures.js';
import { CERTIFICATE_CODE } from '@qademy/shared';
import { pdfText } from '../scripts/pdf-text.mjs';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { API, api, assertStackUp, cleanUp, createAccount, inbox, login, prisma, waitForMail } from './helpers.mjs';

const [A, B, C, DRAFT] = ['tb-lpa-a', 'tb-lpa-b', 'tb-lpa-c', 'tb-lpa-draft'];
const TITLE = { [A]: 'TB Path Alpha', [B]: 'TB Path Beta', [C]: 'TB Path Gamma', [DRAFT]: 'TB Path Draft' };
const ADMIN = '/admin/learning-paths';
const s = {};
const people = {};
const started = new Date();

const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const input = (more = {}) => ({ title: 'TB Developer', summary: 'Two courses made by the tests.', body: 'First words.\n\n## Why\n\nMore words.', courses: [B, A], published: true, ...more });
const find = (board, slug) => board.paths.find((p) => p.slug === slug);
const add = async (slug, more) => find(await ok('mod', 'POST', ADMIN, { slug, ...input(more) }), slug);
const enrol = (who, slug) => ok(who, 'POST', '/learning/enrollments', { slug });
const finish = (who, slug) => ok(who, 'POST', `/learning/player/${slug}/progress`, { pageId: 'p1' });
const view = (who, slug) => ok(who, 'GET', `/learning-paths/${slug}`);

const removePaths = () => prisma.learningPath.deleteMany({ where: { slug: { startsWith: 'tb-lpa' } } });
const removeAll = async () => {
  await removePaths();
  const cid = (await prisma.course.findMany({ where: { slug: { startsWith: 'tb-lpa-' } }, select: { id: true } })).map((c) => c.id);
  await prisma.learnerActivity.deleteMany({ where: { courseId: { in: cid } } });
  await prisma.lectureProgress.deleteMany({ where: { lecture: { section: { courseId: { in: cid } } } } });
  await prisma.enrollment.deleteMany({ where: { courseId: { in: cid } } });
  await prisma.course.deleteMany({ where: { id: { in: cid } } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  for (const [key, who] of [['mod', TEST_MODERATOR], ['finance', TEST_FINANCE], ['admin', TEST_SUPER_ADMIN]]) {
    const res = await login(who.email, who.password);
    s[key] = res.session.value;
    people[key] = { id: res.body.user.id };
  }
  for (const key of ['teacher', 'learner', 'other', 'early', 'gone', 'ui']) {
    const a = await createAccount(`lpa-${key}`);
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
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await prisma.auditLog.deleteMany({ where: { targetType: 'LearningPath', actorId: people.mod?.id, createdAt: { gte: started } } });
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-LPA-01', async () => {
  for (const [method, path, body] of [['GET', ADMIN], ['POST', ADMIN, { slug: 'tb-lpa-no', ...input() }], ['GET', `${ADMIN}/x/preview`], ['PATCH', `${ADMIN}/x`, input()], ['DELETE', `${ADMIN}/x`]]) {
    assert.equal((await call(null, method, path, body)).status, 401, `${method} ${path} signed out`);
    for (const who of ['learner', 'teacher', 'finance']) assert.equal((await call(who, method, path, body)).status, 403, `${method} ${path} as ${who}`);
  }
  const refused = async (body, status, code) => {
    const res = await call('mod', 'POST', ADMIN, body);
    assert.deepEqual([res.status, res.body.code], [status, code], JSON.stringify(res.body));
  };
  await refused({ slug: 'tb-lpa-x', ...input({ courses: [A] }) }, 400, 'LEARNING_PATH_INVALID');
  await refused({ slug: 'mine', ...input() }, 400, 'LEARNING_PATH_INVALID');
  await refused({ slug: 'tb-lpa-x', ...input({ courses: [A, DRAFT] }) }, 400, 'LEARNING_PATH_UNKNOWN_COURSE');
  assert.equal((await call('mod', 'POST', ADMIN, { slug: 'tb-lpa-x', ...input({ courses: 'all' }) })).status, 400);

  const made = await add('tb-lpa-rules', { published: false });
  assert.deepEqual([made.courses.map((c) => c.slug), made.certificates], [[B, A], 0]);
  await refused({ slug: 'tb-lpa-rules', ...input() }, 409, 'LEARNING_PATH_ADDRESS_TAKEN');
  // Unpublished: only staff can see it.
  assert.equal((await call('learner', 'GET', '/learning-paths/tb-lpa-rules')).status, 404);
  assert.equal((await ok('mod', 'GET', `${ADMIN}/tb-lpa-rules/preview`)).published, false);

  const changed = find(await ok('mod', 'PATCH', `${ADMIN}/${made.id}`, input({ title: 'TB Rules', courses: [A, C, B] })), 'tb-lpa-rules');
  assert.deepEqual([changed.title, changed.slug, changed.courses.map((c) => c.slug)], ['TB Rules', 'tb-lpa-rules', [A, C, B]]);
  assert.equal((await call('mod', 'PATCH', `${ADMIN}/nobody`, input())).status, 404);

  // A course unpublished later keeps its place, but the path isn't listed until it is back or replaced.
  const listed = async () => (await ok(null, 'GET', `/learning-paths?course=${A}`)).map((p) => p.slug);
  assert.deepEqual(await listed(), ['tb-lpa-rules']);
  await prisma.course.update({ where: { slug: C }, data: { status: 'UNPUBLISHED' } });
  assert.deepEqual(await listed(), []);
  assert.deepEqual((await view(null, 'tb-lpa-rules')).courses.map((c) => !!c.card), [true, false, true]);
  await ok('mod', 'PATCH', `${ADMIN}/${made.id}`, input({ title: 'TB Rules', courses: [C, A] }));
  await prisma.course.update({ where: { slug: C }, data: { status: 'PUBLISHED' } });

  await ok('mod', 'DELETE', `${ADMIN}/${made.id}`);
  assert.equal((await call(null, 'GET', '/learning-paths/tb-lpa-rules')).status, 404);
  const log = await prisma.auditLog.findMany({ where: { targetId: made.id }, orderBy: { createdAt: 'asc' } });
  assert.deepEqual(log.map((l) => l.action), ['learning-path.create', 'learning-path.update', 'learning-path.update', 'learning-path.delete']);
  assert.deepEqual([log[1].before.courses, log[1].after.courses], [[B, A], [A, C, B]]);
});

tc('API-LPA-02', async () => {
  const path = await add('tb-lpa-dev');
  assert.equal((await call(null, 'GET', '/learning-paths/mine')).status, 401);
  for (const slug of [A, B]) await enrol('learner', slug);
  await finish('learner', A); // in any order
  const half = await view('learner', 'tb-lpa-dev');
  assert.deepEqual([half.completed, half.certificateCode, half.courses.map((c) => [c.slug, c.progressPct, c.completed])], [1, null, [[B, 0, false], [A, 100, true]]]);
  assert.deepEqual((await ok('learner', 'GET', '/learning-paths/mine')).begun.map((p) => [p.slug, p.completed, p.courses]), [['tb-lpa-dev', 1, 2]]);
  assert.deepEqual((await view(null, 'tb-lpa-dev')).courses.map((c) => c.progressPct), [null, null], 'nobody’s progress when signed out');
  assert.equal((await view('other', 'tb-lpa-dev')).completed, 0);

  // The last course, finished by several requests at once: one certificate and one email.
  await Promise.all([1, 2, 3].map(() => finish('learner', B)));
  const own = await ok('learner', 'GET', '/learning-paths/mine');
  assert.deepEqual([own.certificates.length, own.begun], [1, []]);
  const { code } = own.certificates[0];
  assert.match(code, CERTIFICATE_CODE);
  const [mail] = await waitForMail(people.learner.email, { subject: 'Your certificate for TB Developer' });
  assert.match(mail.text, /every course in the learning path TB Developer/);
  assert.match(mail.text, new RegExp(`/certificates/${code}`));
  await view('learner', 'tb-lpa-dev');
  assert.equal((await inbox(people.learner.email)).filter((m) => m.Subject === 'Your certificate for TB Developer').length, 1);

  // Anyone can check it; it is among the learner's certificates, beside the courses' own.
  const seen = await ok(null, 'GET', `/certificates/${code}`);
  assert.deepEqual([seen.courseTitle, seen.path, seen.mine, seen.linkedIn], ['TB Developer', { slug: 'tb-lpa-dev', courses: [TITLE[B], TITLE[A]] }, false, null]);
  assert.equal((await ok('learner', 'GET', `/certificates/${code}`)).mine, true);
  assert.deepEqual((await ok('learner', 'GET', '/certificates/mine')).map((c) => c.courseTitle).sort(), ['TB Developer', TITLE[A], TITLE[B]]);
  const pdf = await fetch(`${API}/certificates/${code}/pdf`);
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  const words = pdfText(new Uint8Array(await pdf.arrayBuffer()));
  for (const want of ['TB Developer', TITLE[A], TITLE[B], code]) assert.ok(words.includes(want), want);

  // Changing or deleting the path leaves the certificate as it was earned.
  assert.equal(find(await ok('mod', 'GET', ADMIN), 'tb-lpa-dev').certificates, 1);
  await ok('mod', 'PATCH', `${ADMIN}/${path.id}`, input({ title: 'TB Changed', courses: [A, B, C] }));
  assert.equal((await view('learner', 'tb-lpa-dev')).certificateCode, code);
  await ok('mod', 'DELETE', `${ADMIN}/${path.id}`);
  const kept = await ok(null, 'GET', `/certificates/${code}`);
  assert.deepEqual([kept.courseTitle, kept.path], ['TB Developer', { slug: null, courses: [TITLE[B], TITLE[A]] }]);
});

tc('API-LPA-03', async () => {
  for (const slug of [A, B]) {
    await enrol('early', slug);
    await finish('early', slug);
  }
  // Unpublished: nothing yet. Published after they finished: it is theirs when they next look, without an email.
  const path = await add('tb-lpa-late', { title: 'TB Late', published: false });
  assert.deepEqual((await ok('early', 'GET', '/learning-paths/mine')).certificates, []);
  await ok('mod', 'PATCH', `${ADMIN}/${path.id}`, input({ title: 'TB Late' }));
  const looks = await Promise.all([1, 2, 3].map(() => ok('early', 'GET', '/learning-paths/mine')));
  assert.ok(looks.every((l) => l.certificates.length <= 1));
  assert.equal(await prisma.pathCertificate.count({ where: { userId: people.early.id } }), 1);
  assert.deepEqual((await ok('early', 'GET', '/learning-paths/mine')).certificates.map((c) => c.title), ['TB Late']);
  assert.equal((await inbox(people.early.email)).filter((m) => m.Subject.includes('TB Late')).length, 0);

  // One course missing: none.
  await enrol('other', A);
  await finish('other', A);
  assert.deepEqual((await ok('other', 'GET', '/learning-paths/mine')).certificates, []);
  await removePaths();
});

tc('API-LPA-04', async () => {
  await add('tb-lpa-gone', { title: 'TB Gone' });
  for (const slug of [A, B]) {
    await enrol('gone', slug);
    await finish('gone', slug);
  }
  const data = await ok('gone', 'GET', '/account/export');
  assert.deepEqual(data.learningPathCertificates.map((c) => [c.path, c.courses]), [['TB Gone', [TITLE[B], TITLE[A]]]]);
  const { code } = data.learningPathCertificates[0];
  await ok('gone', 'POST', '/account/delete', { password: people.gone.password });
  assert.equal(await prisma.pathCertificate.count({ where: { userId: people.gone.id } }), 0);
  assert.equal((await call(null, 'GET', `/certificates/${code}`)).status, 404);
  await removePaths();
});

const accessible = async (p) => {
  await settle(p);
  await p.waitForFunction(() => document.title !== ''); // after a link, Next.js fills it in just after the page
  const found = await axeViolations(p);
  assert.deepEqual(found, [], describeViolations(found));
};
const run = async (id, options, fn) => {
  const j = await journey(id, options);
  try {
    await fn(j, j.page, j.page.getByRole('main'));
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
};
const narrow = async (p) => {
  await p.setViewportSize({ width: 320, height: 720 });
  await accessible(p);
  assert.ok((await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, 'no sideways scroll at 320 px');
};

tc('UI-141', async () => {
  await run('UI-141', { session: s.mod }, async (j, p, main) => {
    await j.go('/admin');
    await main.getByRole('link', { name: /^Learning paths/ }).click();
    await main.getByRole('heading', { name: 'Learning paths', level: 1 }).waitFor();
    await main.getByRole('button', { name: '+ Learning path' }).click();
    const form = main.getByRole('form', { name: 'New learning path' });
    await form.getByLabel('Title').fill('Tb Lpa web developer');
    assert.equal(await form.getByLabel('Address').inputValue(), 'tb-lpa-web-developer');
    await form.getByLabel('Summary').fill('From the first page to a finished site.');
    await form.getByLabel('Text (optional)').fill('Start at the top.\n\n## Who it is for\n\nAnyone new.');
    await form.getByLabel('Published', { exact: false }).check();
    await form.getByRole('button', { name: 'Save' }).click();
    await main.getByRole('alert').filter({ hasText: 'Choose at least 2 courses' }).waitFor();
    for (const slug of [A, B]) {
      await form.getByRole('searchbox').fill(TITLE[slug]);
      await form.getByRole('button', { name: 'Find' }).click();
      await form.getByRole('button', { name: `Add ${TITLE[slug]}` }).click();
    }
    await form.getByRole('button', { name: `Move ${TITLE[B]} up` }).click();
    await accessible(p);
    await j.step('A new learning path with its courses in order', { fullPage: true });
    await form.getByRole('button', { name: 'Save' }).click();
    await main.getByRole('status').filter({ hasText: 'It is at /paths/tb-lpa-web-developer.' }).waitFor();
    await narrow(p);
    await j.step('The list of paths on a small phone');
    await p.setViewportSize({ width: 1280, height: 800 });
    await main.getByRole('link', { name: '/paths/tb-lpa-web-developer' }).click();
    await main.getByRole('heading', { name: 'Tb Lpa web developer', level: 1 }).waitFor();
    assert.deepEqual(await main.getByRole('region', { name: 'Courses' }).getByRole('heading', { level: 3 }).allInnerTexts(), [TITLE[B], TITLE[A]]);

    await j.go('/admin/learning-paths');
    await main.getByRole('button', { name: 'Delete Tb Lpa web developer' }).click();
    await main.getByRole('button', { name: 'Yes, delete Tb Lpa web developer' }).click();
    await main.getByRole('status').filter({ hasText: 'Deleted “Tb Lpa web developer”.' }).waitFor();
    const admin = await journey('UI-141', { session: s.admin, joins: j });
    try {
      await admin.go('/admin/audit');
      const log = admin.page.getByRole('main');
      await log.getByText('Learning path deleted').filter({ visible: true }).first().waitFor();
      await log.getByText('Tb Lpa web developer (deleted)').first().waitFor();
      await admin.step('A super admin sees the changes in the audit log');
    } finally {
      await admin.close();
    }
  });
});

tc('UI-142', async () => {
  await add('tb-lpa-ui', { title: 'TB Journey' });
  await enrol('ui', B);
  await finish('ui', B);
  await run('UI-142', { session: s.ui }, async (j, p, main) => {
    await j.go('/paths');
    await main.getByRole('article').filter({ hasText: 'TB Journey' }).getByText('1 of 2 courses completed').waitFor();
    await accessible(p);
    await j.step('The learning paths');
    await main.getByRole('link', { name: 'TB Journey' }).click();
    await main.getByRole('heading', { name: 'TB Journey', level: 1 }).waitFor();
    await p.waitForFunction(() => document.title === 'TB Journey | Qademy');
    assert.equal(await main.getByRole('progressbar', { name: 'Courses completed' }).getAttribute('aria-valuetext'), '1 of 2');
    await accessible(p);
    await j.step('A path with one of its two courses completed', { fullPage: true });
    await narrow(p);
    await j.step('The path on a small phone');
    await p.setViewportSize({ width: 1280, height: 800 });

    await main.getByRole('link', { name: TITLE[A] }).click();
    await main.getByRole('region', { name: 'Part of a learning path' }).getByRole('link', { name: 'TB Journey' }).waitFor();
    await enrol('ui', A);
    await finish('ui', A);

    await j.go('/my-learning');
    const mine = main.getByRole('region', { name: 'Learning paths' });
    await mine.getByRole('link', { name: 'View certificate for TB Journey' }).waitFor();
    await accessible(p);
    await mine.scrollIntoViewIfNeeded();
    await j.step('My learning shows the combined certificate');
    await mine.getByRole('link', { name: 'View certificate for TB Journey' }).click();
    await main.getByText('has successfully completed the learning path').waitFor();
    assert.deepEqual(await main.getByRole('article').getByRole('listitem').allInnerTexts(), [TITLE[B], TITLE[A]]);
    await main.getByText(/^Awarded on \d/).waitFor();
    assert.equal(await main.getByText('Instructor:').count(), 0);
    await accessible(p);
    await j.step('The combined certificate, for anyone to check', { fullPage: true });
  });
});
