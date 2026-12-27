/**
 * End-to-end journeys in a real browser (Chrome), the way a learner uses the site: every step is checked and kept as
 * evidence (address and screenshot), see browser.mjs. Runs last, after the API and page tests.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { formatDuration } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, MOBILE, playerFrame, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, codeFrom, createAccount, makeFree, newPassword, prisma, resetTokenFrom, uniqueEmail, waitForMail } from './helpers.mjs';

const FREE = 'c-essentials-1'; // made free while this file runs
const PAID = 'python-essentials-1'; // ₹750
const PAID_2 = 'cpp-essentials-1'; // ₹500
let restorePrices;
let sandbox = false;
let learner; // enrolled in FREE by UI-10, then takes its quiz in UI-11

before(async () => {
  await assertStackUp();
  sandbox = (await api('GET', '/payments/config')).body.gateway === 'SANDBOX';
  restorePrices = await makeFree([FREE]);
  learner = await createAccount('ui-lrn');
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await restorePrices?.();
  await cleanUp();
  await prisma.$disconnect();
});

/** Run a journey and always close its browser context, also when a check fails. */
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

const text = (locator) => locator.innerText();

// ------------------------------------------------------------------------------------------------ discovery

tc('UI-01', () =>
  run('UI-01', {}, async (j) => {
    const { page } = j;
    await j.go('/');
    assert.match(await page.title(), /Qademy/);
    await assert.doesNotReject(page.getByRole('link', { name: 'Log in' }).first().waitFor());
    await assert.doesNotReject(page.getByRole('link', { name: 'Sign up' }).first().waitFor());
    await j.step('Open the home page as a visitor: header with search, Log in and Sign up, and the hero');

    await page.getByRole('link', { name: 'Explore', exact: true }).hover();
    await assert.doesNotReject(page.getByRole('navigation', { name: 'Explore courses' }).waitFor());
    await j.step('Hover Explore: the category menu opens');

    await page.mouse.move(10, 600);
    await j.step('The whole home page: course sections, skills and footer', { fullPage: true });
    const body = await text(page.locator('main'));
    for (const s of ['Learn essential career and life skills']) assert.ok(body.includes(s), s);

    await page.getByRole('link', { name: 'Explore', exact: true }).click();
    await page.waitForURL('**/courses');
    await page.mouse.move(700, 700); // close the hover menu so the catalog shows
    await page.waitForTimeout(400);
    await j.step('Click Explore: the course catalog opens');
    await page.getByRole('link', { name: 'Qademy home' }).first().click();
    await page.waitForURL(/\/$/);
    await j.step('Click the Qademy logo: back on the home page');
  }),
);

tc('UI-02', () =>
  run('UI-02', {}, async (j) => {
    const { page } = j;
    await j.go('/courses');
    const count = async () => Number(/(\d+)/.exec(await text(page.locator('#results')))?.[1]);
    const all = await count();
    assert.ok(all >= 10, `catalog lists the imported courses (${all})`);
    await j.step(`Open the catalog: ${all} courses, with Topic and Level filters`);

    await page.getByRole('complementary', { name: 'Filters' }).getByRole('link', { name: /^Python/ }).first().click();
    await page.waitForURL(/sub=python/);
    await settle(page);
    const python = await count();
    assert.ok(python > 0 && python < all, `Python narrows the list (${python} of ${all})`);
    assert.match(await text(page.locator('h1')), /Python courses/);
    await j.step(`Filter by the Python subcategory: ${python} courses`);

    await page.getByRole('complementary', { name: 'Filters' }).getByRole('link', { name: /^Beginner/ }).click();
    await page.waitForURL(/level=/);
    await settle(page);
    const beginner = await count();
    assert.ok(beginner > 0 && beginner <= python, `Beginner narrows it again (${beginner})`);
    await j.step(`Add the Beginner level: ${beginner} course(s)`);

    const sort = page.getByRole('navigation', { name: 'Sort by' }).getByRole('link');
    if ((await sort.count()) > 1) {
      await sort.nth(1).click();
      await page.waitForURL(/sort=/);
      await j.step('Change the sort order');
    }
  }),
);

tc('UI-03', () =>
  run('UI-03', {}, async (j) => {
    const { page } = j;
    await j.go('/courses?sub=python');
    await page.getByRole('link', { name: /Python Essentials 1/ }).first().click();
    await page.waitForURL(`**/courses/${PAID}`);
    await settle(page);
    const body = await text(page.locator('main'));
    for (const s of ['Python Essentials 1', '₹750', 'Log in to buy for ₹750', 'This course includes']) assert.ok(body.includes(s), s);
    assert.ok(!/★|\d\.\d \(\d+ ratings?\)/.test(body) || body.includes('New'), 'no made-up ratings');
    await j.step('Open Python Essentials 1 from the catalog: title, subtitle, price and what the course includes');
    await j.step('The whole course page: outcomes, syllabus and requirements', { fullPage: true });

    await j.go('/courses/no-such-course');
    assert.match(await text(page.locator('body')), /could not be found|not found/i);
    await j.step('Open an address with no course: the not-found page');
  }),
);

tc('UI-04', () =>
  run('UI-04', {}, async (j) => {
    const { page } = j;
    await j.go('/');
    const box = page.getByRole('search').getByRole('searchbox');
    await box.fill('python');
    await j.step('Type "python" in the header search');
    await box.press('Enter');
    await page.waitForURL(/\/courses\?q=python/);
    await settle(page);
    const results = await text(page.locator('main'));
    assert.match(results, /Python Essentials 1/);
    await j.step('Press Enter: the matching courses are listed');

    await page.getByRole('search').getByRole('searchbox').fill('zzqxv');
    await page.getByRole('search').getByRole('searchbox').press('Enter');
    await page.waitForURL(/q=zzqxv/);
    await settle(page);
    assert.match(await text(page.locator('main')), /No courses match/);
    await j.step('Search for a word no course has: a clear "No courses match" message');
  }),
);

tc('UI-05', () =>
  run('UI-05', {}, async (j) => {
    const { page } = j;
    await j.go(`/courses/${PAID}`);
    await page.getByRole('link', { name: 'Preview the course' }).click();
    await page.waitForURL(`**/learn/${PAID}**`);
    let frame = await playerFrame(page);
    assert.match(await text(page.locator('header').first()), /Preview/);
    assert.match(await text(frame.locator('body')), /Welcome to Python Essentials 1/);
    await j.step('Click Preview the course: the player opens on the first free page, marked Preview');

    await frame.getByRole('link', { name: 'Next page' }).first().click();
    await page.waitForTimeout(1200);
    await j.step('Go to the next page: free preview pages open in full');

    const { body: state } = await api('GET', `/learning/courses/${PAID}/state`);
    const { body: course } = await api('GET', `/catalog/courses/${PAID}`);
    const locked = course.sections.flatMap((s) => s.lectures).find((l) => !l.isFreePreview && !state.previewPageIds.includes(l.pageId)).pageId;
    await j.go(`/learn/${PAID}?page=${encodeURIComponent(locked)}`);
    frame = await playerFrame(page);
    assert.match(await text(frame.locator('body')), /Buy the course \(₹750\) to open all \d+ pages/);
    await j.step('Open a page that is not a preview: it is locked, with the price to unlock the course');
  }),
);

// ------------------------------------------------------------------------------------------------ accounts

tc('UI-06', () =>
  run('UI-06', {}, async (j) => {
    const { page } = j;
    const email = uniqueEmail('ui-signup');
    const password = newPassword();
    await j.go('/signup');
    await j.step('Open Sign up: step 1 of 4, Account');

    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    const pw = page.getByLabel('Password', { exact: true });
    await assert.doesNotReject(pw.waitFor({ state: 'visible' }));
    await pw.fill('abc');
    await j.step('Enter an email, then a weak password: the rules it breaks are shown');
    await page.getByRole('button', { name: /^Next/ }).click();
    assert.match(await text(page.locator('form').first()), /8|characters|uppercase|special/i);
    await j.step('Try to continue with the weak password: it is refused');

    await pw.fill(password);
    await page.getByRole('button', { name: /^Next/ }).click();
    const code = page.getByLabel('Verification code');
    await code.waitFor();
    await j.step('Enter a valid password and continue: a 6-digit code is emailed (step 2, Verify email)');

    await code.fill('000000');
    await page.getByRole('button', { name: /^Next/ }).click();
    await page.getByText(/code|incorrect|wrong|match/i).last().waitFor();
    await j.step('Enter a wrong code: it is refused');
    const [mail] = await waitForMail(email, { subject: 'verification code' });
    await code.fill(codeFrom(mail));
    await page.getByRole('button', { name: /^Next/ }).click();
    await page.getByLabel('First name').waitFor();
    await j.step('Enter the code from the email (Mailpit): email verified, step 3, Personal details');

    await page.getByLabel('First name').fill('Browser');
    await page.getByLabel('Last name').fill('Journey');
    await page.getByLabel('Country or region').selectOption('IN');
    await page.getByRole('button', { name: /^Next/ }).click();
    await page.getByRole('button', { name: 'Create account' }).waitFor();
    assert.deepEqual(await page.getByRole('link', { name: 'Privacy Policy', exact: true }).evaluate((a) => [a.getAttribute('href'), a.target]), ['/privacy', '_blank'], 'read without losing the form');
    assert.deepEqual(await page.getByRole('link', { name: 'Terms of Use', exact: true }).evaluate((a) => [a.getAttribute('href'), a.target]), ['/terms', '_blank'], 'read without losing the form');
    await j.step('Fill in name and country: step 4, Account notice');

    await page.getByRole('button', { name: 'Create account' }).click();
    await page.getByText(/agree|Terms/i).last().waitFor();
    assert.ok(!(await prisma.user.findUnique({ where: { email } })), 'no account without accepting the terms');
    await j.step('Create the account without accepting the Terms of Use: refused');

    await page.getByRole('checkbox', { name: /I agree to the Qademy/ }).check();
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.waitForURL('**/my-learning', { timeout: 20_000 });
    await settle(page);
    assert.match(await text(page.locator('main')), /Welcome, Browser\./);
    assert.ok(await prisma.user.findUnique({ where: { email } }), 'the account exists');
    await j.step('Accept the terms and create the account: signed in and taken to My learning');
  }),
);

tc('UI-07', () =>
  run('UI-07', {}, async (j) => {
    const { page } = j;
    const acct = await createAccount('ui-login');
    await j.go('/login');
    await j.step('Open Log in');
    await page.getByLabel('Email', { exact: true }).fill(acct.email);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    const pw = page.getByLabel('Password', { exact: true });
    await pw.waitFor();
    await j.step('Enter the email and continue: asked for the password');

    await pw.fill('Wrong#Pass1');
    await page.getByRole('button', { name: /^Log in/ }).click();
    await page.getByText(/incorrect|wrong|doesn.t match|invalid/i).first().waitFor();
    await j.step('Enter a wrong password: refused, still on Log in');

    await pw.fill(acct.password);
    await page.getByRole('button', { name: /^Log in/ }).click();
    await page.waitForURL('**/my-learning');
    await settle(page);
    await j.step('Enter the right password: signed in and taken to My learning');

    await page.getByRole('link', { name: /^Account:|^[A-Z]{1,2}: account, / }).hover();
    await page.getByRole('button', { name: 'Log out' }).waitFor({ state: 'visible' });
    await j.step('Open the account menu: name, email, My learning, Purchases and Log out');
    await page.getByRole('button', { name: 'Log out' }).click();
    await page.getByRole('link', { name: 'Log in' }).first().waitFor();
    await settle(page);
    await j.step('Log out: the header offers Log in and Sign up again');

    await j.go('/my-learning');
    assert.match(page.url(), /\/login\?next=%2Fmy-learning|\/login\?next=\/my-learning/);
    await j.step('Open My learning after logging out: sent to Log in');
  }),
);

tc('UI-08', () =>
  run('UI-08', {}, async (j) => {
    const { page } = j;
    const acct = await createAccount('ui-reset');
    const fresh = newPassword();
    await j.go('/login');
    await page.getByLabel('Email', { exact: true }).fill(acct.email);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByRole('link', { name: /Forgot/ }).click();
    await page.waitForURL('**/forgot-password**');
    await settle(page);
    await j.step('From Log in, follow "Forgot password?"');
    const email = page.getByLabel('Email', { exact: true });
    if (!(await email.inputValue())) await email.fill(acct.email);
    await page.getByRole('button', { name: /Send reset link/ }).click();
    await page.getByText('Check your email').waitFor();
    await j.step('Send the reset link: "Check your email"');

    const [mail] = await waitForMail(acct.email, { subject: 'eset' });
    const token = resetTokenFrom(mail);
    assert.ok(token, 'the email has a reset link');
    await j.go(`/reset-password?token=${token}`);
    await j.step('Open the link from the email: choose a new password');

    await page.getByLabel('New password', { exact: true }).fill(acct.password);
    await page.getByLabel('Confirm new password').fill(acct.password);
    await page.getByRole('button', { name: /Save new password/ }).click();
    await page.getByText(/recent|used|last|previous/i).first().waitFor();
    await j.step('Try the current password again: refused, it was used recently');

    await page.getByLabel('New password', { exact: true }).fill(fresh);
    await page.getByLabel('Confirm new password').fill(fresh);
    await page.getByRole('button', { name: /Save new password/ }).click();
    await page.getByText('Your password has been changed').waitFor();
    await j.step('Save a new password: changed, and signed out everywhere');

    await page.getByRole('link', { name: 'Log in', exact: true }).last().click();
    await page.waitForURL('**/login**');
    await page.getByLabel('Email', { exact: true }).fill(acct.email);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByLabel('Password', { exact: true }).fill(fresh);
    await page.getByRole('button', { name: /^Log in/ }).click();
    await page.waitForURL('**/my-learning');
    await j.step('Log in with the new password: it works');
  }),
);

tc('UI-09', () =>
  run('UI-09', {}, async (j) => {
    const { page } = j;
    const acct = await createAccount('ui-next');
    await j.go('/purchases');
    assert.match(page.url(), /\/login\?next=(%2F|\/)purchases/);
    await j.step('Open Purchases as a visitor: sent to Log in, which will bring them back');
    await page.getByLabel('Email', { exact: true }).fill(acct.email);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByLabel('Password', { exact: true }).fill(acct.password);
    await page.getByRole('button', { name: /^Log in/ }).click();
    // Not a '**/purchases' pattern: the log-in page's own address, /login?next=/purchases, matches that already.
    await page.waitForURL((url) => url.pathname === '/purchases');
    await settle(page);
    assert.match(await text(page.locator('main')), /Courses you buy will show up here/);
    await j.step('Log in: back on Purchases, which is empty for a new account');

    await j.go('/my-learning');
    assert.match(await text(page.locator('main')), /Welcome, Testbed\./);
    await j.step('My learning for a new account: "Welcome" and no courses yet');

    await j.go('/login');
    assert.ok(!page.url().includes('/login'), 'signed-in people skip the log-in page');
    await j.step('Open Log in while signed in: skipped, taken to My learning');
  }),
);

// ------------------------------------------------------------------------------------------------ learning

tc('UI-10', () =>
  run('UI-10', { session: learner.session }, async (j) => {
    const { page } = j;
    await j.go(`/courses/${FREE}`);
    await page.getByRole('button', { name: 'Enrol for free' }).waitFor();
    await j.step('Open C Essentials 1 (free while the tests run), signed in: Enrol for free');
    await page.getByRole('button', { name: 'Enrol for free' }).click();
    await page.waitForURL(`**/learn/${FREE}**`);
    let frame = await playerFrame(page);
    await j.step('Enrol: the player opens on the first page, with a progress bar');

    for (let i = 0; i < 4; i++) {
      await frame.getByRole('link', { name: 'Next page' }).first().click();
      await page.waitForTimeout(900);
    }
    await page.waitForURL(/[?&]page=/);
    const at = new URL(page.url()).searchParams.get('page');
    const pct = Number(/(\d+)% complete/.exec(await text(page.locator('header').first()))?.[1] ?? 0);
    assert.ok(pct > 0, `progress went up (${pct}%)`);
    await j.step(`Read four more pages: progress ${pct}%, and the address keeps the page (${at})`);

    await page.reload();
    frame = await playerFrame(page);
    assert.equal(new URL(page.url()).searchParams.get('page'), at);
    await j.step('Reload: the same page opens again');

    await j.go('/my-learning');
    const main = await text(page.locator('main'));
    assert.match(main, /Welcome back, Testbed\./);
    assert.match(main, /C Essentials 1/);
    assert.match(main, /\d+% complete/);
    await j.step('My learning: "Welcome back", the course with its progress and Continue');
    await page.getByRole('link', { name: 'Continue', exact: true }).click();
    await page.waitForURL(`**/learn/${FREE}**`);
    frame = await playerFrame(page);
    await page.waitForTimeout(800);
    assert.equal(new URL(page.url()).searchParams.get('page'), at, 'Continue opens the last page read');
    await j.step('Click Continue: the player opens on the last page read');

    await j.go(`/courses/${FREE}`);
    assert.match(await text(page.locator('main')), /Continue learning/);
    await j.step('The course page now shows progress and Continue learning');
  }),
);

tc('UI-65', () =>
  run('UI-65', { session: learner.session }, async (j) => {
    const { page } = j;
    const { sections } = (await api('GET', `/catalog/courses/${FREE}`)).body;
    await j.go(`/learn/${FREE}?page=${sections[0].lectures[0].pageId}`);
    let frame = await playerFrame(page);
    const current = frame.locator('.toc-page.current');
    await current.locator('.toc-time').waitFor();
    assert.equal(await current.locator('.tick').textContent(), '✓', 'the tick is there too');
    const shown = await frame.locator('.toc-page').evaluateAll((els) => els.map((a) => [a.dataset.id, a.querySelector('.toc-time')?.textContent]));
    assert.deepEqual(shown, sections.flatMap((s) => s.lectures.map((l) => [l.pageId, formatDuration(l.durationSeconds)])), 'every page has the time of the course page');
    assert.deepEqual(await frame.locator('.toc-module > button .toc-time').allTextContents(), sections.map((s) => formatDuration(s.durationSeconds)));
    assert.equal(await frame.locator('.toc-section > button .toc-time').count(), await frame.locator('.toc-section').count(), 'a total for every lesson');
    const fits = () => frame.locator('.toc-time').evaluateAll((els) => els.filter((e) => e.offsetParent).every((e) => { const r = e.getBoundingClientRect(), side = document.getElementById('sidebar').getBoundingClientRect(); return r.width > 0 && r.right <= side.right && r.height < 24; }));
    assert.equal(await fits(), true, 'times stay on one line inside the list');
    await j.step('The contents list shows how long each page takes, with totals for the lesson and module, next to the ticks');

    // A quiz page has its kind and its time side by side.
    const quiz = sections.flatMap((s) => s.lectures).find((l) => l.type === 'QUIZ');
    await j.go(`/learn/${FREE}?page=${quiz.pageId}`);
    frame = await playerFrame(page);
    const row = frame.locator('.toc-page.current');
    await row.locator('.toc-time').waitFor();
    assert.equal(await row.locator('.tag').count(), 1);
    assert.equal(await fits(), true);
    await row.scrollIntoViewIfNeeded();
    await j.step('A quiz in the list: its kind and its time');
  }));

tc('UI-11', () =>
  run('UI-11', { session: learner.session }, async (j) => {
    const { page } = j;
    await j.go(`/learn/${FREE}?page=c1-m1-quiz`);
    let frame = await playerFrame(page);
    await frame.locator('#q-start').waitFor();
    await j.step('Open the Module 1 Quiz: 10 questions, 15 minutes, pass mark 70%');
    await frame.locator('#q-start').click();
    await frame.locator('.quiz-card').waitFor();
    await j.step('Start the quiz: question 1 of 10');

    for (let i = 0; i < 30; i++) {
      const opts = frame.locator('.quiz-opts input');
      if (await opts.count()) await opts.first().check({ force: true });
      const blank = frame.locator('.quiz-body input[type="text"], .quiz-body textarea');
      if (await blank.count()) await blank.first().fill('answer');
      if (i === 0) await j.step('Choose an answer');
      const next = frame.locator('#q-next');
      if (!(await next.isVisible().catch(() => false))) break;
      const label = (await next.innerText()).trim();
      await next.click();
      await page.waitForTimeout(400);
      if (!/Next/.test(label)) break; // the last question's button submits
    }
    const submit = frame.getByRole('button', { name: /Submit|Finish/ });
    if (await submit.isVisible().catch(() => false)) await submit.click();
    await page.waitForTimeout(1500);
    const result = await text(frame.locator('#quiz-view'));
    assert.match(result, /\d+\s*%|\d+\s*(\/|of)\s*10/, 'a score is shown');
    const verdict = /(Not passed yet|Passed)[^\n]*/.exec(result)?.[0] ?? 'score shown';
    await j.step(`Submit: "${verdict}", with Review answers and Try again`);

    const quiz = await prisma.quizAttempt.findFirst({ where: { user: { email: learner.email } }, orderBy: { createdAt: 'desc' } });
    assert.ok(quiz, 'the attempt is saved');
    await j.go(`/learn/${FREE}?page=c1-m1-quiz`);
    frame = await playerFrame(page);
    assert.doesNotMatch(await text(frame.locator('body')), /Your best score\s*–/);
    await j.step(`Open the quiz again: the best score is kept (${quiz.scorePct}%)`);
  }),
);

// ------------------------------------------------------------------------------------------------ payments

tc('UI-12', async (t) => {
  if (!sandbox) return t.skip('Razorpay keys are set, so the local test checkout is off');
  await run('UI-12', {}, async (j) => {
    const { page } = j;
    const buyer = await createAccount('ui-buy');
    await j.go('/login');
    await page.getByLabel('Email', { exact: true }).fill(buyer.email);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByLabel('Password', { exact: true }).fill(buyer.password);
    await page.getByRole('button', { name: /^Log in/ }).click();
    await page.waitForURL('**/my-learning');

    await j.go(`/courses/${PAID}`);
    const buy = page.getByRole('button', { name: 'Buy for ₹750' });
    await buy.waitFor();
    await j.step('Signed in, open Python Essentials 1: Buy for ₹750 (test mode, no real payment)');
    await buy.click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    await j.step('Click Buy: the test checkout opens with the course and ₹750');

    await dialog.getByRole('button', { name: 'Simulate a failed payment' }).click();
    const payError = page.locator('p[role="alert"]');
    await payError.waitFor();
    assert.match(await text(payError), /did not go through/);
    await j.step('Simulate a failed payment: "The payment did not go through, and you have not been charged"');

    await buy.click();
    await dialog.waitFor();
    await dialog.getByRole('radio', { name: /UPI/ }).check();
    await dialog.getByRole('combobox', { name: 'UPI app' }).selectOption({ label: 'PhonePe' });
    await j.step('Buy again and choose UPI with PhonePe');
    await dialog.getByRole('button', { name: /Pay ₹750 \(test\)/ }).click();
    await page.waitForURL(`**/learn/${PAID}**`);
    await playerFrame(page);
    assert.doesNotMatch(await text(page.locator('header').first()), /Preview/);
    await j.step('Pay: the course opens in the player, no longer a preview');

    await j.go(`/courses/${PAID}`);
    assert.match(await text(page.locator('main')), /You are enrolled in this course\./);
    await j.step('The course page now says "You are enrolled in this course"');

    await j.go('/purchases');
    const table = await text(page.locator('main'));
    for (const s of ['Python Essentials 1', '₹750', 'UPI (PhonePe)', 'Paid', 'Payment failed']) assert.ok(table.includes(s), s);
    await j.step('Purchases: the paid order with UPI (PhonePe) and its receipt number, and the failed attempt');

    await j.go('/my-learning');
    assert.match(await text(page.locator('main')), /Python Essentials 1/);
    await j.step('My learning lists the bought course');
  });
});

tc('UI-13', async (t) => {
  if (!sandbox) return t.skip('Razorpay keys are set, so the local test checkout is off');
  const buyer = await createAccount('ui-buy2');
  await run('UI-13', { session: buyer.session }, async (j) => {
    const { page } = j;
    await j.go(`/courses/${PAID_2}`);
    const buy = page.getByRole('button', { name: 'Buy for ₹500' });
    await buy.click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    await dialog.getByRole('radio', { name: /card/i }).check();
    await j.step('Open the checkout for C++ Essentials 1 (₹500) and choose a card: credit or debit');
    const cardTypes = await dialog.getByRole('combobox', { name: 'Card type' }).locator('option').allInnerTexts();
    assert.ok(cardTypes.length >= 2, `card types: ${cardTypes}`);

    await dialog.getByRole('radio', { name: /Net banking/ }).check();
    const banks = await dialog.getByRole('combobox', { name: 'Bank' }).locator('option').allInnerTexts();
    assert.ok(banks.length >= 3, `banks: ${banks}`);
    await j.step(`Choose net banking: ${banks.length} banks to pick from`);

    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await buy.waitFor();
    assert.equal(await buy.isEnabled(), true);
    await j.step('Cancel: the checkout closes and nothing is bought');

    await buy.click();
    await dialog.waitFor();
    await dialog.getByRole('radio', { name: /Net banking/ }).check();
    const hdfc = banks.find((b) => /HDFC/.test(b)) ?? banks[0];
    await dialog.getByRole('combobox', { name: 'Bank' }).selectOption({ label: hdfc });
    await dialog.getByRole('button', { name: /Pay ₹500 \(test\)/ }).click();
    await page.waitForURL(`**/learn/${PAID_2}**`);
    await playerFrame(page);
    await j.step(`Pay with net banking (${hdfc}): the course opens`);

    await j.go('/purchases');
    assert.match(await text(page.locator('main')), new RegExp(`Net banking \\(${hdfc.replace(/[()]/g, '\\$&')}\\)`));
    await j.step(`Purchases shows "Net banking (${hdfc})"`);
  });
});

tc('UI-14', () =>
  run('UI-14', {}, async (j) => {
    const { page } = j;
    await j.go('/');
    await page.getByRole('link', { name: 'Cart' }).first().click();
    await page.waitForURL('**/cart');
    await page.mouse.move(400, 700); // close the cart's hover card
    await settle(page);
    assert.match(await text(page.locator('main')), /Log in to use your cart/);
    assert.equal(await page.locator('main').getByRole('link', { name: 'Log in' }).getAttribute('href'), '/login?next=%2Fcart');
    await j.step('Open the cart as a guest: it asks to log in, and returns there afterwards');
    for (const path of ['/instructor', '/admin']) {
      await j.go(path);
      await page.waitForURL((url) => url.pathname === '/login' && url.searchParams.get('next') === path);
      await j.step(`Open ${path} as a guest: the log-in page, which returns there afterwards`);
    }
    await j.go('/certificates/ZZZZ-ZZZZ-ZZZZ');
    await page.getByText('This page could not be found').waitFor();
    await j.step('Open a certificate code that does not exist: the page is not found');
  }),
);

tc('UI-15', () =>
  run('UI-15', { viewport: MOBILE }, async (j) => {
    const { page } = j;
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    for (const [path, what] of [
      ['/', 'Home page'],
      ['/courses', 'Catalog'],
      [`/courses/${PAID}`, 'Course page'],
      ['/login', 'Log in'],
      ['/signup', 'Sign up'],
    ]) {
      await j.go(path);
      const extra = await overflow();
      await j.step(`${what} on a 360 px wide phone screen${extra > 0 ? ` (scrolls sideways by ${extra} px)` : ''}`);
      assert.ok(extra <= 0, `${path} fits 360 px without sideways scrolling (overflows by ${extra} px)`);
    }
  }),
);
