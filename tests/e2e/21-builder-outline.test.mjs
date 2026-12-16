/**
 * The course builder's outline (FR-INS-024, suite UI-37 and UI-38): modules and lessons open and close, one at a time
 * or all at once, and locking a module hides its lessons. Moving modules, lessons and pages by drag and drop and with
 * the arrow keys (FR-INS-002, UI-66 and UI-67), adding, renaming and deleting them (UI-68), and what learners get when a published course is
 * rearranged (API-INS-25).
 *
 * Uses the seeded test instructor. The draft it makes is named tb-ol-… and is deleted afterwards, with its preview.
 */
import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { moveInOutline } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { ALL_OK, api, assertStackUp, cleanUp, createAccount, login, prisma } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));

const s = {};
let draftIds = [];
const rid = () => Math.random().toString(36).slice(2, 14).padEnd(12, 'o');
const page = (title) => ({ id: rid(), title, kind: 'text', markdown: `${title}.` });

/** Two modules: Module One (lesson 1.1 with one page, lesson 1.2 with two) and Module Two (lesson 2.1 with one page). */
const content = () => ({
  modules: [
    { id: rid(), title: 'Module One', lessons: [
      { id: rid(), title: 'Lesson One A', pages: [page('Page A1')] },
      { id: rid(), title: 'Lesson One B', pages: [page('Page B1'), page('Page B2')] },
    ] },
    { id: rid(), title: 'Module Two', lessons: [{ id: rid(), title: 'Lesson Two A', pages: [page('Page C1')] }] },
  ],
});

async function newDraft(slug) {
  const made = await api('POST', '/studio/drafts', { session: s.teacher, body: { title: 'TB Outline Course' } });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  draftIds.push(made.body.id);
  const details = {
    slug, title: 'TB Outline Course', subtitle: '', description: '', level: 'BEGINNER', outcomes: [], requirements: [],
    priceMinor: 0, codeLanguage: 'NONE', previewPages: 1, categoryId: null,
  };
  const saved = await api('PUT', `/studio/drafts/${made.body.id}`, { session: s.teacher, body: { details, content: content() } });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  return saved.body;
}

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-ol' } }, select: { id: true } });
  draftIds = [...new Set([...draftIds, ...drafts.map((d) => d.id)])];
  // The published course of API-INS-25.
  const ids = (await prisma.course.findMany({ where: { slug: { startsWith: 'tb-ol' } }, select: { id: true } })).map((c) => c.id);
  await prisma.enrollment.deleteMany({ where: { courseId: { in: ids } } });
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...ids, ...draftIds] } } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: draftIds } } });
  await prisma.course.deleteMany({ where: { id: { in: ids } } });
  if (ids.length) await prisma.notification.deleteMany({ where: { type: { startsWith: 'course.' }, user: { email: { in: [TEST_INSTRUCTOR.email, TEST_MODERATOR.email] } } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-ol' }, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-ol' } } });
  if (COURSES_DIR) rmSync(join(COURSES_DIR, 'tb-ol-topic'), { recursive: true, force: true });
  if (PREVIEWS_DIR && existsSync(PREVIEWS_DIR)) for (const id of draftIds) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
}

before(async () => {
  await assertStackUp();
  await removeTestData();
  const res = await login(TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password);
  assert.equal(res.status, 200, 'log in as the test instructor');
  s.teacher = res.session.value;
  const mod = await login(TEST_MODERATOR.email, TEST_MODERATOR.password);
  assert.equal(mod.status, 200, 'log in as the test moderator');
  s.mod = mod.session.value;
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeTestData();
  await cleanUp();
  await prisma.$disconnect();
});

/** Run a browser journey and always close it, also when a check fails. */
async function run(id, fn, options = {}) {
  const j = await journey(id, { session: s.teacher, ...options });
  try {
    await fn(j);
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
}

/** The outline and helpers to read what is open in it. */
function outlineOf(p) {
  const nav = p.getByRole('navigation', { name: 'Course outline' });
  const open = async (kind) => nav.locator(`ol[id^="outline-${kind}-"]:visible`).count();
  const toggle = (what) => nav.getByRole('button', { name: new RegExp(`^(Collapse|Expand) ${what.replace('.', '\\.')}\\b`) });
  return {
    nav,
    modulesOpen: () => open('module'),
    lessonsOpen: () => open('lesson'),
    toggle,
    expanded: async (what) => (await toggle(what).getAttribute('aria-expanded')) === 'true',
    summary: (text) => nav.getByRole('button', { name: text, exact: true }),
    expandAll: nav.getByRole('button', { name: 'Expand all' }),
    collapseAll: nav.getByRole('button', { name: 'Collapse all' }),
  };
}

tc('UI-37', () =>
  run('UI-37', async (j) => {
    const { page: p } = j;
    const draft = await newDraft('tb-ol-expand');
    await j.go(`/instructor/courses/${draft.id}`);
    const o = outlineOf(p);
    await o.nav.waitFor();
    assert.equal(await o.modulesOpen(), 2, 'both modules start open');
    assert.equal(await o.lessonsOpen(), 3, 'every lesson starts open');
    assert.ok(await o.expandAll.isDisabled(), 'nothing to expand');
    await j.step('The outline: two modules and three lessons, all open');

    // A lesson closes to its page count.
    await o.toggle('lesson 1.2').click();
    assert.equal(await o.expanded('lesson 1.2'), false);
    assert.equal(await o.lessonsOpen(), 2);
    assert.ok(await o.summary('2 pages').isVisible(), 'the closed lesson shows its page count');
    assert.equal(await p.getByRole('button', { name: 'Page B1' }).isVisible(), false, 'its pages are hidden');
    await j.step('Close lesson 1.2: "2 pages" in place of its pages');

    // A module closes to its lesson and page counts, and keeps its lessons as they were.
    await o.toggle('module 1').click();
    assert.equal(await o.expanded('module 1'), false);
    // Page A1, the page being edited, is in Module One, and its summary says so.
    assert.ok(await o.summary('2 lessons · 3 pages · includes the page you are editing').isVisible(), 'the closed module shows its counts');
    await j.step('Close Module One: "2 lessons · 3 pages"');
    await o.toggle('module 1').click();
    assert.equal(await o.expanded('module 1'), true);
    assert.equal(await o.expanded('lesson 1.2'), false, 'lesson 1.2 is still closed');
    await j.step('Open Module One again: lesson 1.2 is still closed');

    // A summary line opens what it stands for.
    await o.toggle('module 2').click();
    await o.nav.getByRole('button', { name: /^1 lesson · 1 page/ }).click();
    assert.equal(await o.expanded('module 2'), true, 'clicking the summary opens Module Two');

    // All at once.
    await o.collapseAll.click();
    assert.equal(await o.modulesOpen(), 0);
    assert.equal(await o.nav.locator('ol[id^="outline-lesson-"]:not([hidden])').count(), 0, 'every lesson is closed too');
    assert.ok(await o.collapseAll.isDisabled(), 'nothing left to collapse');
    await j.step('Collapse all: every module and lesson closed');
    await o.expandAll.click();
    assert.equal(await o.modulesOpen(), 2);
    assert.equal(await o.lessonsOpen(), 3);
    assert.ok(await o.expandAll.isDisabled());
    await j.step('Expand all: every module and lesson open');

    // The selection moving into a closed lesson opens it: delete Page B2 (the selection moves away), close lesson 1.2,
    // then undo, which brings Page B2 back as the selected page.
    await p.getByRole('button', { name: 'Page B2' }).click();
    const b2 = o.nav.locator('li.group', { has: p.getByRole('button', { name: 'Page B2' }) });
    await b2.hover();
    await b2.getByRole('button', { name: 'Delete page' }).click(); // the confirm dialog is accepted by the journey
    await p.getByRole('button', { name: 'Page B2' }).waitFor({ state: 'detached' });
    await o.toggle('lesson 1.2').click();
    assert.equal(await o.expanded('lesson 1.2'), false);
    await j.step('Delete Page B2 and close lesson 1.2');
    await p.getByRole('button', { name: /Undo/ }).click();
    assert.equal(await o.expanded('lesson 1.2'), true, 'the lesson of the selected page opens');
    assert.equal(await p.getByRole('button', { name: 'Page B2' }).getAttribute('aria-current'), 'page', 'Page B2 is selected again');
    await j.step('Undo: Page B2 is back and selected, and lesson 1.2 opens');
  }),
);

tc('UI-38', () =>
  run('UI-38', async (j) => {
    const { page: p } = j;
    const draft = await newDraft('tb-ol-lock');
    await j.go(`/instructor/courses/${draft.id}`);
    const o = outlineOf(p);
    await o.nav.waitFor();
    // Select a page of Module Two, so moving the selection never opens Module One here.
    await p.getByRole('button', { name: 'Page C1' }).click();

    const lockModuleOne = o.nav.getByRole('button', { name: 'Lock module' }).first();
    await lockModuleOne.click();
    assert.equal(await o.expanded('module 1'), false, 'locking closes the module');
    assert.ok(await o.nav.getByRole('button', { name: 'Locked · 2 lessons · 3 pages' }).isVisible(), 'its summary says it is locked');
    assert.equal(await o.modulesOpen(), 1, 'Module Two stays open');
    await j.step('Lock Module One: closed, "Locked · 2 lessons · 3 pages"');

    await o.toggle('module 1').click();
    assert.equal(await o.expanded('module 1'), true, '+ still opens a locked module');
    assert.ok(await o.nav.getByLabel('Lesson 1.1 title').isDisabled(), 'read-only');
    await j.step('Open it with +: its lessons can be read, not changed');

    await o.nav.getByRole('button', { name: 'Unlock module' }).click();
    assert.equal(await o.expanded('module 1'), true, 'unlocking leaves it open');
    assert.equal(await o.nav.getByLabel('Lesson 1.1 title').isDisabled(), false);
    await p.getByRole('button', { name: /Undo/ }).click();
    assert.equal(await o.expanded('module 1'), false, 'undo locks it again, and closes it');
    await p.getByRole('button', { name: /Redo/ }).click();
    assert.equal(await o.expanded('module 1'), true, 'redo unlocks it, and opens it');
    await j.step('Unlock, undo (locked and closed), redo (unlocked and open)');

    // Saved locked, it starts closed.
    await lockModuleOne.click();
    await p.keyboard.press('Control+s');
    await p.getByText('All changes saved').waitFor();
    const saved = await api('GET', `/studio/drafts/${draft.id}`, { session: s.teacher });
    assert.equal(saved.body.content.modules[0].locked, true, 'the draft has Module One locked');
    await p.reload({ waitUntil: 'load' });
    await settle(p);
    await o.nav.waitFor();
    assert.equal(await o.expanded('module 1'), false, 'the locked module starts closed');
    assert.equal(await o.expanded('module 2'), true, 'the other one starts open');
    await j.step('Save and reload: locked Module One starts closed', { fullPage: true });

    // A lesson locked on its own stays open.
    await o.nav.getByRole('button', { name: 'Lock lesson' }).last().click();
    assert.equal(await o.expanded('lesson 2.1'), true, 'a locked lesson is not hidden');
    assert.ok(await o.nav.getByLabel('Lesson 2.1 title').isDisabled(), 'but it can’t be changed');
    await j.step('Lock lesson 2.1 on its own: it stays open, its title disabled');
  }),
);

/** "Module One: Lesson One A (Page A1) | ..." of a saved draft, one entry per module. */
async function savedOutline(p, draftId) {
  await p.keyboard.press('Control+s');
  await p.getByText('All changes saved').waitFor();
  const { body } = await api('GET', `/studio/drafts/${draftId}`, { session: s.teacher });
  return body.content.modules.map((m) => `${m.title}: ${m.lessons.map((l) => `${l.title} (${l.pages.map((x) => x.title).join(', ')})`).join(' | ')}`);
}
const START = ['Module One: Lesson One A (Page A1) | Lesson One B (Page B1, Page B2)', 'Module Two: Lesson Two A (Page C1)'];

/** Drag with the mouse, stopping before the drop; y is a share of the target's height. */
async function dragOver(p, grip, target, y) {
  const from = await grip.boundingBox();
  await p.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await p.mouse.down();
  await p.mouse.move(from.x + from.width / 2 + 6, from.y + from.height / 2 + 6, { steps: 3 });
  const to = await target.boundingBox();
  await hover(p, to.x + to.width / 2, to.y + to.height * y);
}
/** Move there and a little more: a simulated drag gets no dragover from the first move onto an element (a real one does). */
async function hover(p, x, y) {
  await p.mouse.move(x, y, { steps: 8 });
  await p.mouse.move(x + 1, y);
  await p.mouse.move(x, y);
  await p.waitForTimeout(150);
}
/** Tall enough for the whole outline, so every place to drop is in the window. */
const TALL = { viewport: { width: 1366, height: 1100 } };

tc('UI-66', () =>
  run('UI-66', async (j) => {
    const { page: p } = j;
    const draft = await newDraft('tb-ol-drag');
    await j.go(`/instructor/courses/${draft.id}`);
    const o = outlineOf(p);
    await o.nav.waitFor();
    const grip = (what) => o.nav.getByRole('button', { name: `Move ${what}`, exact: true });
    const pageRow = (title) => o.nav.locator('[data-page]', { has: p.getByRole('button', { name: title }) });
    const line = o.nav.locator('[data-drop-line]');

    // A page within its lesson, then to a lesson of another module.
    await dragOver(p, grip('page 1.2.2'), pageRow('Page B1'), 0.2);
    assert.equal(await line.count(), 1, 'one line shows where it lands');
    await j.step('Drag Page B2 over the top of Page B1: a line shows where it will land');
    await p.mouse.up();
    assert.equal(await line.count(), 0, 'the line goes after the drop');
    assert.deepEqual(await savedOutline(p, draft.id), [START[0].replace('Page B1, Page B2', 'Page B2, Page B1'), START[1]]);
    await dragOver(p, grip('page 1.2.1'), pageRow('Page C1'), 0.8);
    await p.mouse.up();
    assert.deepEqual(await savedOutline(p, draft.id), ['Module One: Lesson One A (Page A1) | Lesson One B (Page B1)', 'Module Two: Lesson Two A (Page C1, Page B2)']);
    assert.match(await o.nav.getByRole('status').textContent(), /Moved\. It is now page 2\.1\.2\./);
    await j.step('Drop it there, then drag it on to Module Two, after Page C1');

    // Each drop is one undo step.
    await p.getByRole('button', { name: /Undo/ }).click();
    await p.getByRole('button', { name: /Undo/ }).click();
    assert.deepEqual(await savedOutline(p, draft.id), START, 'two undos take both moves back');

    // A lesson to another module, with its pages. Module Two is closed and opens while the lesson is held over it.
    await o.toggle('module 2').click();
    await dragOver(p, grip('lesson 1.1'), o.toggle('module 2'), 0.5);
    await p.waitForTimeout(900);
    assert.equal(await o.expanded('module 2'), true, 'a closed module opens under the pointer');
    const twoA = await o.nav.locator('[data-lesson]').last().boundingBox();
    await hover(p, twoA.x + twoA.width / 2, twoA.y + twoA.height - 4);
    await j.step('Hold Lesson One A over the closed Module Two: it opens, and the line shows the place');
    await p.mouse.up();
    assert.deepEqual(await savedOutline(p, draft.id), ['Module One: Lesson One B (Page B1, Page B2)', 'Module Two: Lesson Two A (Page C1) | Lesson One A (Page A1)']);

    // Modules change places.
    await dragOver(p, grip('module 2'), o.nav.locator('[data-module]').first(), 0.1);
    await p.mouse.up();
    const end = ['Module Two: Lesson Two A (Page C1) | Lesson One A (Page A1)', 'Module One: Lesson One B (Page B1, Page B2)'];
    assert.deepEqual(await savedOutline(p, draft.id), end);

    // Dropped outside the outline, nothing moves; nor does a text field take it.
    await dragOver(p, grip('page 1.1.1'), p.getByRole('region', { name: 'Page', exact: true }), 0.5);
    await p.mouse.up();
    assert.deepEqual(await savedOutline(p, draft.id), end);
    await p.reload({ waitUntil: 'load' });
    await settle(p);
    await o.nav.waitFor();
    assert.equal(await o.nav.getByLabel('Module 1 title').inputValue(), 'Module Two');
    await j.step('Drag Module Two to the top; after a reload the new order is still there');
  }, TALL),
);

tc('UI-67', () =>
  run('UI-67', async (j) => {
    const { page: p } = j;
    const draft = await newDraft('tb-ol-keys');
    await j.go(`/instructor/courses/${draft.id}`);
    const o = outlineOf(p);
    await o.nav.waitFor();
    const grip = (what) => o.nav.getByRole('button', { name: `Move ${what}`, exact: true });
    const focused = () => p.evaluate(() => document.activeElement?.getAttribute('aria-label'));

    // The arrow keys: past a neighbour, then over the border of the lesson and of the module, keeping the keyboard there.
    await grip('page 1.2.1').focus();
    await p.keyboard.press('ArrowDown');
    assert.equal(await focused(), 'Move page 1.2.2');
    await p.keyboard.press('ArrowDown');
    assert.equal(await focused(), 'Move page 2.1.1', 'the handle keeps the keyboard in its new lesson');
    assert.match(await o.nav.getByRole('status').textContent(), /now page 2\.1\.1/, 'and the move is announced');
    await j.step('On the handle of Page B1, press the down arrow twice: it is now the first page of Module Two');
    const now = ['Module One: Lesson One A (Page A1) | Lesson One B (Page B2)', 'Module Two: Lesson Two A (Page B1, Page C1)'];
    assert.deepEqual(await savedOutline(p, draft.id), now);

    // A locked module has no working handle, takes nothing and keeps its place; a note says why.
    await o.nav.getByRole('button', { name: 'Lock module' }).last().click();
    assert.equal(await grip('module 2').getAttribute('aria-disabled'), 'true');
    assert.equal(await grip('module 2').getAttribute('draggable'), 'false');
    await dragOver(p, grip('lesson 1.1'), o.toggle('module 2'), 0.5);
    const note = p.locator('[data-outline-note]');
    await note.filter({ hasText: '“Module Two” is locked, so nothing can be moved into it.' }).waitFor();
    // Nothing is drawn over it (it lets the pointer through, so give it one while looking).
    const onTop = await note.evaluate((el) => {
      const r = el.getBoundingClientRect();
      el.style.pointerEvents = 'auto';
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      el.style.pointerEvents = '';
      return top === el;
    });
    assert.ok(onTop, 'the note is not covered');
    assert.equal(await o.nav.locator('[data-drop-line]').count(), 0);
    await j.step('Lock Module Two and drag a lesson over it: a note says nothing can be moved into it');
    await p.mouse.up();
    await grip('module 1').focus();
    await p.keyboard.press('ArrowDown');
    await note.filter({ hasText: '“Module Two” is locked in place, and this would shift it.' }).waitFor();
    assert.deepEqual(await savedOutline(p, draft.id), now, 'nothing moved');
    await j.step('Press the down arrow on Module One: the locked module keeps its place');
  }, TALL),
);

tc('UI-68', () =>
  run('UI-68', async (j) => {
    const { page: p } = j;
    const draft = await newDraft('tb-ol-edit');
    await j.go(`/instructor/courses/${draft.id}`);
    const o = outlineOf(p);
    await o.nav.waitFor();
    const button = (name, which = 'first') => o.nav.getByRole('button', { name, exact: true })[which]();

    // Add a module (it comes with a lesson and a page), a lesson and a page; name them.
    await button('+ Module').click();
    await o.nav.getByLabel('Module 3 title').fill('Module Three');
    await o.nav.getByLabel('Lesson 3.1 title').fill('Lesson Three A');
    await button('+ Page', 'last').click();
    await p.getByLabel('Page title').fill('Page D2');
    await button('+ Lesson', 'last').click();
    await o.nav.getByLabel('Lesson 3.2 title').fill('Lesson Three B');
    await o.nav.getByLabel('Module 1 title').fill('Module First');
    const added = ['Module First: Lesson One A (Page A1) | Lesson One B (Page B1, Page B2)', START[1], 'Module Three: Lesson Three A (New page, Page D2) | Lesson Three B (New page)'];
    assert.deepEqual(await savedOutline(p, draft.id), added);
    await j.step('Add a module, a lesson and pages, name them, and rename Module One');

    // The up and down buttons.
    await o.nav.getByTitle('Move module down', { exact: true }).first().click();
    await o.nav.getByTitle('Move lesson up', { exact: true }).last().click();
    const b1 = o.nav.locator('[data-page]', { has: p.getByRole('button', { name: 'Page B1' }) });
    await b1.hover();
    await b1.getByTitle('Move page down').click();
    assert.deepEqual(await savedOutline(p, draft.id), [START[1], 'Module First: Lesson One A (Page A1) | Lesson One B (Page B2, Page B1)', 'Module Three: Lesson Three B (New page) | Lesson Three A (New page, Page D2)']);
    await j.step('Move a module, a lesson and a page with the up and down buttons');

    // Delete a page, a lesson and a module, each after a question (the journey says yes).
    await b1.hover();
    await b1.getByRole('button', { name: 'Delete page' }).click();
    await button('Delete lesson', 'last').click();
    await button('Delete module').click();
    const left = ['Module First: Lesson One A (Page A1) | Lesson One B (Page B2)', 'Module Three: Lesson Three B (New page)'];
    assert.deepEqual(await savedOutline(p, draft.id), left);
    await p.reload({ waitUntil: 'load' });
    await settle(p);
    await o.nav.waitFor();
    assert.equal(await o.nav.locator('[data-module]').count(), 2);
    await j.step('Delete a page, a lesson and a module; they are still gone after a reload');
  }, TALL),
);

tc('API-INS-25', async (t) => {
  if (!COURSES_DIR) return t.skip('COURSES_DIR is not set, so a course cannot be published');
  const top = await prisma.category.create({ data: { name: 'Tb Ol Topic', slug: 'tb-ol-topic' } });
  const sub = await prisma.category.create({ data: { name: 'Tb Ol Order', slug: 'tb-ol-order', parentId: top.id } });
  const slug = 'tb-ol-order-course';
  const details = {
    slug, title: 'TB Outline Course', subtitle: 'A course that is rearranged.', description: 'A course made by the tests, published and then published again in another order.',
    level: 'BEGINNER', outcomes: ['Find every page again'], requirements: [], priceMinor: 0, codeLanguage: 'NONE', previewPages: 1, categoryId: sub.id,
  };
  const publish = async (id, body) => {
    const saved = await api('PUT', `/studio/drafts/${id}`, { session: s.teacher, body: { details, content: body } });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    const sent = await api('POST', `/studio/drafts/${id}/submit`, { session: s.teacher });
    assert.equal(sent.status, 200, JSON.stringify(sent.body));
    const approved = await api('POST', `/admin/review/drafts/${id}/approve`, { session: s.mod, body: { checklist: ALL_OK, categoryId: sub.id } });
    assert.equal(approved.status, 200, JSON.stringify(approved.body));
  };
  const catalog = async () => (await api('GET', `/catalog/courses/${slug}`)).body.sections.map((x) => `${x.title}: ${x.lectures.map((l) => l.title).join(', ')}`);

  const draft = await newDraft('tb-ol-order-course');
  await publish(draft.id, draft.content);
  assert.deepEqual(await catalog(), ['Module One: Page A1, Page B1, Page B2', 'Module Two: Page C1']);

  // A learner completes Page B2.
  const learner = await createAccount('order');
  assert.equal((await api('POST', '/learning/enrollments', { session: learner.session, body: { slug } })).status, 200);
  const b2 = draft.content.modules[0].lessons[1].pages[1].id;
  const where = { sourceKey: { endsWith: b2 }, section: { course: { slug } } };
  const before = await prisma.lecture.findFirstOrThrow({ where });
  const user = await prisma.user.findUniqueOrThrow({ where: { email: learner.email } });
  await prisma.lectureProgress.create({ data: { userId: user.id, lectureId: before.id, completedAt: new Date() } });

  // The instructor moves Page B2 to the other module, and that module to the top.
  const edit = await api('POST', `/studio/courses/${slug}/edit`, { session: s.teacher });
  assert.ok(edit.status < 300, JSON.stringify(edit.body));
  draftIds.push(edit.body.id);
  const { content: next } = (await api('GET', `/studio/drafts/${edit.body.id}`, { session: s.teacher })).body;
  assert.ok(moveInOutline(next, 'page', b2, { parentId: next.modules[1].lessons[0].id, index: 0 }));
  assert.ok(moveInOutline(next, 'module', next.modules[1].id, { parentId: null, index: 0 }));
  await publish(edit.body.id, next);

  assert.deepEqual(await catalog(), ['Module Two: Page B2, Page C1', 'Module One: Page A1, Page B1'], 'the new order is in the catalog');
  assert.equal((await prisma.lecture.findFirstOrThrow({ where })).id, before.id, 'it is the same lecture, in its new place');
  const state = (await api('GET', `/learning/courses/${slug}/state`, { session: learner.session })).body;
  assert.deepEqual(state.completedPageIds, [b2], 'the learner keeps the completed page');
});
