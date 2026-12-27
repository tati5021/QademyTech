/**
 * The WCAG 2.1 AA audit's findings, kept fixed (NFR-012), suite UI-153 to UI-158. UI-40 to UI-42 check the main pages;
 * these check the rest of the pages, and what a scan alone doesn't show:
 *
 *  - UI-153, UI-154: axe-core on the other pages of visitors, learners, instructors and Admin, in both themes, each with one
 *    main heading and a title of its own, and nothing cut off or sideways with wider text spacing at 320 px (1.4.10, 1.4.12).
 *  - UI-155: a wrong address shows the site's own page.
 *  - UI-156: the suggestions on the log-in page can be paused (2.2.2).
 *  - UI-157: the course player: a quiz's Prev, its heading, and code that scrolls by keyboard.
 *  - UI-158: the course builder: an error is read out with its field, and boxes that scroll are reached by keyboard.
 *
 * Its accounts are tb-… and its draft tb-wcag-…; all are deleted afterwards.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_SUPER_ADMIN } from '@qademy/db/dist/test-fixtures.js';
import { SESSION_COOKIE } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, playerFrame, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, login, prisma, reseed, TEST_LEARNER, WEB } from './helpers.mjs';

const QUIZ_COURSE = 'c-essentials-1';
const s = {};
let reader; // a new learner enrolled in QUIZ_COURSE
let draft;
const removeDrafts = () => prisma.courseDraft.deleteMany({ where: { slug: { startsWith: 'tb-wcag' } } });
const rid = () => Math.random().toString(36).slice(2, 14).padEnd(12, 'a');

before(async () => {
  await assertStackUp();
  await reseed();
  await removeDrafts();
  for (const [who, email, password] of [
    ['learner', TEST_LEARNER.email, TEST_LEARNER.passwordTimeline.at(-1)],
    ['teacher', TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password],
    ['admin', TEST_SUPER_ADMIN.email, TEST_SUPER_ADMIN.password],
  ]) {
    const res = await login(email, password);
    assert.equal(res.status, 200, `log in as ${email}`);
    s[who] = res.session.value;
  }
  reader = await createAccount('wcag');
  const course = await prisma.course.findUniqueOrThrow({ where: { slug: QUIZ_COURSE }, select: { id: true } });
  await prisma.enrollment.create({ data: { userId: reader.user.id, courseId: course.id } });
  const made = await api('POST', '/studio/drafts', { session: s.teacher, body: { title: 'TB WCAG Course' } });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  draft = made.body.id;
  const content = { modules: [{ id: rid(), title: 'Module 1', lessons: [{ id: rid(), title: '1.1 Start', pages: [{ id: rid(), title: 'Welcome', kind: 'text', markdown: 'Welcome.' }] }] }] };
  const details = {
    slug: 'tb-wcag-course', title: 'TB WCAG Course', subtitle: '', description: '', level: 'BEGINNER', outcomes: [], requirements: [],
    priceMinor: 0, codeLanguage: 'PYTHON', previewPages: 1, categoryId: null,
  };
  const saved = await api('PUT', `/studio/drafts/${draft}`, { session: s.teacher, body: { details, content } });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeDrafts();
  await cleanUp();
  await prisma.$disconnect();
});

const sidewaysBy = (p) =>
  p.evaluate(() => {
    window.scrollTo(400, 0);
    const by = window.scrollX;
    window.scrollTo(0, 0);
    return by;
  });
/** The spacing WCAG 1.4.12 says a page must bear. */
const SPACING = '* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important } p { margin-bottom: 2em !important }';

/** Check each page in both themes, then with wider text spacing at 320 px. */
async function checkPages(id, groups) {
  const j = await journey(id);
  try {
    const { page: p, context } = j;
    const problems = [];
    const titles = new Map();
    for (const [who, paths] of groups) {
      for (const theme of ['light', 'dark']) {
        await context.clearCookies({ name: SESSION_COOKIE });
        await context.addCookies([{ name: 'qademy-theme', value: theme, url: WEB }, ...(who ? [{ name: SESSION_COOKIE, value: s[who], url: WEB }] : [])]);
        for (const path of paths) {
          await j.go(path);
          const label = `${theme} ${who ?? 'visitor'} ${path}`;
          if (new URL(p.url()).pathname !== path) problems.push(`${label}: went to ${p.url()}`);
          const found = await axeViolations(p);
          if (found.length) problems.push(`${label}:\n${describeViolations(found)}`);
          if (theme === 'dark') continue;
          const h1 = await p.locator('h1').count();
          if (h1 !== 1) problems.push(`${label}: ${h1} main headings`);
          const title = await p.title();
          if (titles.has(title)) problems.push(`${label}: the title “${title}” is also that of ${titles.get(title)}`);
          titles.set(title, path);
          await p.setViewportSize({ width: 305, height: 640 }); // 320 px with a 15 px scrollbar
          const narrow = await sidewaysBy(p);
          await p.setViewportSize({ width: 360, height: 760 });
          const style = await p.addStyleTag({ content: SPACING });
          const spaced = await sidewaysBy(p);
          await style.evaluate((el) => el.remove());
          await p.setViewportSize({ width: 1366, height: 860 });
          if (narrow || spaced) problems.push(`${label}: scrolls sideways, ${narrow} px at 320 px wide, ${spaced} px with wider text spacing`);
        }
      }
      await j.step(`${who ?? 'visitor'}: ${paths.length} pages checked in both themes; this is the last, in the dark theme`);
    }
    assert.equal(problems.length, 0, `problems:\n${problems.join('\n\n')}`);
  } finally {
    await j.close();
  }
}

tc('UI-153', () =>
  checkPages('UI-153', [
    [null, ['/paths', '/subscribe', '/sitemap', '/cookies', '/privacy', '/terms', '/currency', '/business', '/affiliate/terms', '/no-such-page']],
    ['learner', ['/', '/wishlist', '/cart', '/notifications', '/achievements', '/affiliate', '/gifts']],
  ]), { timeout: 240_000 });

tc('UI-154', () =>
  checkPages('UI-154', [
    ['teacher', ['/instructor/questions', '/instructor/submissions', '/instructor/announcements', '/instructor/coupons', '/instructor/verification']],
    ['admin', ['/admin', '/admin/audit', '/admin/transactions', '/admin/learning-paths', '/admin/payouts', '/admin/coupons']],
  ]), { timeout: 240_000 });

tc('UI-155', async () => {
  const j = await journey('UI-155');
  try {
    const { page: p } = j;
    for (const path of ['/no-such-page', '/courses/no-such-course']) {
      const res = await p.goto(WEB + path);
      await settle(p);
      assert.equal(res.status(), 404, path);
      assert.equal(await p.title(), 'Page not found | Qademy', path);
      assert.equal(await p.locator('h1').innerText(), 'This page could not be found', path);
      assert.equal(await p.getByRole('banner').count(), 1, `${path} has the site's header`);
      assert.equal(await p.locator('main#main').count(), 1, `${path} has a main part for the skip link`);
    }
    await j.step('A wrong address: the site’s header, what happened, and ways on');
    await p.getByRole('main').getByRole('link', { name: 'Browse courses' }).click();
    await p.waitForURL(/\/courses$/);
  } finally {
    await j.close();
  }
});

tc('UI-156', async () => {
  const j = await journey('UI-156');
  try {
    const { page: p } = j;
    await j.go('/login');
    const text = p.locator('aside [class*="fadein"]');
    const first = await text.innerText();
    await p.waitForFunction((was) => document.querySelector('aside [class*="fadein"]').textContent !== was, first, { timeout: 8000 });
    await p.getByRole('button', { name: 'Pause suggestions' }).focus();
    await p.keyboard.press('Enter');
    const paused = await text.innerText();
    await p.waitForTimeout(4500);
    assert.equal(await text.innerText(), paused, 'nothing changes while paused');
    await j.step('Pause suggestions: they stay as they are');
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await j.go('/login');
    await p.getByRole('button', { name: 'Play suggestions' }).waitFor();
  } finally {
    await j.close();
  }
});

tc('UI-157', async () => {
  const j = await journey('UI-157', { session: reader.session, viewport: { width: 1000, height: 800 } });
  try {
    const { page: p } = j;
    await j.go(`/learn/${QUIZ_COURSE}?page=c1-final-test`);
    const frame = await playerFrame(p);
    await frame.locator('#q-start').click();
    await frame.locator('#q-prev:disabled').waitFor();
    // By role: only what a screen reader meets, not the lesson's part, which is hidden during a quiz.
    const heading = frame.getByRole('heading', { level: 1 });
    await heading.first().waitFor({ state: 'attached' });
    assert.equal(await heading.count(), 1, 'a question has one main heading');
    await j.step('The first question: Prev leads nowhere, and is marked so');
    await frame.locator('#q-next').click();
    await frame.locator('#q-prev:enabled').waitFor();
    await frame.locator('#q-prev').click();
    await frame.locator('#q-prev:disabled').waitFor();

    // A line of code longer than its box: a Tab stop, so the arrow keys scroll it.
    await heading.first().waitFor({ state: 'attached' });
    const reached = await frame.evaluate(async () => {
      const pre = document.createElement('pre');
      pre.style.cssText = 'width:200px;overflow:auto;white-space:pre';
      pre.textContent = 'x'.repeat(400);
      const short = document.createElement('pre');
      short.textContent = 'x';
      document.querySelector('.quiz-q').append(pre, short);
      await new Promise((r) => setTimeout(r, 500));
      return [pre.tabIndex, short.tabIndex];
    });
    assert.deepEqual(reached, [0, -1], 'only code that scrolls is a Tab stop');
  } finally {
    await j.close();
  }
});

tc('UI-158', async () => {
  const j = await journey('UI-158', { session: s.teacher });
  try {
    const { page: p } = j;
    await j.go(`/instructor/courses/${draft}`);
    const video = p.locator('input[id^="video-"]').first();
    if (!(await video.isVisible())) await p.getByRole('button', { name: 'Welcome' }).first().click();
    await video.fill('http://videos.example.com/lesson.mov');
    const error = await video.getAttribute('aria-describedby');
    assert.ok(error, 'the field names its error');
    assert.match(await p.locator(`[id="${error}"]`).innerText(), /https/);
    await j.step('A video address that can’t be used: the error belongs to its field');
    await video.fill('');
    assert.equal(await video.getAttribute('aria-describedby'), null);
    assert.equal(await p.getByRole('region', { name: 'Preview', exact: true }).first().getAttribute('tabindex'), '0', 'the preview can be scrolled by keyboard');

    // In review nothing can be typed; the details can still be scrolled by keyboard.
    await prisma.courseDraft.update({ where: { id: draft }, data: { status: 'IN_REVIEW' } });
    await j.go(`/instructor/courses/${draft}`);
    const details = p.locator('#details-body');
    if (await details.isHidden()) await p.locator('button[aria-controls="details-body"]').first().click();
    await details.focus();
    assert.equal(await details.evaluate((el) => document.activeElement === el), true);
    const found = await axeViolations(p);
    assert.equal(found.length, 0, describeViolations(found));
    await j.step('In review: the course details are reached by keyboard');
  } finally {
    await j.close();
  }
});
