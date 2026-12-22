/**
 * Prices in the learner's local currency (FR-PAY-003): suite API-CUR, and UI-121 and UI-122. They are for information:
 * everything is still sold in rupees.
 *
 * The rates are set to known ones, and one course is made free, while the cases run; both are put back afterwards. Every account is a throwaway (tb-…).
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { localPrice } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, prisma, WEB } from './helpers.mjs';

const PAID = 'python-essentials-2';
/** Made free while the cases run. */
const FREE = 'python-for-testing-2';
const RATES = { AED: 0.04, EUR: 0.01, GBP: 0.008, USD: 0.0125 };
const DAY = 24 * 60 * 60 * 1000;
const today = new Date(new Date().toISOString().slice(0, 10));
let saved = [];
let freePrice = null;
let price = 0;
const rupees = (minor) => `₹${(minor / 100).toLocaleString('en-IN')}`;

const setRates = async (asOf) => {
  await prisma.exchangeRate.deleteMany();
  // fetchedAt is now, so the API doesn't fetch the real ones meanwhile.
  await prisma.exchangeRate.createMany({ data: Object.entries(RATES).map(([currency, perRupee]) => ({ currency, perRupee, asOf, fetchedAt: new Date() })) });
};
const setPrefs = (session, body) => api('PUT', '/account/preferences', { session, body });
const html = async (path, { session, cookie = '', headers = {} } = {}) => {
  const res = await fetch(`${WEB}${path}`, { headers: { ...headers, cookie: [session && `qademy_session=${encodeURIComponent(session)}`, cookie].filter(Boolean).join('; ') } });
  assert.equal(res.status, 200, path);
  return res.text();
};
const noProblems = async (page, where) => {
  for (const colorScheme of ['dark', 'light']) {
    await page.emulateMedia({ colorScheme });
    await page.waitForTimeout(800);
    const found = await axeViolations(page);
    assert.equal(found.length, 0, `${where}, ${colorScheme}: ${describeViolations(found)}`);
  }
};

before(async () => {
  await assertStackUp();
  saved = await prisma.exchangeRate.findMany();
  await setRates(today);
  freePrice = (await prisma.course.findUniqueOrThrow({ where: { slug: FREE }, select: { priceMinor: true } })).priceMinor;
  await prisma.course.update({ where: { slug: FREE }, data: { priceMinor: 0 } });
  const course = (await api('GET', `/catalog/courses/${PAID}`)).body;
  price = course.sale?.priceMinor ?? course.priceMinor;
  assert.ok(price > 0, `${PAID} is a paid course`);
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  if (freePrice !== null) await prisma.course.update({ where: { slug: FREE }, data: { priceMinor: freePrice } });
  await prisma.exchangeRate.deleteMany();
  if (saved.length) await prisma.exchangeRate.createMany({ data: saved });
  await cleanUp();
});

tc('API-CUR-01', async () => {
  const get = async () => (await api('GET', '/catalog/currencies')).body;
  assert.deepEqual(await get(), { asOf: today.toISOString().slice(0, 10), rates: RATES });
  const page = `/courses/${PAID}`;
  const cookie = 'qademy_currency=USD';
  const usd = localPrice(price, 'USD', RATES.USD);
  assert.ok((await html(page, { cookie })).includes(usd));
  try {
    // A long weekend is fine; after 10 days no local price is shown.
    await setRates(new Date(today.getTime() - 5 * DAY));
    assert.equal(Object.keys((await get()).rates).length, 4);
    await setRates(new Date(today.getTime() - 11 * DAY));
    assert.deepEqual(await get(), { asOf: null, rates: {} });
    const old = await html(page, { cookie });
    assert.ok(!old.includes(usd), 'no price from old rates');
    assert.ok(old.includes(rupees(price)), 'the rupee price stays');
  } finally {
    await setRates(today);
  }
});

tc('API-CUR-02', async () => {
  const a = await createAccount('cur-api');
  const me = async () => (await api('GET', '/auth/me', { session: a.session })).body.user;
  assert.equal((await api('GET', '/account/preferences', { session: a.session })).body.currency, null, 'none chosen');
  await prisma.user.update({ where: { id: a.user.id }, data: { country: 'AE' } });
  assert.deepEqual([(await me()).currency, (await me()).homeCurrency], [null, 'AED']);

  const set = await setPrefs(a.session, { currency: 'GBP' });
  assert.equal(set.status, 200, JSON.stringify(set.body));
  assert.equal(set.body.currency, 'GBP');
  assert.equal((await me()).currency, 'GBP');
  assert.equal((await api('GET', '/account/export', { session: a.session })).body.account.currency, 'GBP');
  // Other preferences leave it alone.
  assert.equal((await setPrefs(a.session, { timeZone: 'Asia/Dubai' })).body.currency, 'GBP');
  for (const currency of ['gbp', 'XYZ', '', 'GBPX', 5]) assert.equal((await setPrefs(a.session, { currency })).status, 400, String(currency));
  assert.equal((await me()).currency, 'GBP', 'nothing changed');
  assert.equal((await setPrefs(undefined, { currency: 'GBP' })).status, 401);
  assert.equal((await setPrefs(a.session, { currency: null })).body.currency, null, 'automatic again');
});

tc('API-CUR-03', async (t) => {
  const page = `/courses/${PAID}`;
  const shows = (text, code) => Object.keys(RATES).filter((c) => text.includes(localPrice(price, c, RATES[c]))).join() === (code ?? '');
  // Guests: the country the content network reports, then their own choice; rupees otherwise.
  assert.ok(shows(await html(page)), 'rupees only');
  assert.ok(shows(await html(page, { headers: { 'cf-ipcountry': 'DE' } }), 'EUR'));
  assert.ok(shows(await html(page, { headers: { 'cf-ipcountry': 'DE' }, cookie: 'qademy_currency=GBP' }), 'GBP'));
  assert.ok(shows(await html(page, { headers: { 'cf-ipcountry': 'DE' }, cookie: 'qademy_currency=INR' })), 'rupees chosen');
  assert.ok(shows(await html(page, { cookie: 'qademy_currency=XYZ' })), 'an unknown one is ignored');
  // A currency with no rate shows rupees only.
  assert.ok(!(await html(page, { cookie: 'qademy_currency=JPY' })).includes('JP¥'));

  // Signed in: the account's choice, then the device's, then the sign-up country; never the network's.
  const a = await createAccount('cur-web');
  await prisma.user.update({ where: { id: a.user.id }, data: { country: 'US' } });
  const { session } = a;
  assert.ok(shows(await html(page, { session, headers: { 'cf-ipcountry': 'DE' } }), 'USD'));
  assert.ok(shows(await html(page, { session, cookie: 'qademy_currency=GBP' }), 'GBP'));
  await setPrefs(session, { currency: 'AED' });
  assert.ok(shows(await html(page, { session, cookie: 'qademy_currency=GBP' }), 'AED'));

  // What is charged and invoiced stays in rupees, at the course's price.
  if ((await api('GET', '/payments/config')).body.gateway !== 'SANDBOX') return t.skip('Razorpay keys are set, so the test checkout is off');
  const order = await api('POST', '/payments/checkout', { session, body: { slug: PAID } });
  assert.equal(order.status, 200, JSON.stringify(order.body));
  assert.deepEqual([order.body.currency, order.body.amountMinor], ['INR', price]);
  const paid = await api('POST', '/payments/sandbox/complete', { session, body: { orderId: order.body.orderId, outcome: 'paid', method: 'upi', upiApp: 'phonepe' } });
  assert.equal(paid.status, 200, JSON.stringify(paid.body));
  const row = await prisma.order.findUniqueOrThrow({ where: { id: order.body.orderId }, select: { currency: true, totalMinor: true } });
  assert.deepEqual(row, { currency: 'INR', totalMinor: price });
  const purchases = await html('/purchases', { session });
  assert.ok(purchases.includes(rupees(price)) && !purchases.includes(localPrice(price, 'AED', RATES.AED)), 'Purchases is in rupees');
});

tc('UI-121', async () => {
  const j = await journey('UI-121');
  const { page } = j;
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  try {
    await j.go(`/courses/${PAID}`);
    assert.equal(await page.getByText('≈').count(), 0, 'rupees only at first');
    await page.getByRole('contentinfo').getByRole('link', { name: /Currency:\s*INR/ }).click();
    await page.waitForURL('**/currency');
    await page.getByRole('heading', { name: 'Currency', level: 1 }).waitFor();
    const choose = page.getByLabel('Currency', { exact: true });
    await choose.selectOption('USD');
    await page.getByRole('button', { name: 'Save currency' }).click();
    await page.getByText('Saved. Prices also show in US dollar (USD).').waitFor();
    await page.getByRole('contentinfo').getByRole('link', { name: /Currency:\s*USD/ }).waitFor();
    await noProblems(page, 'Currency');
    await j.step('The footer opens Currency; US dollars are saved on this device');

    const usd = localPrice(price, 'USD', RATES.USD);
    await j.go(`/courses/${PAID}`);
    const card = page.getByRole('complementary');
    await card.getByText(usd, { exact: false }).first().waitFor();
    await card.getByText('You pay in Indian rupees (₹).', { exact: false }).waitFor();
    await card.getByText(`Log in to buy for ${rupees(price)}`).waitFor();
    await noProblems(page, 'course page');
    await j.step('The course page shows about how much it is in dollars; the button stays in rupees');

    await j.go('/courses?q=python');
    await page.locator('#results').waitFor();
    assert.ok(await page.locator('article', { hasText: usd }).count(), 'cards show it too');
    const free = page.locator('article', { has: page.locator(`a[href="/courses/${FREE}"]`) });
    await free.getByText('Free', { exact: true }).waitFor();
    assert.equal(await free.getByText('≈').count(), 0, 'a free course is just Free');
    await j.step('Course cards show it too, and free courses are just Free');

    await page.setViewportSize({ width: 320, height: 700 });
    await j.go(`/courses/${PAID}`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 320), 'fits a small phone');
    await page.getByRole('link', { name: 'Change currency' }).scrollIntoViewIfNeeded();
    await j.step('It fits a small phone');
    assert.deepEqual(errors, [], 'no uncaught errors, hydration included');
  } finally {
    await j.close();
  }
});

tc('UI-122', async () => {
  const a = await createAccount('cur-ui');
  await prisma.user.update({ where: { id: a.user.id }, data: { country: 'AE' } });
  assert.ok((await api('POST', '/cart', { session: a.session, body: { slug: PAID } })).status < 300, 'added to the cart');
  const j = await journey('UI-122', { session: a.session });
  const { page } = j;
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  try {
    await j.go('/cart');
    const total = page.getByRole('region', { name: /^Total/ });
    await total.getByText(localPrice(price, 'AED', RATES.AED)).waitFor();
    await total.getByText(rupees(price), { exact: true }).waitFor();
    await total.getByText('The UAE dirham price is approximate', { exact: false }).waitFor();
    await noProblems(page, 'cart');
    await j.step('A learner from the UAE sees the cart’s total in rupees, and about how much it is in dirhams');

    await total.getByRole('link', { name: 'Change currency' }).click();
    await page.waitForURL('**/currency');
    await page.getByRole('link', { name: 'Account preferences' }).click();
    await page.waitForURL(/\/account/);
    const prefs = page.locator('#preferences');
    const choose = prefs.getByLabel('Currency', { exact: true });
    assert.equal(await choose.inputValue(), '');
    assert.equal(await choose.locator('option').first().textContent(), 'Automatic, by country: UAE dirham (AED)');
    await choose.selectOption('INR');
    await prefs.getByRole('button', { name: 'Save currency' }).click();
    await prefs.getByText('Saved. Prices show in rupees only.').waitFor();
    await noProblems(page, 'Account');
    await j.step('In Account, choosing the Indian rupee shows prices in rupees only');
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: a.user.id }, select: { currency: true } })).currency, 'INR');

    await j.go('/cart');
    await total.getByText(rupees(price), { exact: true }).waitFor();
    assert.equal(await page.getByText('≈').count(), 0);
    await j.step('The cart is in rupees only');
    assert.deepEqual(errors, [], 'no uncaught errors, hydration included');
  } finally {
    await j.close();
  }
});
