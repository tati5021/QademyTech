/**
 * The course builder's outline (FR-INS-024, suite UI-37 and UI-38): modules and lessons open and close, one at a time
 * or all at once, and locking a module hides its lessons.
 *
 * Uses the seeded test instructor. The draft it makes is named tb-ol-… and is deleted afterwards, with its preview.
 */
import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, login, prisma } from './helpers.mjs';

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
  await prisma.courseDraft.deleteMany({ where: { id: { in: draftIds } } });
  if (PREVIEWS_DIR && existsSync(PREVIEWS_DIR)) for (const id of draftIds) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
}

before(async () => {
  await assertStackUp();
  await removeTestData();
  const res = await login(TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password);
  assert.equal(res.status, 200, 'log in as the test instructor');
  s.teacher = res.session.value;
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeTestData();
  await prisma.$disconnect();
});

/** Run a browser journey and always close it, also when a check fails. */
async function run(id, fn) {
  const j = await journey(id, { session: s.teacher });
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
