/** The privacy policy's page and the links to it (NFR-005): UI-194. The links at sign-up are checked where people sign up, in UI-06 and UI-23. */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { policyBlanks, PRIVACY_POLICY, PRIVACY_POLICY_DRAFT } from '@qademy/shared';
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

tc('UI-194', async () => {
  const j = await journey('UI-194');
  const { page, context } = j;
  const accessible = async () => {
    await settle(page);
    const found = await axeViolations(page);
    assert.deepEqual(found, [], describeViolations(found));
  };
  const title = page.getByRole('heading', { level: 1, name: 'Privacy policy' });
  try {
    await j.go('/');
    await page.getByRole('contentinfo').getByRole('link', { name: 'Privacy policy' }).click();
    await title.waitFor();
    assert.equal(new URL(page.url()).pathname, '/privacy');
    const draft = page.getByRole('note').filter({ hasText: 'This is a draft' });
    assert.equal(await draft.count(), PRIVACY_POLICY_DRAFT ? 1 : 0);
    assert.equal(await page.locator('meta[name="robots"][content*="noindex"]').count(), PRIVACY_POLICY_DRAFT ? 1 : 0);
    const marked = new Set(await page.locator('mark').allTextContents());
    assert.deepEqual(marked, new Set(policyBlanks()), 'every blank is marked');
    assert.equal(await page.getByRole('main').getByRole('heading', { level: 2 }).count(), PRIVACY_POLICY.length);
    await accessible();
    await j.step('The policy, from the footer');

    await page.getByRole('navigation', { name: 'On this page' }).getByRole('link', { name: 'Your rights' }).click();
    assert.equal(new URL(page.url()).hash, '#your-rights');
    await page.waitForFunction(() => { const y = document.getElementById('your-rights').getBoundingClientRect().top; return y >= 0 && y < innerHeight; });
    await j.step('Its list of parts leads to “Your rights”');

    await context.addCookies([{ name: 'qademy-theme', value: 'dark', url: WEB }]);
    await page.setViewportSize(MOBILE);
    await j.go('/privacy');
    await title.waitFor();
    assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, 'only the tables scroll sideways');
    await accessible();
    await j.step('On a phone, in the dark theme');

    await j.go('/login');
    assert.equal(await page.getByRole('link', { name: 'Privacy', exact: true }).getAttribute('href'), '/privacy');
    await j.go('/cookies');
    await page.getByRole('main').getByRole('link', { name: 'Privacy policy' }).click();
    await title.waitFor();
    assert.deepEqual(j.evidence.consoleErrors, []);
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
}, { timeout: 120_000 });
