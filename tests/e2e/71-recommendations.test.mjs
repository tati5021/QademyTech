/**
 * Course recommendations (FR-DSC-008) (API-REC-01, API-REC-02, UI-139).
 *
 * Courses (tb-rec-*) in their own categories, an instructor and throwaway learners are made directly in the database;
 * everything is deleted afterwards. Other published courses may be suggested too, so the tests look at these only.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, prisma } from './helpers.mjs';

const s = {};
const people = {};
const ids = {};
const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const suggested = async (who) => (await ok(who, 'GET', '/catalog/recommendations')).courses.filter((c) => c.slug.startsWith('tb-rec-')).map((c) => [c.slug.slice(7), c.reason.kind, c.reason.name]);
const enrol = (who, slug, extra = {}) => prisma.enrollment.create({ data: { userId: people[who].id, courseId: ids[slug], ...extra } });

const removeAll = async () => {
  const cid = (await prisma.course.findMany({ where: { slug: { startsWith: 'tb-rec-' } }, select: { id: true } })).map((c) => c.id);
  await prisma.enrollment.deleteMany({ where: { courseId: { in: cid } } });
  await prisma.course.deleteMany({ where: { id: { in: cid } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-rec-' }, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-rec-' } } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  for (const key of ['teacher', 'ann', 'bob', 'ui', 'l0', 'l1', 'l2']) {
    const a = await createAccount(`rec-${key}`);
    s[key] = a.session;
    people[key] = { id: a.user.id };
  }
  await prisma.user.update({ where: { id: people.teacher.id }, data: { name: 'TB Rec Teacher', roles: ['LEARNER', 'INSTRUCTOR'] } });
  const top = await prisma.category.create({ data: { slug: 'tb-rec-top', name: 'Tb Rec Crafts', position: 999 } });
  const sub = {};
  for (const name of ['Weaving', 'Pottery']) sub[name] = (await prisma.category.create({ data: { slug: `tb-rec-${name.toLowerCase()}`, name: `Tb ${name}`, parentId: top.id } })).id;
  for (const [slug, title, cat, extra = {}] of [
    ['weave-1', 'TB Weaving 1', 'Weaving'],
    ['weave-2', 'TB Weaving 2', 'Weaving', { level: 'INTERMEDIATE', stats: { prerequisites: ['tb-rec-weave-1'] } }],
    ['pots', 'TB Pots', 'Pottery'],
    ['glaze', 'TB Glazes', 'Pottery', { priceMinor: 49900 }],
    ['hindi', 'TB Pots in Hindi', 'Pottery', { language: 'hi' }],
    ['draft', 'TB Pottery Draft', 'Pottery', { status: 'DRAFT' }],
  ])
    ids[slug] = (
      await prisma.course.create({
        data: { slug: `tb-rec-${slug}`, title, level: 'BEGINNER', status: 'PUBLISHED', publishedAt: new Date(), priceMinor: 0, categoryId: sub[cat], instructorId: people.teacher.id, ...extra },
        select: { id: true },
      })
    ).id;
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-REC-01', async () => {
  assert.equal((await call(null, 'GET', '/catalog/recommendations')).status, 401);
  assert.deepEqual(await ok('ann', 'GET', '/catalog/recommendations'), { courses: [], hasInterests: false });

  // By interest: published courses of the subject, with the catalog's card fields and why.
  await prisma.user.update({ where: { id: people.ann.id }, data: { interests: ['tb pottery'] } });
  const list = await ok('ann', 'GET', '/catalog/recommendations');
  assert.equal(list.hasInterests, true);
  assert.deepEqual((await suggested('ann')).map(([slug]) => slug).sort(), ['glaze', 'hindi', 'pots']);
  const glaze = list.courses.find((c) => c.slug === 'tb-rec-glaze');
  assert.deepEqual([glaze.priceMinor, glaze.instructor, glaze.reason], [49900, 'TB Rec Teacher', { kind: 'interest', name: 'tb pottery' }]);

  // Only in the languages they learn in; not what they saved, take (archived too) or teach.
  await prisma.user.update({ where: { id: people.ann.id }, data: { courseLanguages: ['en'] } });
  assert.deepEqual((await suggested('ann')).map(([slug]) => slug).sort(), ['glaze', 'pots']);
  await ok('ann', 'PUT', '/wishlist/tb-rec-glaze');
  assert.deepEqual((await suggested('ann')).map(([slug]) => slug), ['pots']);
  await enrol('ann', 'pots', { archivedAt: new Date() });
  assert.deepEqual((await suggested('ann')).filter(([slug]) => slug === 'pots'), []);
  await prisma.user.update({ where: { id: people.teacher.id }, data: { interests: ['tb pottery'] } });
  assert.deepEqual(await suggested('teacher'), [], 'their own courses');
});

tc('API-REC-02', async () => {
  // The next course after one completed comes first; another subject of the category is a weaker match.
  await enrol('bob', 'weave-1', { progressPct: 100, completedAt: new Date() });
  const first = await suggested('bob');
  assert.deepEqual(first[0], ['weave-2', 'next', 'TB Weaving 1']);
  assert.deepEqual(first.find(([slug]) => slug === 'pots'), ['pots', 'area', 'Tb Rec Crafts']);

  // Two others who take both say nothing; three do.
  for (const who of ['l0', 'l1']) for (const slug of ['weave-1', 'glaze']) await enrol(who, slug);
  assert.equal((await suggested('bob')).find(([slug]) => slug === 'glaze')[1], 'area');
  for (const slug of ['weave-1', 'glaze']) await enrol('l2', slug);
  assert.deepEqual((await suggested('bob')).find(([slug]) => slug === 'glaze'), ['glaze', 'together', 'TB Weaving 1']);

  // Once taken, it goes.
  await enrol('bob', 'weave-2');
  assert.ok(!(await suggested('bob')).some(([slug]) => slug === 'weave-2'));
});

tc('UI-139', async () => {
  const j = await journey('UI-139', { session: s.ui });
  const { page: p } = j;
  try {
    const main = p.getByRole('main');
    const row = main.getByRole('region', { name: 'Recommended for you' });
    await j.go('/my-learning');
    assert.equal(await row.count(), 0);
    await j.step('A new learner has no suggestions yet, and is asked for their interests');
    await main.getByRole('link', { name: 'tell us your interests' }).click();
    await p.waitForURL(/\/account#profile$/);

    await prisma.user.update({ where: { id: people.ui.id }, data: { interests: ['Tb Pottery'] } });
    await enrol('ui', 'weave-1', { progressPct: 60 });
    await j.go('/my-learning');
    const next = row.getByRole('listitem').filter({ hasText: 'TB Weaving 2' });
    await next.getByText('Next after TB Weaving 1').waitFor();
    await row.getByRole('listitem').filter({ hasText: 'TB Glazes' }).getByText('Matches your interest in Tb Pottery').waitFor();
    await row.scrollIntoViewIfNeeded();
    await settle(p);
    let found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('My learning: recommended courses under their own, each with why', { fullPage: true });
    await j.go('/my-learning?view=archived');
    assert.equal(await row.count(), 0, 'not under Archived');

    await j.go('/');
    await row.getByText('Next after TB Weaving 1').waitFor();
    await row.scrollIntoViewIfNeeded();
    found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('The home page has the same row when signed in');
    await p.setViewportSize({ width: 360, height: 740 });
    await settle(p);
    assert.ok((await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, 'fits a phone');
    await row.scrollIntoViewIfNeeded();
    await j.step('And on a phone');
    await next.getByRole('link', { name: 'TB Weaving 2' }).click();
    await p.waitForURL(/\/courses\/tb-rec-weave-2$/);

    await j.context.clearCookies();
    await j.go('/');
    assert.equal(await row.count(), 0, 'a guest sees none');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});
