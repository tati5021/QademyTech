/**
 * Preferences (FR-ACC-007): suite API-PREF, and UI-56 and UI-57. Time zone and course languages; the notification
 * choices are FR-NOT-007's (25-notification-prefs).
 *
 * One imported course is marked Hindi while the cases run and put back afterwards. Every account is a throwaway (tb-…).
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { formatInZone } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, saveEvidence } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, prisma, waitForMail, WEB } from './helpers.mjs';

/** The course cards in the results. */
const CARDS = 'section[aria-labelledby="results"] > ul > li';

const HINDI = 'cpp-essentials-1';
const PAID = 'python-essentials-2';
let savedLanguage = 'en';
let published = 0;

const list = async (qs) => {
  const res = await api('GET', `/catalog/courses?${qs}`);
  assert.equal(res.status, 200, `${qs}: ${JSON.stringify(res.body).slice(0, 200)}`);
  return res.body;
};
const setPrefs = (session, body) => api('PUT', '/account/preferences', { session, body });
/**
 * Console errors, leaving out React's development warning about the dark-mode script in the root layout, which it
 * gives whenever a page refreshes itself (also seen in UI-03, UI-14 and E2E-03).
 */
const realErrors = (j) => j.evidence.consoleErrors.filter((m) => !m.startsWith('Encountered a script tag while rendering React component'));
/**
 * Uncaught errors in the page, such as React finding that the browser's render doesn't match the server's (language
 * names differ between Node and Chrome), which the console alone doesn't show.
 */
function pageErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  return errors;
}

/**
 * A time zone whose date differs from India's at this moment, so a date shows which zone it was written in: one of
 * Kiritimati (14 hours ahead of UTC) and Pago Pago (11 behind) always differs from India (5½ ahead).
 */
function zoneOnAnotherDay(at = new Date()) {
  const india = formatInZone(at, 'date', 'Asia/Kolkata');
  return ['Pacific/Kiritimati', 'Pacific/Pago_Pago'].find((z) => formatInZone(at, 'date', z) !== india);
}

before(async () => {
  await assertStackUp();
  const course = await prisma.course.findUniqueOrThrow({ where: { slug: HINDI }, select: { language: true } });
  savedLanguage = course.language;
  await prisma.course.update({ where: { slug: HINDI }, data: { language: 'hi' } });
  published = await prisma.course.count({ where: { status: 'PUBLISHED' } });
});

after(async () => {
  saveEvidence();
  await closeBrowser();
  await prisma.course.update({ where: { slug: HINDI }, data: { language: savedLanguage } });
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-PREF-01', async () => {
  const a = await createAccount('pref');
  // New accounts: India time, every language.
  assert.deepEqual((await api('GET', '/account/preferences', { session: a.session })).body, { timeZone: 'Asia/Kolkata', courseLanguages: [], currency: null });
  assert.equal(a.user.timeZone, 'Asia/Kolkata');
  assert.deepEqual(a.user.courseLanguages, []);

  // Both at once: repeats dropped, the order kept.
  let res = await setPrefs(a.session, { timeZone: 'Europe/London', courseLanguages: ['hi', 'en', 'hi'] });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.deepEqual(res.body, { timeZone: 'Europe/London', courseLanguages: ['hi', 'en'], currency: null });
  const row = await prisma.user.findUniqueOrThrow({ where: { id: a.user.id }, select: { timeZone: true, courseLanguages: true } });
  assert.deepEqual(row, { timeZone: 'Europe/London', courseLanguages: ['hi', 'en'] });

  // The session carries them, so every page can use them.
  const me = await api('GET', '/auth/me', { session: a.session });
  assert.equal(me.body.user.timeZone, 'Europe/London');
  assert.deepEqual(me.body.user.courseLanguages, ['hi', 'en']);

  // One at a time leaves the other; an old zone name is saved under its current name.
  res = await setPrefs(a.session, { timeZone: 'Asia/Calcutta' });
  assert.deepEqual(res.body, { timeZone: 'Asia/Kolkata', courseLanguages: ['hi', 'en'], currency: null });
  res = await setPrefs(a.session, { courseLanguages: [] });
  assert.deepEqual(res.body, { timeZone: 'Asia/Kolkata', courseLanguages: [], currency: null }, 'an empty list means every language');
  await setPrefs(a.session, { timeZone: 'America/New_York', courseLanguages: ['ta'] });

  // The data download has them.
  const exported = await api('GET', '/account/export', { session: a.session });
  assert.equal(exported.status, 200);
  const data = exported.body;
  assert.equal(data.account.timeZone, 'America/New_York');
  assert.deepEqual(data.account.courseLanguages, ['ta']);
});

tc('API-PREF-02', async () => {
  // Signed out.
  assert.equal((await api('GET', '/account/preferences')).status, 401);
  assert.equal((await setPrefs(undefined, { timeZone: 'Europe/London' })).status, 401);

  const a = await createAccount('pref-bad');
  await setPrefs(a.session, { timeZone: 'Europe/Paris', courseLanguages: ['fr'] });
  const refused = async (body, pattern) => {
    const res = await setPrefs(a.session, body);
    assert.equal(res.status, 400, `${JSON.stringify(body)}: ${res.status}`);
    if (pattern) assert.match(res.body.message, pattern, JSON.stringify(body));
    return res;
  };
  for (const timeZone of ['IST', 'GMT', '+05:30', 'Mars/Base', '', 'Asia/Kolkata; DROP TABLE'])
    await refused({ timeZone }, /Choose a time zone from the list/);
  for (const courseLanguages of [['English'], ['en_US'], ['EN'], ['en', 'hi', 'bn', 'te', 'mr', 'ta', 'ur', 'gu', 'kn', 'ml', 'pa']])
    await refused({ courseLanguages }, /Choose up to 10 course languages/);
  await refused({ courseLanguages: 'en' });
  await refused({ timeZone: 5 });
  const both = await refused({ timeZone: 'IST', courseLanguages: ['English'] });
  assert.equal(both.body.problems.length, 2, 'every problem is listed');

  // Nothing changed.
  assert.deepEqual((await api('GET', '/account/preferences', { session: a.session })).body, { timeZone: 'Europe/Paris', courseLanguages: ['fr'], currency: null });
});

tc('API-PREF-03', async () => {
  // The person's course languages: courses in any of them.
  const hi = await list('languages=hi');
  assert.deepEqual(hi.courses.map((c) => c.slug), [HINDI]);
  assert.equal((await list('languages=en')).total, published - 1);
  assert.equal((await list('languages=hi,en')).total, published);
  assert.equal((await list('languages=ta')).total, 0);
  // The language counts ignore them, so the filter can show every language.
  assert.deepEqual(Object.fromEntries(hi.facets.language.map((l) => [l.value, l.count])), { en: published - 1, hi: 1 });
  // A language chosen in the filter wins over them.
  assert.equal((await list('languages=hi&language=en')).total, published - 1);
  // With the other filters and a search.
  assert.deepEqual((await list('languages=hi&q=c%2B%2B')).courses.map((c) => c.slug), [HINDI]);
  assert.equal((await list('languages=hi&q=python')).total, 0);
  // Badly formed lists are refused.
  for (const bad of ['English', 'en;hi', 'en,,hi', 'en,hi,bn,te,mr,ta,ur,gu,kn,ml,pa', 'EN'])
    assert.equal((await api('GET', `/catalog/courses?languages=${encodeURIComponent(bad)}`)).status, 400, bad);
});

tc('API-PREF-04', async (t) => {
  if ((await api('GET', '/payments/config')).body.gateway !== 'SANDBOX') return t.skip('Razorpay keys are set, so the test checkout is off');
  const a = await createAccount('pref-buy');
  const zone = zoneOnAnotherDay();
  await setPrefs(a.session, { timeZone: zone });
  const order = await api('POST', '/payments/checkout', { session: a.session, body: { slug: PAID } });
  assert.equal(order.status, 200, JSON.stringify(order.body));
  const paid = await api('POST', '/payments/sandbox/complete', { session: a.session, body: { orderId: order.body.orderId, outcome: 'paid', method: 'upi', upiApp: 'phonepe' } });
  assert.equal(paid.status, 200, JSON.stringify(paid.body));
  const { paidAt } = await prisma.order.findUniqueOrThrow({ where: { id: order.body.orderId }, select: { paidAt: true } });

  // The email gives the date in the buyer's time zone, which is another day than India's.
  const [mail] = await waitForMail(a.email, { subject: 'receipt' });
  const theirs = formatInZone(paidAt, 'longDate', zone);
  const india = formatInZone(paidAt, 'longDate', 'Asia/Kolkata');
  assert.notEqual(theirs, india);
  assert.ok(mail.text.includes(theirs), `the email says ${theirs}`);
  assert.ok(!mail.text.includes(india), `not India's ${india}`);
  // Purchases shows the same day; the invoice stays in India time.
  const purchases = await fetch(`${WEB}/purchases`, { headers: { cookie: `qademy_session=${encodeURIComponent(a.session)}` } });
  const html = await purchases.text();
  assert.ok(html.includes(formatInZone(paidAt, 'date', zone)), 'Purchases uses their time zone');
  const order2 = await prisma.order.findUniqueOrThrow({ where: { id: order.body.orderId }, select: { invoice: true } });
  assert.ok(order2.invoice, 'the invoice is issued as before');
});

tc('UI-56', async () => {
  const a = await createAccount('pref-ui');
  const zone = zoneOnAnotherDay();
  const created = await prisma.user.findUniqueOrThrow({ where: { id: a.user.id }, select: { createdAt: true } });
  const j = await journey('UI-56', { session: a.session, timezoneId: 'Europe/London' });
  try {
    const { page } = j;
    const uncaught = pageErrors(page);
    await j.go('/account');
    const prefs = page.locator('#preferences');
    await prefs.getByRole('heading', { name: 'Preferences' }).waitFor();
    assert.equal(await prefs.getByLabel('Time zone').inputValue(), 'Asia/Kolkata');
    await prefs.getByText('This device is set to Europe/London (GMT+0).').waitFor();
    await prefs.getByRole('heading', { name: 'Preferences' }).scrollIntoViewIfNeeded();
    await j.step('Preferences shows India time and offers the device’s time zone');

    await prefs.getByRole('button', { name: 'Use Europe/London' }).click();
    await prefs.getByText('Saved. Dates and times now show in Europe/London (GMT+0).').waitFor();
    assert.equal(await prefs.getByLabel('Time zone').inputValue(), 'Europe/London');
    assert.equal(await prefs.getByRole('button', { name: 'Use Europe/London' }).count(), 0, 'no longer offered');
    await j.step('Using the device’s time zone saves it');

    // A zone where today is another day than India's: Member since follows it.
    await prefs.getByLabel('Time zone').selectOption(zone);
    await prefs.getByRole('button', { name: 'Save time zone' }).click();
    await prefs.getByText(`Dates and times now show in ${zone.replaceAll('_', ' ')}`, { exact: false }).waitFor();
    await page.getByText(formatInZone(created.createdAt, 'longDate', zone), { exact: true }).waitFor();
    assert.notEqual(formatInZone(created.createdAt, 'longDate', zone), formatInZone(created.createdAt, 'longDate', 'Asia/Kolkata'));
    await j.step('Member since now shows the day in the chosen time zone');

    // Course languages.
    const languages = prefs.getByRole('group', { name: 'Course languages' });
    await languages.getByRole('checkbox', { name: /^Hindi \(हिन्दी\)/ }).check();
    await languages.getByRole('checkbox', { name: /^English/ }).check();
    await prefs.getByRole('button', { name: 'Save course languages' }).click();
    await prefs.getByText('Saved. Courses and search start with courses in English and Hindi.').waitFor();
    await j.step('Choosing English and Hindi as course languages');
    const row = await prisma.user.findUniqueOrThrow({ where: { id: a.user.id }, select: { timeZone: true, courseLanguages: true } });
    assert.deepEqual(row, { timeZone: zone, courseLanguages: ['en', 'hi'] }, 'kept in the order listed');

    await j.go('/courses');
    await page.getByText('Showing courses in English and Hindi, your course languages.').waitFor();
    assert.match(await page.locator('#results').textContent(), new RegExp(`^${published} courses`));
    await j.step('Courses starts with English and Hindi courses');
    assert.deepEqual(realErrors(j), []);
    assert.deepEqual(uncaught, [], 'no uncaught errors, hydration included');
  } finally {
    await j.close();
  }
});

tc('UI-57', async () => {
  const j = await journey('UI-57');
  try {
    const { page } = j;
    const uncaught = pageErrors(page);
    // Only English and Hindi for the pages, in the footer; no page of languages (27 December 2026).
    await j.go('/');
    const footer = page.getByRole('contentinfo');
    assert.deepEqual(await footer.getByRole('group', { name: 'Site language' }).getByRole('button').allTextContents(), ['English', 'हिन्दी']);
    assert.equal(await page.locator('a[href*="course-languages"]').count(), 0, 'nothing links to a Languages page');
    assert.equal((await fetch(`${WEB}/course-languages`)).status, 404);
    await footer.scrollIntoViewIfNeeded();
    await j.step('The footer offers English and Hindi, and the header has no globe');

    // A guest sees every course; a cookie from the earlier page changes nothing.
    await page.context().addCookies([{ name: 'qademy_course_languages', value: 'hi', url: WEB }]);
    await j.go('/courses');
    assert.equal(await page.locator(CARDS).count(), published);
    assert.equal(await page.getByText('your course languages').count(), 0);
    await j.step('A guest sees the courses in every language');

    // Signed in, with Hindi chosen in Account › Preferences.
    const a = await createAccount('pref-hindi');
    assert.equal((await setPrefs(a.session, { courseLanguages: ['hi'] })).status, 200);
    await page.context().addCookies([{ name: 'qademy_session', value: encodeURIComponent(a.session), url: WEB }]);
    await j.go('/courses');
    await page.getByText('Showing courses in Hindi, your course languages.').waitFor();
    assert.equal(await page.locator(CARDS).count(), 1, 'only the Hindi course');
    await j.step('With Hindi chosen in the account, Courses shows only Hindi courses');
    await page.getByRole('link', { name: 'Change', exact: true }).click();
    await page.waitForURL('**/account#preferences');
    assert.ok(await page.getByRole('checkbox', { name: /^Hindi/ }).isChecked());
    await j.step('Change opens the preferences in Account');

    // A search with nothing in Hindi offers every language.
    await j.go('/courses?q=python');
    await page.getByText('No courses in Hindi match “python”').waitFor();
    await j.step('A search with nothing in Hindi offers every language');
    await page.getByRole('link', { name: 'Show all languages' }).first().click();
    await page.waitForURL(/languages=all/);
    assert.equal(await page.getByText('your course languages').count(), 0);
    assert.ok((await page.locator(CARDS).count()) > 1, 'Python courses in English');
    await j.step('Show all languages finds the English Python courses');

    // Any language in the filter panel stays chosen while other filters change.
    await j.go('/courses');
    await page.getByRole('link', { name: /Any language/ }).click();
    await page.waitForURL(/languages=all/);
    assert.equal(await page.locator(CARDS).count(), published);
    await j.step('Any language shows every course');
    assert.deepEqual(realErrors(j), []);
    assert.deepEqual(uncaught, [], 'no uncaught errors, hydration included');
  } finally {
    await j.close();
  }
});
