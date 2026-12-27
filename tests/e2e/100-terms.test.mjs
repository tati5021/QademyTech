/** The Terms of Use's page (FR-ACC-001): UI-195. The links at sign-up are checked where people sign up, in UI-06 and UI-23. */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { policyBlanks, TERMS, TERMS_DRAFT } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, MOBILE, saveEvidence, settle } from './browser.mjs';
import { assertStackUp, cleanUp, prisma, WEB } from './helpers.mjs';

before(assertStackUp);
after(async () => {
  saveEvidence();
  await closeBrowser();
  await cleanUp();
  await prisma.$disconnect();
});

tc('UI-195', async () => {
  const j = await journey('UI-195');
  const { page, context } = j;
  const accessible = async () => {
    await settle(page);
    const found = await axeViolations(page);
    assert.deepEqual(found, [], describeViolations(found));
  };
  const title = page.getByRole('heading', { level: 1, name: 'Terms of Use' });
  try {
    await j.go('/');
    await page.getByRole('contentinfo').getByRole('link', { name: 'Terms', exact: true }).click();
    await title.waitFor();
    assert.equal(new URL(page.url()).pathname, '/terms');
    assert.equal(await page.getByRole('note').filter({ hasText: 'This is a draft' }).count(), TERMS_DRAFT ? 1 : 0);
    assert.equal(await page.locator('meta[name="robots"][content*="noindex"]').count(), TERMS_DRAFT ? 1 : 0);
    assert.deepEqual(new Set(await page.locator('mark').allTextContents()), new Set(policyBlanks(TERMS)), 'every blank is marked');
    assert.equal(await page.getByRole('main').getByRole('heading', { level: 2 }).count(), TERMS.length);
    await accessible();
    await j.step('The terms, from the footer');

    await context.addCookies([{ name: 'qademy-theme', value: 'dark', url: WEB }]);
    await page.setViewportSize(MOBILE);
    await j.go('/terms#refunds');
    await page.reload(); // the same page with a # doesn't load again by itself, and would stay light
    await title.waitFor();
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(18, 20, 23)', 'the dark theme');
    assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);
    await accessible();
    await j.step('Refunds, on a phone in the dark theme');

    for (const [name, path] of [['Instructor Terms', '/instructor/terms'], ['Affiliate Terms', '/affiliate/terms'], ['Privacy policy', '/privacy']]) {
      await j.go('/terms');
      await page.getByRole('main').getByRole('link', { name, exact: true }).click();
      await page.waitForURL(`**${path}`);
    }
    assert.deepEqual(j.evidence.consoleErrors, []);
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
}, { timeout: 120_000 });
