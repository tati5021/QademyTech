/**
 * Dark mode, keyboard use and screen readers (FR-LRN-013, WCAG 2.1 AA), suite UI-40 to UI-42:
 *
 *  - UI-40: the theme menu (System, Light, Dark) in the header, the footer and the course player's top bar; the choice
 *    is kept in the qademy-theme cookie and applied before the first paint; System follows the device; the course
 *    player follows at once, and its own colour menu offers the same System, Light and Dark.
 *  - UI-41: keyboard use: the skip link, the theme menu (arrows, Escape), and Prev / Next in the player.
 *  - UI-42: axe-core finds no WCAG 2.0 / 2.1 A or AA problem on the main pages of every role, in both themes, with
 *    menus and the checkout open; and no page scrolls sideways at 320 px wide (WCAG 1.4.10, reflow).
 *
 * Uses the seeded test learner, instructor and moderator. The draft it makes is named tb-a11y-… and is deleted
 * afterwards, with its preview.
 */
import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { SESSION_COOKIE } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, playerFrame, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, login, prisma, reseed, TEST_LEARNER, WEB } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const THEME_COOKIE = 'qademy-theme';

const s = {};
let draftIds = [];
let course; // a published course the learner is not enrolled in
const rid = () => Math.random().toString(36).slice(2, 14).padEnd(12, 'a');

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-a11y' } }, select: { id: true } });
  draftIds = [...new Set([...draftIds, ...drafts.map((d) => d.id)])];
  await prisma.courseDraft.deleteMany({ where: { id: { in: draftIds } } });
  if (PREVIEWS_DIR && existsSync(PREVIEWS_DIR)) for (const id of draftIds) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
}

before(async () => {
  await assertStackUp();
  await reseed();
  await removeTestData();
  for (const [who, email, password] of [
    ['learner', TEST_LEARNER.email, TEST_LEARNER.passwordTimeline.at(-1)],
    ['teacher', TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password],
    ['mod', TEST_MODERATOR.email, TEST_MODERATOR.password],
  ]) {
    const res = await login(email, password);
    assert.equal(res.status, 200, `log in as ${email}`);
    s[who] = res.session.value;
    s[`${who}User`] = res.body.user;
  }
  const enrolled = (await prisma.enrollment.findMany({ where: { userId: s.learnerUser.id }, select: { courseId: true } })).map((e) => e.courseId);
  course = await prisma.course.findFirst({ where: { status: 'PUBLISHED', priceMinor: { gt: 0 }, id: { notIn: enrolled } }, select: { slug: true } });
  assert.ok(course, 'a paid published course the learner has not bought (npm run import:courses -w @qademy/db)');
  const made = await api('POST', '/studio/drafts', { session: s.teacher, body: { title: 'TB Accessible Course' } });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  draftIds.push(made.body.id);
  s.draft = made.body.id;
  const page = (title, kind = 'text') => ({ id: rid(), title, kind, markdown: `${title}.`, ...(kind === 'code' ? { code: 'print(1)' } : {}) });
  const content = { modules: [{ id: rid(), title: 'Module 1', lessons: [{ id: rid(), title: '1.1 Start', pages: [page('Welcome'), page('First code', 'code')] }] }] };
  const details = {
    slug: 'tb-a11y-course', title: 'TB Accessible Course', subtitle: '', description: '', level: 'BEGINNER', outcomes: [], requirements: [],
    priceMinor: 0, codeLanguage: 'PYTHON', previewPages: 1, categoryId: null,
  };
  const saved = await api('PUT', `/studio/drafts/${s.draft}`, { session: s.teacher, body: { details, content } });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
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

const themeOf = (p) => p.evaluate(() => document.documentElement.dataset.theme);
const themeCookie = async (context) => (await context.cookies(WEB)).find((c) => c.name === THEME_COOKIE)?.value ?? null;
/** Sign the journey's browser in as `who` (or out), with a theme cookie or none. */
async function as(j, who, theme) {
  await j.context.clearCookies();
  const cookies = [];
  if (who) cookies.push({ name: SESSION_COOKIE, value: s[who], url: WEB });
  if (theme) cookies.push({ name: THEME_COOKIE, value: theme, url: WEB });
  if (cookies.length) await j.context.addCookies(cookies);
}

tc('UI-40', () =>
  run('UI-40', {}, async (j) => {
    const { page: p, context } = j;
    // System, with the device in light mode, then in dark mode: the page follows, even while it is open.
    await p.emulateMedia({ colorScheme: 'light' });
    await j.go('/');
    assert.equal(await themeOf(p), 'light');
    await p.emulateMedia({ colorScheme: 'dark' });
    await p.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
    assert.equal(await themeCookie(context), null, 'no choice is saved for System');
    await j.step('System theme: the page follows the device, which is now dark');

    // Choosing Light overrides the device and is kept; the colors change with it.
    const button = p.getByRole('banner').getByRole('button', { name: /^Theme: / });
    assert.equal(await button.getAttribute('aria-label'), 'Theme: System');
    await button.click();
    const menu = p.getByRole('menu', { name: 'Theme' });
    assert.equal(await menu.getByRole('menuitemradio', { name: 'System' }).getAttribute('aria-checked'), 'true');
    await j.step('Theme menu: System, Light and Dark, with System checked');
    await menu.getByRole('menuitemradio', { name: 'Light' }).click();
    assert.equal(await themeOf(p), 'light');
    assert.equal(await themeCookie(context), 'light');
    assert.equal(await button.getAttribute('aria-label'), 'Theme: Light');
    const bodyColor = () => p.evaluate(() => getComputedStyle(document.body).backgroundColor);
    assert.equal(await bodyColor(), 'rgb(255, 255, 255)');

    // Dark: kept across a reload and set before the page shows (the server sends light; the script corrects it first).
    await button.click();
    await menu.getByRole('menuitemradio', { name: 'Dark' }).click();
    assert.equal(await themeCookie(context), 'dark');
    assert.equal(await bodyColor(), 'rgb(18, 20, 23)');
    const html = await (await fetch(`${WEB}/`, { headers: { cookie: `${THEME_COOKIE}=dark` } })).text();
    assert.match(html, /<html[^>]*data-theme="light"/, 'the server renders the default theme');
    assert.match(html, /<head>.*?<script>\(function\(\)\{try\{var d=document\.documentElement/s, 'the theme script comes first in <head>');
    await p.emulateMedia({ colorScheme: 'light' });
    await p.reload({ waitUntil: 'domcontentloaded' });
    assert.equal(await themeOf(p), 'dark', 'dark from the first paint, whatever the device says');
    await settle(p);
    assert.ok(await p.getByRole('img', { name: 'Qademy' }).first().isVisible(), 'a logo shows');
    assert.match(await p.locator('header img:visible').first().getAttribute('src'), /reversed/, 'the light logo for dark pages');
    await j.step('Choose Dark: kept after a reload, with the light logo', { fullPage: true });

    // On a phone the header has no room: the theme menu is in the footer, and opens upwards.
    await p.setViewportSize({ width: 360, height: 760 });
    assert.equal(await button.isVisible(), false, 'not in the header on a phone');
    const footerButton = p.getByRole('contentinfo').getByRole('button', { name: 'Theme: Dark' });
    await footerButton.scrollIntoViewIfNeeded();
    await footerButton.click();
    await p.getByRole('contentinfo').getByRole('menuitemradio', { name: 'System' }).click();
    assert.equal(await themeCookie(context), null, 'System forgets the choice');
    assert.equal(await themeOf(p), 'light', 'and follows the device (light) again');
    await j.step('Phone: the footer has the theme menu; System follows the device again');
    await p.setViewportSize({ width: 1366, height: 860 });

    // The course player follows the site (its Midnight theme when dark) until the learner picks a player theme.
    await as(j, 'learner', 'dark');
    await j.go(`/learn/${course.slug}`);
    let frame = await playerFrame(p);
    const playerTheme = () => frame.evaluate(() => document.documentElement.dataset.theme);
    assert.equal(await playerTheme(), 'midnight');
    await j.step('Course player with the site dark: the player is dark too');

    // The player page has the theme menu in its top bar, and the player changes at once, without reloading.
    const barButton = p.getByRole('button', { name: /^Theme: / });
    assert.equal(await barButton.getAttribute('aria-label'), 'Theme: Dark');
    await frame.evaluate(() => {
      window.__sameLoad = true;
    });
    await barButton.click();
    await p.getByRole('menuitemradio', { name: 'Light' }).click();
    await frame.waitForFunction(() => document.documentElement.dataset.theme === 'classic');
    assert.equal(await themeOf(p), 'light');
    assert.equal(await frame.evaluate(() => window.__sameLoad), true, 'the player was not reloaded');
    assert.match(await frame.locator('.brand img').getAttribute('src'), /img\/logo\.svg$/, 'the player shows its logo for light pages');
    await j.step('Choose Light in the player page\'s top bar: the player turns light at once');

    // The player's own colour menu offers the site's themes, System, Light and Dark, not the package's five.
    await frame.locator('#theme-btn').click();
    const items = frame.locator('#theme-menu .theme-item');
    assert.deepEqual(await items.locator('.nm').evaluateAll((els) => els.map((e) => e.firstChild.textContent.trim())), ['System', 'Light', 'Dark']);
    assert.equal(await frame.locator('#theme-menu').getAttribute('aria-label'), 'Theme');
    assert.equal(await frame.locator('#theme-menu .theme-item[aria-checked="true"]').getAttribute('data-id'), 'light');
    assert.equal(await frame.evaluate(() => document.activeElement?.dataset.id), 'light', 'it opens on the current choice');
    await j.step("The player's theme menu: System, Light and Dark, with Light checked");

    // Choosing Dark there is the site's choice: the player, the page around it and the top-bar menu all change.
    await frame.locator('#theme-menu .theme-item[data-id="dark"]').click();
    await frame.waitForFunction(() => document.documentElement.dataset.theme === 'midnight');
    assert.equal(await themeOf(p), 'dark', 'the page around the player turns dark');
    assert.equal(await themeCookie(context), 'dark', 'saved as the site theme');
    await p.waitForFunction(() => document.querySelector('[aria-label^="Theme: "]')?.getAttribute('aria-label') === 'Theme: Dark');
    assert.equal(await frame.locator('#theme-menu').isHidden(), true, 'the menu closes');
    assert.equal(await frame.evaluate(() => document.activeElement?.id), 'theme-btn', 'and focus returns to its button');
    await j.step("Choose Dark in the player's menu: the whole page turns dark and the top bar says Dark");

    // A theme saved by the player's old menu (Sepia) no longer wins: the player shows the site's theme.
    await frame.evaluate(() => localStorage.setItem('qademy:theme', JSON.stringify('sepia')));
    await p.reload();
    frame = await playerFrame(p);
    assert.equal(await playerTheme(), 'midnight', 'an old player theme is replaced by the site theme');
    // System follows the device, in the player too.
    await frame.locator('#theme-btn').click();
    await frame.locator('#theme-menu .theme-item[data-id="system"]').click();
    assert.equal(await themeCookie(context), null);
    await p.emulateMedia({ colorScheme: 'light' });
    await frame.waitForFunction(() => document.documentElement.dataset.theme === 'classic');
    await p.emulateMedia({ colorScheme: 'dark' });
    await frame.waitForFunction(() => document.documentElement.dataset.theme === 'midnight');
    await j.step('System in the player follows the device, now dark');
    await p.emulateMedia({ colorScheme: 'light' });
  }),
);

tc('UI-41', () =>
  run('UI-41', { session: s.learner }, async (j) => {
    const { page: p } = j;
    // The first Tab reaches "Skip to main content", shown at the top; Enter moves focus to the page's content.
    await j.go('/my-learning');
    await p.keyboard.press('Tab');
    const skip = p.getByRole('link', { name: 'Skip to main content' });
    assert.ok(await skip.evaluate((e) => e === document.activeElement), 'the skip link is first');
    const box = await skip.boundingBox();
    assert.ok(box && box.y >= 0 && box.y < 40, 'and it is shown while focused');
    await j.step('First Tab: "Skip to main content" appears at the top');
    await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(() => document.activeElement?.id), 'main', 'focus is on the main content');
    await p.keyboard.press('Tab');
    assert.ok(await p.evaluate(() => !document.querySelector('header')?.contains(document.activeElement)), 'the next Tab stays in the content');
    await j.step('Enter: focus moves past the header to the content');

    // The theme menu by keyboard: arrows open it on the checked item and move through it, Escape closes it.
    const button = p.getByRole('banner').getByRole('button', { name: /^Theme: / });
    await button.focus();
    await p.keyboard.press('ArrowDown');
    const focused = () => p.evaluate(() => document.activeElement?.textContent?.trim());
    assert.match(await focused(), /^System/, 'opens on the current choice');
    assert.equal(await button.getAttribute('aria-expanded'), 'true');
    await p.keyboard.press('ArrowDown');
    assert.match(await focused(), /^Light/);
    await p.keyboard.press('End');
    assert.match(await focused(), /^Dark/);
    await p.keyboard.press('ArrowDown');
    assert.match(await focused(), /^System/, 'wraps round');
    await j.step('Theme menu by keyboard: Down opens it on System; arrows, End and wrapping');
    await p.keyboard.press('Escape');
    assert.equal(await p.getByRole('menu', { name: 'Theme' }).count(), 0, 'Escape closes it');
    assert.ok(await button.evaluate((e) => e === document.activeElement), 'and focus returns to the button');
    await p.keyboard.press('Enter');
    await p.keyboard.press('ArrowUp'); // Up from System wraps round to Dark
    await p.keyboard.press('Enter');
    assert.equal(await themeOf(p), 'dark', 'Enter chooses');
    assert.ok(await button.evaluate((e) => e === document.activeElement), 'and focus returns to the button');
    await j.step('Enter, Up, Enter: Dark is chosen and focus is back on the button');

    // Every control has a visible focus outline in the dark theme too.
    const outline = await button.evaluate((e) => getComputedStyle(e).outlineStyle + ' ' + getComputedStyle(e).outlineColor);
    assert.match(outline, /^solid rgb\(98, 199, 187\)/, 'the focus ring is the light teal in the dark theme');

    // The player's Prev on the first page leads nowhere: it is marked disabled and Tab skips it; Next is a link.
    await j.go(`/learn/${course.slug}`);
    const frame = await playerFrame(p);
    const first = await frame.evaluate(() => window.QADEMY.modules[0].sections[0].pages[0].id);
    await frame.evaluate((id) => {
      location.hash = id;
    }, first);
    await p.waitForTimeout(300);
    const prev = frame.locator('#foot-prev');
    assert.equal(await prev.getAttribute('aria-disabled'), 'true');
    assert.equal(await prev.getAttribute('tabindex'), '-1');
    assert.equal(await frame.locator('#foot-next').getAttribute('aria-disabled'), null);
    await frame.locator('#foot-next').click();
    await p.waitForTimeout(300);
    assert.equal(await prev.getAttribute('aria-disabled'), null, 'on the second page Prev works again');
    await j.step('Player: Prev on the first page is disabled for screen readers and skipped by Tab');
    await j.context.clearCookies();
  }),
);

tc('UI-42', () =>
  run('UI-42', {}, async (j) => {
    const { page: p } = j;
    const pages = [
      [null, '/'], [null, '/courses'], [null, `/courses/${course.slug}`], [null, '/login'], [null, '/signup'], [null, '/forgot-password'], [null, '/course-languages'],
      ['learner', '/my-learning'], ['learner', '/account'], ['learner', '/purchases'], ['learner', '/cart'],
      ['teacher', '/instructor'], ['teacher', '/instructor/payout'], ['teacher', `/instructor/courses/${s.draft}`],
      ['mod', '/admin/review'], ['mod', '/admin/courses'], ['mod', '/admin/categories'], ['mod', '/admin/users'], ['mod', `/admin/users/${s.learnerUser.id}`],
    ];
    const problems = [];
    const check = async (label) => {
      const found = await axeViolations(p);
      if (found.length) problems.push(`${label}:\n${describeViolations(found)}`);
    };
    for (const theme of ['light', 'dark']) {
      for (const [who, path] of pages) {
        await as(j, who, theme);
        await j.go(path);
        assert.equal(await themeOf(p), theme);
        await check(`${theme} ${who ?? 'guest'} ${path}`);
      }
      // Menus and dialogs open, and the course player's own page.
      await as(j, 'learner', theme);
      await j.go('/');
      await p.getByRole('banner').getByRole('button', { name: /^Theme: / }).click();
      await check(`${theme} theme menu`);
      await p.keyboard.press('Escape');
      await p.getByRole('link', { name: 'Explore' }).first().focus();
      await p.waitForTimeout(300);
      await check(`${theme} Explore menu`);
      await p.getByRole('link', { name: /account,/ }).focus();
      await p.waitForTimeout(300);
      await check(`${theme} account menu`);
      await j.go(`/courses/${course.slug}`);
      await p.getByRole('button', { name: /^Buy for/ }).first().click();
      await p.getByRole('dialog').waitFor();
      await check(`${theme} checkout dialog`);
      if (theme === 'dark') await j.step('Dark theme: the checkout dialog, with no WCAG problems');
      await j.go(`/learn/${course.slug}`);
      const frame = await playerFrame(p);
      const inPlayer = await frame.evaluate(async (code) => {
        if (!('axe' in window)) new Function(code)();
        const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }, resultTypes: ['violations'] });
        return r.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')}`));
      }, (await import('node:fs')).readFileSync((await import('node:module')).createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8'));
      if (inPlayer.length) problems.push(`${theme} course player:\n${inPlayer.join('\n')}`);
      if (theme === 'dark') await j.step('Dark theme: the course player, with no WCAG problems');
    }
    assert.equal(problems.length, 0, `WCAG 2.1 A and AA problems:\n${problems.join('\n\n')}`);

    // Reflow: nothing scrolls sideways at 320 px (a 1280 px window zoomed to 400 %).
    // A desktop window has a 15 px scrollbar in it, which leaves 305 px; Chrome without a window has none, so it gets 305.
    await p.setViewportSize({ width: 320, height: 640 });
    await as(j, null, null);
    await j.go('/');
    if ((await p.evaluate(() => document.documentElement.clientWidth)) === 320) await p.setViewportSize({ width: 305, height: 640 });
    const wide = [];
    for (const [who, path] of pages) {
      await as(j, who, null);
      await j.go(path);
      const width = await p.evaluate(() => {
        window.scrollTo(400, 0);
        return window.scrollX;
      });
      if (width > 0) wide.push(`${path} scrolls ${width}px sideways`);
    }
    assert.deepEqual(wide, [], 'no page scrolls sideways at 320 px');
    await as(j, 'learner', null);
    await j.go('/purchases');
    await j.step('320 px wide: the purchases table scrolls in its own box; the page does not scroll sideways');
  }),
  // 18 pages in two themes and at 320 px take 80 to 100 seconds alone, more in a full run: more than the runner's 2 minutes.
  { timeout: 300_000 },
);
