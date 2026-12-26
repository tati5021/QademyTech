/**
 * The main journeys in Edge, Firefox and WebKit, Safari's engine (NFR-013), on a computer and at 360 px: UI-187 to UI-189.
 * Chrome is what every other journey uses. Firefox and WebKit: npx playwright-core install firefox webkit.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, DESKTOP, journey, launchEngine, MOBILE, playerFrame, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, makeFree, prisma } from './helpers.mjs';

const FREE = 'c-essentials-1';
const PAID = 'python-essentials-1';
let restorePrices, sandbox;

before(async () => {
  await assertStackUp();
  sandbox = (await api('GET', '/payments/config')).body.gateway === 'SANDBOX';
  restorePrices = await makeFree([FREE]);
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await restorePrices?.();
  await cleanUp();
  await prisma.$disconnect();
});

async function mainJourney(id, engine, viewport, size, joins) {
  const me = await createAccount(`br-${engine}`);
  const j = await journey(id, { engine, viewport, consent: null, joins });
  const { page } = j;
  const faults = [];
  page.on('pageerror', (e) => faults.push(`${page.url()}: ${e.message}`));
  /** Nothing wider than the screen, and no error in the page's code. */
  const fits = async (where) => {
    await settle(page);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(over <= 0, `${where} is ${over} px too wide`);
    assert.deepEqual(faults, [], where);
  };
  const step = (what) => j.step(`${size}: ${what}`);
  const main = page.getByRole('main');
  try {
    await j.go('/');
    await page.getByRole('button', { name: 'Only necessary' }).click();
    await page.getByRole('region', { name: 'Cookies on Qademy' }).waitFor({ state: 'detached' });
    await fits('the home page');
    await step('the home page, cookies chosen');

    await j.go('/courses?q=pyhton');
    await main.getByRole('link', { name: /Python Essentials 1/ }).first().waitFor();
    await fits('search');
    await step('search finds Python courses, also with a slip in the word');

    await j.go('/login');
    await page.getByLabel('Email', { exact: true }).fill(me.email);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByLabel('Password', { exact: true }).fill(me.password);
    await page.getByRole('button', { name: /^Log in/ }).click();
    await page.waitForURL('**/my-learning');
    await fits('My learning');

    await j.go(`/courses/${FREE}`);
    await fits('a course page');
    await page.getByRole('button', { name: 'Enrol for free' }).first().click();
    await page.waitForURL(`**/learn/${FREE}**`);
    const frame = await playerFrame(page);
    await frame.getByRole('link', { name: 'Next page' }).first().click();
    await page.waitForURL(/[?&]page=/);
    await fits('the course player');
    await step('logged in, enrolled, and on the second page of the course');
    const at = new URL(page.url()).searchParams.get('page');
    const lecture = await prisma.lectureProgress.count({ where: { userId: me.user.id, lecture: { sourceKey: `${FREE}/${at}` } } });
    assert.equal(lecture, 1, 'the page is kept');

    if (sandbox) {
      await j.go(`/courses/${PAID}`);
      await page.getByRole('button', { name: 'Buy for ₹750' }).first().click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('radio', { name: /UPI/ }).check();
      await dialog.getByRole('combobox', { name: 'UPI app' }).selectOption({ label: 'PhonePe' });
      await step('buying a course');
      await dialog.getByRole('button', { name: /Pay ₹750 \(test\)/ }).click();
      await page.waitForURL(`**/learn/${PAID}**`);
      await playerFrame(page);
      await j.go('/purchases');
      await main.getByText('UPI (PhonePe)').first().waitFor();
      await fits('Purchases');
      await step('paid, and in Purchases');
    }
  } catch (err) {
    await step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
  return j;
}

for (const [id, engine] of [['UI-187', 'edge'], ['UI-188', 'firefox'], ['UI-189', 'webkit']]) {
  tc(id, async (t) => {
    if (!(await launchEngine(engine))) return t.skip(`${engine} is not on this computer`);
    const desktop = await mainJourney(id, engine, DESKTOP, 'Computer');
    await mainJourney(id, engine, MOBILE, 'Phone', desktop);
  });
}
