/**
 * Admin › Site content (FR-ADM-010): the home page's banners and featured courses, and landing pages for search
 * engines (API-STC-01 to API-STC-04, UI-119, UI-120).
 *
 * The site's own banners and featured courses are read first and put back afterwards. Courses, a category and landing
 * pages are named tb-stc-* and are deleted, with the audit log entries made here.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { TEST_FINANCE, TEST_MODERATOR, TEST_SUPER_ADMIN } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, login, prisma, WEB } from './helpers.mjs';

const A = 'tb-stc-a';
const B = 'tb-stc-b';
const C = 'tb-stc-c';
const DRAFT = 'tb-stc-draft';
const CAT = 'tb-stc-category';
const ACTIONS = ['banner.create', 'banner.update', 'banner.delete', 'banner.reorder', 'featured.update', 'landing-page.create', 'landing-page.update', 'landing-page.delete'];
const s = {};
const ids = {};
let own = null;
const started = new Date();

const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const ROOT = '/admin/site-content';
const home = () => ok(null, 'GET', '/catalog/home');
const slugs = (list) => list.map((c) => c.slug);
const banner = (title, more = {}) => ({ title, body: 'Words made by the tests.', buttonLabel: 'See it', link: `/courses?category=${CAT}`, art: 'teach', visible: true, ...more });
const page = (more = {}) => ({ heading: 'TB Site Topic', seoTitle: 'TB topic courses online', seoDescription: 'Courses made by the tests.', body: 'First words.\n\n## Why learn it\n\n<b>Plain</b> words.', category: null, courses: [], published: false, ...more });

/** The banners and featured courses as they were before the tests. */
async function putBack() {
  if (!own) return;
  await prisma.$transaction([
    prisma.homeBanner.deleteMany(),
    prisma.homeBanner.createMany({ data: own.banners }),
    prisma.featuredCourse.deleteMany(),
    prisma.featuredCourse.createMany({ data: own.featured }),
  ]);
}
const removeAll = async () => {
  await prisma.landingPage.deleteMany({ where: { slug: { startsWith: 'tb-stc' } } });
  await prisma.course.deleteMany({ where: { slug: { startsWith: 'tb-stc' } } });
  await prisma.category.deleteMany({ where: { slug: CAT } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  own = { banners: await prisma.homeBanner.findMany(), featured: await prisma.featuredCourse.findMany() };
  for (const [key, who] of [['finance', TEST_FINANCE], ['mod', TEST_MODERATOR], ['admin', TEST_SUPER_ADMIN]]) {
    const res = await login(who.email, who.password);
    s[key] = res.session.value;
    ids[key] = res.body.user.id;
  }
  s.learner = (await createAccount('stc-learner')).session;
  const teacher = await createAccount('stc-teacher');
  await prisma.user.update({ where: { id: teacher.user.id }, data: { name: 'TB Site Teacher', roles: ['LEARNER', 'INSTRUCTOR'] } });
  const cat = await prisma.category.create({ data: { slug: CAT, name: 'TB Site Topics', position: 999 } });
  for (const [slug, title, status, learners] of [[A, 'TB Site Alpha', 'PUBLISHED', 1], [B, 'TB Site Beta', 'PUBLISHED', 5], [C, 'TB Site Gamma', 'PUBLISHED', 3], [DRAFT, 'TB Site Draft', 'DRAFT', 0]]) {
    const row = await prisma.course.create({ data: { slug, title, status, publishedAt: status === 'PUBLISHED' ? new Date('2020-01-01') : null, enrollmentCount: learners, categoryId: cat.id, instructorId: teacher.user.id } });
    ids[slug] = row.id;
  }
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await putBack();
  await prisma.auditLog.deleteMany({ where: { action: { in: ACTIONS }, actorId: { in: [ids.mod, ids.admin].filter(Boolean) }, createdAt: { gte: started } } });
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-STC-01', async () => {
  const before = await home();
  const routes = [
    ['GET', ROOT],
    ['POST', `${ROOT}/banners`, banner('TB no')],
    ['PUT', `${ROOT}/banners/order`, { ids: [] }],
    ['PATCH', `${ROOT}/banners/x`, banner('TB no')],
    ['DELETE', `${ROOT}/banners/x`],
    ['PUT', `${ROOT}/featured`, { courses: [] }],
    ['POST', `${ROOT}/pages`, { slug: 'tb-stc-no', ...page() }],
    ['GET', `${ROOT}/pages/tb-stc-no/preview`],
    ['PATCH', `${ROOT}/pages/x`, page()],
    ['DELETE', `${ROOT}/pages/x`],
  ];
  for (const [method, path, body] of routes) {
    assert.equal((await call(null, method, path, body)).status, 401, `guest ${method} ${path}`);
    for (const who of ['learner', 'finance']) assert.deepEqual([(await call(who, method, path, body)).status], [403], `${who} ${method} ${path}`);
  }
  assert.deepEqual((await home()).banners, before.banners);
  for (const who of ['mod', 'admin']) assert.ok((await ok(who, 'GET', ROOT)).banners.length > 0);
});

tc('API-STC-02', async () => {
  const start = await ok('mod', 'GET', ROOT);
  // Every field is checked, and nothing is saved.
  for (const [change, message] of [[{ title: '  ' }, /title/], [{ title: 'x'.repeat(81) }, /80/], [{ link: 'https://evil.example' }, /starting with/], [{ link: '//evil.example' }, /starting with/], [{ link: 'javascript:alert(1)' }, /starting with/]]) {
    const res = await call('mod', 'POST', `${ROOT}/banners`, banner('TB bad', change));
    assert.deepEqual([res.status, res.body.code], [400, 'SITE_CONTENT_INVALID'], JSON.stringify(change));
    assert.match(res.body.message, message);
  }
  assert.equal((await call('mod', 'POST', `${ROOT}/banners`, banner('TB bad', { art: 'cat' }))).status, 400);
  assert.equal((await ok('mod', 'GET', ROOT)).banners.length, start.banners.length);

  // Added last, on the home page at once.
  let board = await ok('mod', 'POST', `${ROOT}/banners`, banner('  TB   Banner one '));
  const one = board.banners.at(-1);
  assert.equal(one.title, 'TB Banner one');
  assert.equal((await home()).banners.at(-1).title, 'TB Banner one');
  // First in the order; an order that leaves one out is refused.
  const order = [one.id, ...board.banners.filter((b) => b.id !== one.id).map((b) => b.id)];
  assert.equal((await call('mod', 'PUT', `${ROOT}/banners/order`, { ids: order.slice(1) })).body.code, 'SITE_CONTENT_CHANGED');
  assert.equal((await call('mod', 'PUT', `${ROOT}/banners/order`, { ids: [one.id, ...order.slice(0, -1)] })).body.code, 'SITE_CONTENT_CHANGED', 'one twice');
  board = await ok('mod', 'PUT', `${ROOT}/banners/order`, { ids: order });
  assert.deepEqual(board.banners.map((b) => b.id), order);
  assert.equal((await home()).banners[0].id, one.id);
  // Changed, then hidden: it leaves the home page and stays in the list.
  await ok('admin', 'PATCH', `${ROOT}/banners/${one.id}`, banner('TB Banner two'));
  assert.equal((await home()).banners[0].title, 'TB Banner two');
  await ok('mod', 'PATCH', `${ROOT}/banners/${one.id}`, banner('TB Banner two', { visible: false }));
  assert.ok(!(await home()).banners.some((b) => b.id === one.id));
  assert.equal((await call('mod', 'PATCH', `${ROOT}/banners/nothing`, banner('TB x'))).status, 404);

  // At most eight.
  for (let n = board.banners.length; n < 8; n++) await ok('mod', 'POST', `${ROOT}/banners`, banner(`TB Fill ${n}`, { visible: false }));
  const full = await call('mod', 'POST', `${ROOT}/banners`, banner('TB Ninth'));
  assert.deepEqual([full.status, full.body.code], [409, 'SITE_CONTENT_LIMIT']);
  // The last one showing can be neither hidden nor deleted, also when two people hide the last two at once.
  const all = (await ok('mod', 'GET', ROOT)).banners;
  const { id: _, ...first } = all[1];
  const { id: __, ...second } = all[2];
  await prisma.homeBanner.updateMany({ data: { visible: false } });
  await prisma.homeBanner.updateMany({ where: { id: { in: [all[1].id, all[2].id] } }, data: { visible: true } });
  const both = await Promise.all([call('mod', 'PATCH', `${ROOT}/banners/${all[1].id}`, { ...first, visible: false }), call('admin', 'PATCH', `${ROOT}/banners/${all[2].id}`, { ...second, visible: false })]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  const left = (await home()).banners;
  assert.equal(left.length, 1);
  assert.equal((await call('mod', 'DELETE', `${ROOT}/banners/${left[0].id}`)).body.code, 'LAST_BANNER');
  // A hidden one can go. The audit log has each change with what was there before.
  await ok('mod', 'DELETE', `${ROOT}/banners/${one.id}`);
  const log = await prisma.auditLog.findMany({ where: { targetId: one.id }, orderBy: { createdAt: 'asc' } });
  assert.deepEqual(log.map((l) => l.action), ['banner.create', 'banner.update', 'banner.update', 'banner.delete']);
  assert.deepEqual([log[1].before.title, log[1].after.title, log[1].actorId], ['TB Banner one', 'TB Banner two', ids.admin]);
  const shown = await ok('admin', 'GET', `/admin/audit?target=${one.id}`);
  assert.deepEqual([shown.entries[0].label, shown.entries[0].target.label, shown.entries[0].target.type], ['Home page banner deleted', 'TB Banner two (deleted)', 'Home banner']);
  await putBack();
  assert.deepEqual((await ok('mod', 'GET', ROOT)).banners, start.banners);
});

tc('API-STC-03', async () => {
  let board = await ok('mod', 'PUT', `${ROOT}/featured`, { courses: [C, A, C] });
  assert.deepEqual(slugs(board.featured), [C, A], 'in the order given, each once');
  let row = (await home()).featured;
  assert.deepEqual(row.map((c) => [c.slug, c.title, c.instructor]), [[C, 'TB Site Gamma', 'TB Site Teacher'], [A, 'TB Site Alpha', 'TB Site Teacher']]);
  // Unpublished and unknown courses are refused, and so are more than ten; the row stays as it was.
  for (const slug of [DRAFT, 'tb-stc-nothing']) {
    const res = await call('mod', 'PUT', `${ROOT}/featured`, { courses: [A, slug] });
    assert.deepEqual([res.status, res.body.code], [400, 'SITE_CONTENT_UNKNOWN_COURSE']);
    assert.match(res.body.message, new RegExp(slug));
  }
  assert.equal((await call('mod', 'PUT', `${ROOT}/featured`, { courses: Array.from({ length: 11 }, (_, i) => `c${i}`) })).body.code, 'SITE_CONTENT_LIMIT');
  assert.deepEqual(slugs((await home()).featured), [C, A]);
  // A course unpublished later leaves the home page but keeps its place, also through another change.
  await prisma.course.update({ where: { id: ids[C] }, data: { status: 'UNPUBLISHED' } });
  assert.deepEqual(slugs((await home()).featured), [A]);
  board = await ok('mod', 'PUT', `${ROOT}/featured`, { courses: [C, B, A] });
  assert.deepEqual(board.featured.map((c) => [c.slug, c.published]), [[C, false], [B, true], [A, true]]);
  await prisma.course.update({ where: { id: ids[C] }, data: { status: 'PUBLISHED' } });
  row = (await home()).featured;
  assert.deepEqual(slugs(row), [C, B, A]);
  const last = await prisma.auditLog.findFirst({ where: { action: 'featured.update', actorId: ids.mod }, orderBy: { createdAt: 'desc' } });
  assert.deepEqual([last.before.courses, last.after.courses], [[C, A], [C, B, A]]);
  // Emptied, the row is empty.
  await ok('mod', 'PUT', `${ROOT}/featured`, { courses: [] });
  assert.deepEqual((await home()).featured, []);
});

tc('API-STC-04', async () => {
  const SLUG = 'tb-stc-topic';
  const at = `/catalog/pages/${SLUG}`;
  assert.equal((await call('mod', 'POST', `${ROOT}/pages`, { slug: 'Bad Address', ...page() })).body.code, 'SITE_CONTENT_INVALID');
  assert.match((await call('mod', 'POST', `${ROOT}/pages`, { slug: SLUG, ...page({ published: true }) })).body.message, /category or some courses/);
  assert.equal((await call('mod', 'POST', `${ROOT}/pages`, { slug: SLUG, ...page({ category: 'tb-stc-nothing' }) })).body.code, 'SITE_CONTENT_UNKNOWN_CATEGORY');
  assert.equal((await call('mod', 'POST', `${ROOT}/pages`, { slug: SLUG, ...page({ courses: [DRAFT] }) })).body.code, 'SITE_CONTENT_UNKNOWN_COURSE');

  // Not published: only the staff preview finds it, and the site answers 404 without its words.
  let board = await ok('mod', 'POST', `${ROOT}/pages`, { slug: SLUG, ...page({ category: CAT, courses: [C] }) });
  const mine = board.pages.find((p) => p.slug === SLUG);
  assert.equal((await call(null, 'GET', at)).status, 404);
  assert.equal((await call('learner', 'GET', `${ROOT}/pages/${SLUG}/preview`)).status, 403);
  assert.equal((await ok('mod', 'GET', `${ROOT}/pages/${SLUG}/preview`)).published, false);
  const hidden = await fetch(`${WEB}/topics/${SLUG}`);
  assert.equal(hidden.status, 404);
  // The menu names the category "TB Site Topics"; the page's own words are nowhere.
  const nothing = await hidden.text();
  for (const words of [/TB Site Topic(?!s)/, /Why learn it/, /First words/, /TB topic courses online/]) assert.ok(!words.test(nothing), `${words} is in the 404 page: ${nothing.slice(Math.max(0, nothing.search(words) - 60), nothing.search(words) + 60)}`);
  assert.equal((await call('admin', 'POST', `${ROOT}/pages`, { slug: SLUG, ...page() })).body.code, 'LANDING_ADDRESS_TAKEN');

  // Published: the chosen course first, then the category's others, most learners first; never the draft.
  await ok('mod', 'PATCH', `${ROOT}/pages/${mine.id}`, page({ category: CAT, courses: [C], published: true }));
  const shown = await ok(null, 'GET', at);
  assert.deepEqual(slugs(shown.courses), [C, B, A]);
  assert.deepEqual(shown.category, { slug: CAT, name: 'TB Site Topics' });
  // The page itself is made on the server, with its title and description, and its text is not HTML.
  const res = await fetch(`${WEB}/topics/${SLUG}`);
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.match(html, /<title>TB topic courses online \| Qademy<\/title>/);
  assert.match(html, /<meta name="description" content="Courses made by the tests\."/);
  assert.match(html, /<h1[^>]*>TB Site Topic<\/h1>/);
  assert.match(html, /<h2[^>]*>Why learn it<\/h2>/);
  assert.match(html, /&lt;b&gt;Plain&lt;\/b&gt; words\./);
  assert.doesNotMatch(html, /<meta name="robots" content="noindex/);

  // The address stays, whatever is sent.
  await ok('mod', 'PATCH', `${ROOT}/pages/${mine.id}`, { ...page({ heading: 'TB New heading', courses: [A], published: true }), slug: 'tb-stc-other' });
  assert.deepEqual([(await ok(null, 'GET', at)).heading, slugs((await ok(null, 'GET', at)).courses)], ['TB New heading', [A]]);
  assert.equal((await call(null, 'GET', '/catalog/pages/tb-stc-other')).status, 404);
  // Unpublished again, then deleted.
  await ok('mod', 'PATCH', `${ROOT}/pages/${mine.id}`, page());
  assert.equal((await call(null, 'GET', at)).status, 404);
  board = await ok('mod', 'DELETE', `${ROOT}/pages/${mine.id}`);
  assert.ok(!board.pages.some((p) => p.slug === SLUG));
  assert.equal((await call('mod', 'DELETE', `${ROOT}/pages/${mine.id}`)).status, 404);
  const log = await prisma.auditLog.findMany({ where: { targetId: mine.id }, orderBy: { createdAt: 'asc' } });
  assert.deepEqual(log.map((l) => l.action), ['landing-page.create', 'landing-page.update', 'landing-page.update', 'landing-page.update', 'landing-page.delete']);
  assert.deepEqual([log.at(-1).before.heading, log[1].before.courses], ['TB Site Topic', [C]]);
});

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
const accessible = async (p) => {
  await settle(p);
  const found = await axeViolations(p);
  assert.deepEqual(found, [], describeViolations(found));
};

tc('UI-119', async () => {
  await run('UI-119', { session: s.mod }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/admin');
    await main.getByRole('link', { name: /^Site content/ }).click();
    await main.getByRole('heading', { name: 'Site content', level: 1 }).waitFor();
    await main.getByRole('button', { name: '+ Banner' }).click();
    const form = main.getByRole('form', { name: 'New banner' });
    await form.getByLabel('Title').fill('TB Spring of learning');
    await form.getByLabel('Text').fill('Start something new this week.');
    await form.getByLabel('Button', { exact: true }).fill('See the courses');
    await form.getByLabel('Button’s link').fill('https://evil.example');
    await form.getByLabel('Certificate').check();
    await form.getByRole('button', { name: 'Save' }).click();
    await main.getByRole('alert').filter({ hasText: 'The link has to be a page on Qademy' }).waitFor();
    await accessible(p);
    await j.step('A new banner; a link to another site is refused');
    await form.getByLabel('Button’s link').fill(`/courses?category=${CAT}`);
    await form.getByRole('button', { name: 'Save' }).click();
    await main.getByRole('status').filter({ hasText: 'Saved the banner “TB Spring of learning”.' }).waitFor();
    const banners = main.getByRole('list', { name: 'Home page banners' });
    const n = await banners.getByRole('listitem').count();
    for (let i = n - 1; i > 0; i--) {
      await main.getByRole('button', { name: 'Move TB Spring of learning up' }).click();
      await main.getByRole('status').filter({ hasText: `“TB Spring of learning” is now ${i} of ${n}.` }).waitFor();
    }

    const picker = main.getByRole('group', { name: 'Featured courses' });
    for (const title of ['TB Site Alpha', 'TB Site Beta']) {
      await picker.getByLabel('Find a course to add').fill(title);
      await picker.getByRole('button', { name: 'Find' }).click();
      await picker.getByRole('button', { name: `Add ${title}` }).click();
    }
    await picker.getByRole('button', { name: 'Move TB Site Beta up' }).click();
    await main.getByRole('button', { name: 'Save featured courses' }).click();
    await main.getByRole('status').filter({ hasText: 'Saved the featured courses.' }).waitFor();
    await accessible(p);
    await j.step('The banner is first, and two courses are featured', { fullPage: true });

    await j.go('/');
    await main.getByRole('heading', { name: 'TB Spring of learning', level: 1 }).waitFor();
    const row = main.getByRole('list', { name: 'Featured courses' });
    await row.getByRole('link', { name: 'TB Site Beta', exact: true }).waitFor();
    assert.deepEqual(await row.getByRole('heading', { level: 3 }).allInnerTexts(), ['TB Site Beta', 'TB Site Alpha']);
    await accessible(p);
    await j.step('The home page shows both at once', { fullPage: true });
    await main.getByRole('link', { name: 'See the courses' }).click();
    await p.waitForURL(new RegExp(`category=${CAT}`));

    await j.go('/admin/site-content');
    await main.getByRole('button', { name: 'Delete TB Spring of learning' }).click();
    await main.getByRole('button', { name: 'Yes, delete TB Spring of learning' }).click();
    await main.getByRole('status').filter({ hasText: 'Deleted the banner “TB Spring of learning”.' }).waitFor();
    await j.step('The banner is deleted after asking once more');
  });
  await putBack();
});

tc('UI-120', async () => {
  await run('UI-120', { session: s.mod }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/admin/site-content');
    await main.getByRole('button', { name: '+ Landing page' }).click();
    const form = main.getByRole('form', { name: 'New landing page' });
    await form.getByLabel('Heading').fill('Tb Stc learn topics');
    assert.equal(await form.getByLabel('Address').inputValue(), 'tb-stc-learn-topics');
    await form.getByLabel('Title for search engines').fill('Learn topics online');
    await form.getByLabel('Description for search engines').fill('Practical courses on topics.');
    await form.getByLabel('Text').fill('Learn topics step by step.\n\n## Where to start\n\nWith the first course.');
    await form.getByLabel('Then the courses in').selectOption(CAT);
    await accessible(p);
    await j.step('A new landing page: its address follows the heading', { fullPage: true });
    await form.getByRole('button', { name: 'Save' }).click();
    await main.getByRole('status').filter({ hasText: 'It is not published.' }).waitFor();
    await main.getByRole('link', { name: 'Preview /topics/tb-stc-learn-topics' }).click();
    await main.getByText('Not published: only admins and content moderators can see this page.').waitFor();
    await main.getByRole('heading', { name: 'Where to start', level: 2 }).waitFor();
    await accessible(p);
    await j.step('The preview before publishing, for staff only');

    await main.getByRole('link', { name: 'Edit it in Site content' }).click();
    await main.getByRole('button', { name: 'Edit Tb Stc learn topics' }).click();
    const edit = main.getByRole('form', { name: 'Edit Tb Stc learn topics' });
    await edit.getByLabel('Published: anyone can open it').check();
    await edit.getByRole('button', { name: 'Save' }).click();
    await main.getByRole('status').filter({ hasText: 'It is at /topics/tb-stc-learn-topics.' }).waitFor();
    const guest = await journey('UI-120', { joins: j });
    try {
      await guest.go('/topics/tb-stc-learn-topics');
      const seen = guest.page.getByRole('main');
      await seen.getByRole('heading', { name: 'Tb Stc learn topics', level: 1 }).waitFor();
      await seen.getByRole('link', { name: 'TB Site Beta', exact: true }).waitFor();
      assert.equal(await guest.page.title(), 'Learn topics online | Qademy');
      assert.equal(await seen.getByText('Not published', { exact: false }).count(), 0);
      await accessible(guest.page);
      await guest.step('A guest reads the published page and its courses', { fullPage: true });
    } finally {
      await guest.close();
    }
  });
});
