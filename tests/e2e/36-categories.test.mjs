/**
 * Categories and subcategories (FR-ADM-002): adding, renaming, moving and ordering them, and what learners then see in
 * the catalog, search and the Explore menu (API-ADM-10 to API-ADM-13, UI-75, UI-76, UI-124).
 *
 * Uses the seeded test instructor and moderator. Categories and courses are named Tb Cat… / tb-cat… and are removed
 * afterwards; the order of the other categories is put back as it was.
 */
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR, TEST_SUPER_ADMIN } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { ALL_OK, api, assertStackUp, cleanUp, createAccount, login, prisma, WEB } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const NO_DIR = 'COURSES_DIR is not set, so a course cannot be published';
const rid = () => Math.random().toString(36).slice(2, 14).padEnd(12, 'f');

const s = {};
const users = {};
let positions = [];
const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[0]} ${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const all = (list) => list.flatMap((c) => [c, ...c.children]);
const find = (list, name) => all(list).find((c) => c.name === name);
const list = () => ok('mod', 'GET', '/admin/categories');
const add = async (name, parentId) => find(await ok('mod', 'POST', '/admin/categories', { name, ...(parentId ? { parentId } : {}) }), name.trim().replace(/\s+/g, ' '));
const order = (parentId, ids, who = 'mod') => call(who, 'PUT', '/admin/categories/order', { parentId, ids });

/** A published one-page course in a subcategory. */
async function publish(slug, title, categoryId) {
  const { id } = await ok('teacher', 'POST', '/studio/drafts', { title });
  const details = {
    slug, title, subtitle: 'A course in a test category.', description: 'A course made by the tests, to see its category change.',
    level: 'BEGINNER', outcomes: ['Find the category'], requirements: [], priceMinor: 0, codeLanguage: 'NONE', previewPages: 1, categoryId,
  };
  const content = { modules: [{ id: rid(), title: 'Basics', lessons: [{ id: rid(), title: 'Start', pages: [{ id: rid(), title: 'Welcome', kind: 'text', markdown: 'Hello.' }] }] }] };
  await ok('teacher', 'PUT', `/studio/drafts/${id}`, { details, content });
  await ok('teacher', 'POST', `/studio/drafts/${id}/submit`);
  await ok('mod', 'POST', `/admin/review/drafts/${id}/approve`, { checklist: ALL_OK, categoryId });
}

async function removeTestData() {
  const where = { slug: { startsWith: 'tb-cat' } };
  const drafts = (await prisma.courseDraft.findMany({ where, select: { id: true } })).map((d) => d.id);
  const courses = (await prisma.course.findMany({ where, select: { id: true } })).map((c) => c.id);
  const categories = (await prisma.category.findMany({ where, select: { id: true } })).map((c) => c.id);
  await prisma.auditLog.deleteMany({ where: { OR: [{ targetId: { in: [...courses, ...drafts, ...categories] } }, ...(users.mod ? [{ actorId: users.mod.id, action: 'category.reorder' }] : [])] } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: drafts } } });
  await prisma.course.deleteMany({ where: { id: { in: courses } } });
  if (courses.length) await prisma.notification.deleteMany({ where: { type: { startsWith: 'course.' }, user: { email: { in: [TEST_INSTRUCTOR.email, TEST_MODERATOR.email, TEST_SUPER_ADMIN.email] } } } });
  await prisma.category.deleteMany({ where: { ...where, parentId: { not: null } } });
  await prisma.category.deleteMany({ where });
  for (const c of positions) await prisma.category.updateMany({ where: { id: c.id }, data: { position: c.position } });
  if (COURSES_DIR) for (const dir of ['tb-cat-one', 'tb-cat-two', 'tb-cat-menu']) rmSync(join(COURSES_DIR, dir), { recursive: true, force: true });
}

before(async () => {
  await assertStackUp();
  await removeTestData();
  positions = await prisma.category.findMany({ select: { id: true, position: true } });
  for (const [who, account] of [['teacher', TEST_INSTRUCTOR], ['mod', TEST_MODERATOR], ['admin', TEST_SUPER_ADMIN]]) {
    const res = await login(account.email, account.password);
    assert.equal(res.status, 200, `log in as ${account.email}`);
    s[who] = res.session.value;
    users[who] = res.body.user;
  }
  s.learner = (await createAccount('cat-learner')).session;
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeTestData();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-ADM-10', async () => {
  const one = await add('Tb Cat One');
  const two = await add('  Tb   Cat Two ');
  const [a, b, c] = [await add('Tb Cat A', one.id), await add('Tb Cat B', one.id), await add('Tb Cat C#', two.id)];
  assert.deepEqual([one.slug, c.slug, a.courses, a.published], ['tb-cat-one', 'tb-cat-csharp', 0, 0]);
  const tops = (await list()).map((x) => x.name);
  assert.deepEqual(tops.slice(-2), ['Tb Cat One', 'Tb Cat Two'], 'new categories go last');

  // Renamed: the address stays. Names are unique on both levels, whatever the capitals.
  let now = await ok('mod', 'PATCH', `/admin/categories/${a.id}`, { name: ' Tb Cat  Alpha ' });
  assert.deepEqual([find(now, 'Tb Cat Alpha').id, find(now, 'Tb Cat Alpha').slug], [a.id, 'tb-cat-a']);
  await ok('mod', 'PATCH', `/admin/categories/${a.id}`, { name: 'TB Cat Alpha' }); // only its capitals
  for (const [name, status, code] of [['tb cat b', 409, 'CATEGORY_EXISTS'], ['Tb Cat Two', 409, 'CATEGORY_EXISTS'], ['??', 400, 'BAD_NAME'], ['x', 400, undefined], ['y'.repeat(61), 400, undefined]]) {
    const res = await call('mod', 'PATCH', `/admin/categories/${a.id}`, { name });
    assert.equal(res.status, status, name);
    if (code) assert.equal(res.body.code, code);
  }
  assert.equal((await call('mod', 'POST', '/admin/categories', { name: 'TB CAT B' })).body.code, 'CATEGORY_EXISTS');
  const address = await call('mod', 'POST', '/admin/categories', { name: 'Tb Cat A' });
  assert.equal(address.status, 409);
  assert.match(address.body.message, /“TB Cat Alpha” already has the address “tb-cat-a”/);

  // Moved under another category: to the end of its list. Only two levels.
  now = await ok('mod', 'PATCH', `/admin/categories/${a.id}`, { parentId: two.id });
  assert.deepEqual(find(now, 'Tb Cat One').children.map((x) => x.id), [b.id]);
  assert.deepEqual(find(now, 'Tb Cat Two').children.map((x) => x.id), [c.id, a.id]);
  assert.equal((await call('mod', 'PATCH', `/admin/categories/${a.id}`, { parentId: b.id })).body.code, 'TOO_DEEP');
  assert.equal((await call('mod', 'PATCH', `/admin/categories/${one.id}`, { parentId: two.id })).body.code, 'TOP_LEVEL');
  assert.equal((await call('mod', 'PATCH', `/admin/categories/${a.id}`, { parentId: 'nowhere' })).status, 404);
  assert.equal((await call('mod', 'PATCH', '/admin/categories/nowhere', { name: 'Tb Cat Z' })).status, 404);
});

tc('API-ADM-11', async () => {
  const top = await add('Tb Cat Order');
  const subs = [];
  for (const n of [1, 2, 3]) subs.push((await add(`Tb Cat Order ${n}`, top.id)).id);
  const [x, y, z] = subs;
  const idsOf = async () => find(await list(), 'Tb Cat Order').children.map((c) => c.id);
  assert.deepEqual(await idsOf(), [x, y, z]);
  assert.equal((await order(top.id, [z, x, y])).status, 200);
  assert.deepEqual(await idsOf(), [z, x, y]);
  assert.deepEqual((await ok('teacher', 'GET', '/studio/categories')).find((c) => c.id === top.id).children.map((c) => c.id), [z, x, y], 'the builder lists them in this order too');

  // The top level.
  const tops = (await list()).map((c) => c.id);
  const first = [top.id, ...tops.filter((id) => id !== top.id)];
  assert.equal((await order(null, first)).status, 200);
  assert.deepEqual((await list()).map((c) => c.id), first);

  // An order made from an older list is refused: something missing, unknown, twice, or from another category.
  for (const ids of [[z, x], [z, x, 'nowhere'], [z, x, x], [z, x, y, top.id], []]) {
    const res = await order(top.id, ids);
    assert.deepEqual([res.status, res.body.code], [409, 'CATEGORIES_CHANGED']);
  }
  assert.equal((await order(x, [])).body.code, 'TOO_DEEP');
  assert.equal((await call('mod', 'PUT', '/admin/categories/order', { parentId: top.id, ids: 'x' })).status, 400);
  assert.deepEqual(await idsOf(), [z, x, y]);
});

tc('API-ADM-12', async () => {
  const top = await add('Tb Cat Guard');
  for (const [who, status] of [[null, 401], ['learner', 403], ['teacher', 403]]) {
    assert.equal((await call(who, 'GET', '/admin/categories')).status, status);
    assert.equal((await call(who, 'POST', '/admin/categories', { name: 'Tb Cat No' })).status, status);
    assert.equal((await call(who, 'PATCH', `/admin/categories/${top.id}`, { name: 'Tb Cat No' })).status, status);
    assert.equal((await order(null, [], who)).status, status);
  }
  const sub = await add('Tb Cat Guarded', top.id);
  const other = await add('Tb Cat Guard 2', top.id);
  await ok('mod', 'PATCH', `/admin/categories/${sub.id}`, { name: 'Tb Cat Renamed' });
  await ok('mod', 'PATCH', `/admin/categories/${sub.id}`, { name: 'Tb Cat Renamed' }); // nothing to change, nothing logged
  assert.equal((await order(top.id, [other.id, sub.id])).status, 200);

  const log = (await ok('admin', 'GET', '/admin/audit?action=category')).entries;
  const of = (id, action) => log.filter((e) => e.target.id === id && e.action === action);
  assert.equal(of(sub.id, 'category.create').length, 1);
  const [renamed, ...more] = of(sub.id, 'category.update');
  assert.deepEqual([more.length, renamed.before.name, renamed.after.name, renamed.target.label, renamed.actor.id], [0, 'Tb Cat Guarded', 'Tb Cat Renamed', 'Tb Cat Renamed', users.mod.id]);
  const [moved] = of(top.id, 'category.reorder');
  assert.deepEqual([moved.before.order, moved.after.order], [['Tb Cat Renamed', 'Tb Cat Guard 2'], ['Tb Cat Guard 2', 'Tb Cat Renamed']]);
  assert.ok(log.every((e) => e.action.startsWith('category.')));
});

tc('API-ADM-13', async (t) => {
  if (!COURSES_DIR) return t.skip(NO_DIR);
  const one = find(await list(), 'Tb Cat One') ?? (await add('Tb Cat One'));
  const two = find(await list(), 'Tb Cat Two') ?? (await add('Tb Cat Two'));
  const [first, second] = [await add('Tb Cat First', one.id), await add('Tb Cat Second', one.id)];
  await publish('tb-cat-course-a', 'TB Cat Course A', first.id);
  await publish('tb-cat-course-b', 'TB Cat Course B', second.id);
  const slugs = async (query) => (await ok(null, 'GET', `/catalog/courses?${query}`)).courses.map((c) => c.slug).filter((x) => x.startsWith('tb-cat'));
  const tree = async () => (await ok(null, 'GET', '/catalog/categories')).find((c) => c.slug === 'tb-cat-one');
  const path = async () => (await prisma.course.findUniqueOrThrow({ where: { slug: 'tb-cat-course-a' } })).contentPath;
  assert.deepEqual([find(await list(), 'Tb Cat First').courses, find(await list(), 'Tb Cat First').published], [1, 1]);
  assert.deepEqual((await tree()).children.map((c) => c.name), ['Tb Cat First', 'Tb Cat Second']);
  assert.deepEqual(await slugs('category=tb-cat-one'), ['tb-cat-course-a', 'tb-cat-course-b']);

  // The order of the subcategories is the catalog's order.
  const ids = find(await list(), 'Tb Cat One').children.map((c) => c.id).filter((id) => id !== first.id);
  assert.equal((await order(one.id, [...ids, first.id])).status, 200);
  assert.deepEqual((await tree()).children.map((c) => c.name), ['Tb Cat Second', 'Tb Cat First']);
  assert.deepEqual(await slugs('category=tb-cat-one'), ['tb-cat-course-b', 'tb-cat-course-a']);

  // Renamed: found by its new name, and old links go on working.
  const folder = await path();
  await ok('mod', 'PATCH', `/admin/categories/${first.id}`, { name: 'Tb Cat Zymurgy' });
  assert.deepEqual(await slugs('q=zymurgy'), ['tb-cat-course-a'], 'search knows the new name at once');
  assert.deepEqual(await slugs('category=tb-cat-one&sub=tb-cat-first'), ['tb-cat-course-a']);
  assert.equal((await ok(null, 'GET', '/catalog/courses/tb-cat-course-a')).category.name, 'Tb Cat Zymurgy');

  // Moved: listed under the other category, with the same folder, also after its next version.
  await ok('mod', 'PATCH', `/admin/categories/${first.id}`, { parentId: two.id });
  assert.deepEqual(await slugs('category=tb-cat-two'), ['tb-cat-course-a']);
  assert.deepEqual(await slugs('category=tb-cat-one'), ['tb-cat-course-b']);
  assert.deepEqual((await ok(null, 'GET', '/catalog/courses/tb-cat-course-a')).categoryPath.map((c) => c.slug), ['tb-cat-two', 'tb-cat-first']);
  const change = await ok('teacher', 'POST', '/studio/courses/tb-cat-course-a/edit');
  assert.equal(change.courseCategoryId, first.id);
  await ok('teacher', 'POST', `/studio/drafts/${change.id}/submit`);
  await ok('mod', 'POST', `/admin/review/drafts/${change.id}/approve`, { checklist: ALL_OK, categoryId: first.id });
  assert.equal(await path(), folder);
  assert.equal((await fetch(`${WEB}/learn-player/tb-cat-course-a/index.html`)).status, 200);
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

tc('UI-75', async () => {
  await run('UI-75', { session: s.mod }, async (j) => {
    const { page: p } = j;
    const status = (text) => p.getByRole('main').getByRole('status').filter({ hasText: text }).waitFor();
    const subs = async (name) => (await p.getByRole('list', { name: `Subcategories of ${name}` }).getByRole('heading').allInnerTexts());
    await j.go('/admin');
    await p.getByRole('main').getByRole('link', { name: /^Categories/ }).click();
    await p.waitForURL('**/admin/categories');
    await settle(p);
    await j.step('Admin › Categories lists every category with its subcategories and courses');

    await p.getByRole('button', { name: '+ Category', exact: true }).click();
    await p.getByRole('form', { name: 'New category' }).getByRole('textbox').fill('Tb Cat Screens');
    await p.keyboard.press('Enter');
    await status('Added “Tb Cat Screens”.');
    for (const name of ['Tb Cat Red', 'Tb Cat Green', 'Tb Cat Blue']) {
      await p.getByRole('button', { name: 'Add a subcategory to Tb Cat Screens' }).click();
      await p.getByRole('form', { name: 'New subcategory of Tb Cat Screens' }).getByRole('textbox').fill(name);
      await p.getByRole('button', { name: 'Add', exact: true }).click();
      await status(`Added “${name}” to Tb Cat Screens.`);
    }
    await p.getByRole('heading', { name: 'Tb Cat Blue' }).scrollIntoViewIfNeeded();
    await j.step('Add a category with three subcategories');

    // With the keyboard: the arrow keeps the focus, so it can be pressed again.
    const up = p.getByRole('button', { name: 'Move Tb Cat Blue up' });
    await up.focus();
    await p.keyboard.press('Enter');
    await status('“Tb Cat Blue” is now 2 of 3.');
    await p.keyboard.press('Enter');
    await status('“Tb Cat Blue” is now 1 of 3.');
    assert.equal(await up.getAttribute('aria-disabled'), 'true');
    assert.deepEqual(await subs('Tb Cat Screens'), ['Tb Cat Blue', 'Tb Cat Red', 'Tb Cat Green']);
    await j.step('Move one to the top with the arrows');

    await p.getByRole('button', { name: 'Edit Tb Cat Red' }).click();
    const form = p.getByRole('form', { name: 'Edit Tb Cat Red' });
    await form.getByRole('textbox').fill('Tb Cat Blue');
    await form.getByRole('button', { name: 'Save' }).click();
    const refused = p.getByText('There is already a category called “Tb Cat Blue”.');
    await refused.waitFor();
    const [box, bar] = [await refused.boundingBox(), await p.getByRole('navigation', { name: 'Main' }).boundingBox()];
    assert.ok(box.y >= bar.y + bar.height - 1 && box.y < 400, 'the reason is in view, below the site header');
    await form.getByRole('textbox').fill('Tb Cat Crimson');
    await j.step('Rename a subcategory: a name in use is refused');
    await form.getByRole('button', { name: 'Save' }).click();
    await status('Saved “Tb Cat Crimson”.');

    await p.getByRole('button', { name: '+ Category', exact: true }).click();
    await p.getByRole('form', { name: 'New category' }).getByRole('textbox').fill('Tb Cat Elsewhere');
    await p.keyboard.press('Enter');
    await status('Added “Tb Cat Elsewhere”.');
    await p.getByRole('button', { name: 'Edit Tb Cat Crimson' }).click();
    await p.getByRole('combobox', { name: 'Under' }).selectOption({ label: 'Tb Cat Elsewhere' });
    await p.getByRole('button', { name: 'Save' }).click();
    await status('“Tb Cat Crimson” is now under Tb Cat Elsewhere.');
    assert.deepEqual([await subs('Tb Cat Screens'), await subs('Tb Cat Elsewhere')], [['Tb Cat Blue', 'Tb Cat Green'], ['Tb Cat Crimson']]);
    await p.getByRole('heading', { name: 'Tb Cat Crimson' }).scrollIntoViewIfNeeded();
    await j.step('Move it under another category');
    await p.reload();
    await settle(p);
    assert.deepEqual(await subs('Tb Cat Screens'), ['Tb Cat Blue', 'Tb Cat Green'], 'saved');
  });
});

tc('UI-124', async () => {
  const one = await add('Tb Cat Fold One');
  await add('Tb Cat Fold Two');
  await add('Tb Cat Fold Pear', one.id);
  await add('Tb Cat Fold Plum', one.id);
  await run('UI-124', { session: s.admin }, async (j) => {
    const { page: p } = j;
    const sub = (name) => p.getByRole('heading', { name, exact: true });
    const toggle = (name) => p.getByRole('button', { name: new RegExp(`^(Collapse|Expand) ${name}$`) });
    const state = (name) => toggle(name).getAttribute('aria-expanded');
    await j.go('/admin/categories');
    assert.equal(await state('Tb Cat Fold One'), 'true', 'open to start with');
    await toggle('Tb Cat Fold One').scrollIntoViewIfNeeded();
    await j.step('Every category is open, with a − button');

    // With the keyboard: the button keeps the focus, so it can be pressed again.
    await toggle('Tb Cat Fold One').focus();
    await p.keyboard.press('Enter');
    await sub('Tb Cat Fold Pear').waitFor({ state: 'hidden' });
    assert.equal(await state('Tb Cat Fold One'), 'false');
    assert.equal(await state('Tb Cat Fold Two'), 'true', 'the others stay as they are');
    await p.getByText(/address: tb-cat-fold-one · 2 subcategories/).waitFor();
    assert.equal(await p.getByRole('button', { name: 'Add a subcategory to Tb Cat Fold One' }).count(), 0);
    await j.step('Collapse one: its subcategories are hidden and counted; the others stay open');
    await p.keyboard.press('Enter');
    await sub('Tb Cat Fold Pear').waitFor();

    await p.getByRole('button', { name: 'Collapse all' }).click();
    const tops = p.getByRole('list', { name: 'Categories' }).getByRole('button', { expanded: true });
    assert.equal(await tops.count(), 0);
    await toggle('Tb Cat Fold One').scrollIntoViewIfNeeded();
    await j.step('Collapse all: only the categories show');
    assert.deepEqual((await axeViolations(p)).map((v) => v.id), []);

    // Moving a subcategory under a closed category opens it, so the subcategory doesn't vanish.
    await toggle('Tb Cat Fold One').click();
    await p.getByRole('button', { name: 'Edit Tb Cat Fold Pear' }).click();
    await p.getByRole('combobox', { name: 'Under' }).selectOption({ label: 'Tb Cat Fold Two' });
    await p.getByRole('button', { name: 'Save' }).click();
    await p.getByRole('list', { name: 'Subcategories of Tb Cat Fold Two' }).getByRole('heading', { name: 'Tb Cat Fold Pear' }).waitFor();
    assert.equal(await state('Tb Cat Fold Two'), 'true');
    await j.step('Move a subcategory under a closed category: that category opens');

    await p.getByRole('button', { name: 'Expand all' }).click();
    assert.equal(await p.getByRole('list', { name: 'Categories' }).getByRole('button', { expanded: false }).count(), 0);
    await p.setViewportSize({ width: 360, height: 760 });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'no sideways scrolling on a phone');
    await toggle('Tb Cat Fold One').scrollIntoViewIfNeeded();
    await j.step('Expand all, on a phone');
  });
});

tc('UI-76', async (t) => {
  if (!COURSES_DIR) return t.skip(NO_DIR);
  const top = await add('Tb Cat Menu');
  const [x, y] = [await add('Tb Cat Menu X', top.id), await add('Tb Cat Menu Y', top.id)];
  await publish('tb-cat-menu-x', 'TB Cat Menu Course X', x.id);
  await publish('tb-cat-menu-y', 'TB Cat Menu Course Y', y.id);
  await run('UI-76', {}, async (j) => {
    const { page: p } = j;
    const header = p.getByRole('navigation', { name: 'Main' });
    /** The Explore menu's entries of a category, in order. */
    const explore = async (name) => {
      await j.go('/');
      await header.getByText('Explore', { exact: true }).hover();
      await header.getByText(name, { exact: true }).first().hover();
      await header.getByText('Tb Cat Menu Y', { exact: true }).waitFor();
      return (await header.innerText()).split('\n').map((x) => x.trim()).filter((x) => /^Tb Cat Menu ./.test(x));
    };
    assert.deepEqual(await explore('Tb Cat Menu'), ['Tb Cat Menu X', 'Tb Cat Menu Y']);
    await j.step('A visitor opens a category in the Explore menu');
    await ok('mod', 'PATCH', `/admin/categories/${x.id}`, { name: 'Tb Cat Menu Extra' });
    assert.equal((await order(top.id, [y.id, x.id])).status, 200);
    const tops = (await list()).map((c) => c.id);
    assert.equal((await order(null, [top.id, ...tops.filter((id) => id !== top.id)])).status, 200);
    assert.deepEqual(await explore('Tb Cat Menu'), ['Tb Cat Menu Y', 'Tb Cat Menu Extra']);
    await j.step('After an admin renames and reorders them, the menu shows the new name and order, with the category first');
    await header.getByText('Tb Cat Menu Extra', { exact: true }).click();
    await p.waitForURL('**/courses?category=tb-cat-menu&sub=tb-cat-menu-x');
    await p.getByRole('main').getByRole('link', { name: 'TB Cat Menu Course X' }).first().waitFor();
    await j.step('The renamed subcategory opens its courses at the same address');
  });
});
