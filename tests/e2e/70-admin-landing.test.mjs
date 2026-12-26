/**
 * Where people land after logging in, and the account menu's Admin link (FR-ADM-001) (UI-137).
 *
 * Super admins land on Admin, others on My learning; `?next=` still wins. Uses the seeded super and support admins, and
 * one throwaway super admin for signing in with LinkedIn (the local test page stands in for it).
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { TEST_SUPER_ADMIN, TEST_SUPPORT } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { assertStackUp, cleanUp, codeFrom, createAccount, forgetSignInCodes, prisma, waitForMail } from './helpers.mjs';

const OPTIONS = [
  'dashboard', 'review', 'moderation', 'courses', 'categories', 'site-content', 'learning-paths', 'skill-tests', 'career-tracks', 'users', 'newsletters', 'verifications', 'revenue-share', 'affiliates', 'price-tiers',
  'regional-prices', 'coupons', 'subscriptions', 'payouts', 'transactions', 'system', 'audit',
].map((p) => `/admin/${p}`);

before(assertStackUp);
after(async () => {
  saveEvidence();
  await closeBrowser();
  await cleanUp();
});

/** Log in on the page as a person does: email, password, then the emailed code. */
async function logIn(j, account, path = '/login') {
  const { page } = j;
  await j.context.clearCookies();
  await forgetSignInCodes(account.email);
  await j.go(path);
  await page.getByLabel('Email', { exact: true }).fill(account.email);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: /^Log in/ }).click();
  await page.waitForURL((u) => u.pathname === '/login/two-step');
  const [mail] = await waitForMail(account.email, { subject: 'sign-in code' });
  await page.getByLabel('Sign-in code').fill(codeFrom(mail));
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
}
const at = (j, path) => j.page.waitForURL((u) => u.pathname === path);

tc('UI-137', async () => {
  const j = await journey('UI-137');
  const { page } = j;
  try {
    await logIn(j, TEST_SUPER_ADMIN);
    await at(j, '/admin');
    const main = page.getByRole('main');
    await main.getByRole('heading', { name: 'Admin', exact: true }).waitFor();
    const cards = await main.locator('a[href^="/admin/"]').evaluateAll((els) => els.map((a) => a.getAttribute('href')));
    assert.deepEqual(cards, OPTIONS, 'every option of the Admin page');
    await settle(page);
    const found = await axeViolations(page);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('A super admin logs in and lands on Admin, with every option', { fullPage: true });

    await j.go('/login');
    await at(j, '/admin');
    await j.go('/');
    await page.getByRole('link', { name: `account, ${TEST_SUPER_ADMIN.name}` }).hover();
    const menu = page.getByRole('navigation', { name: 'Account', exact: true });
    const admin = menu.getByRole('link', { name: 'Admin', exact: true });
    await admin.scrollIntoViewIfNeeded();
    assert.equal(await menu.getByText('Admin dashboard').count(), 0);
    await j.step('The account menu has Admin in place of Admin dashboard');
    await admin.click();
    await at(j, '/admin');
    await main.getByRole('heading', { name: 'Admin', exact: true }).waitFor();
    await j.step('Admin in the menu opens the Admin page');

    await logIn(j, TEST_SUPER_ADMIN, '/login?next=/courses');
    await at(j, '/courses');
    await j.step('Logging in on the way to a page still goes to that page');

    await logIn(j, TEST_SUPPORT);
    await at(j, '/my-learning');
    await j.step('A support admin lands on My learning, as before');

    // LinkedIn: the redirect goes to Admin, which sends a super admin without two-step sign-in to turn it on.
    const staff = await createAccount('landing-super');
    await prisma.user.update({ where: { id: staff.user.id }, data: { roles: ['LEARNER', 'ADMIN'], adminRole: 'SUPER_ADMIN' } });
    await j.context.clearCookies();
    await j.go('/login');
    await page.getByRole('link', { name: 'Continue with LinkedIn' }).click();
    await page.getByRole('textbox', { name: 'Email' }).fill(staff.email);
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.waitForURL((u) => u.pathname === '/account' && u.searchParams.get('two-step') === 'required');
    await j.step('A new super admin through LinkedIn: Admin asks for two-step sign-in first');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});
