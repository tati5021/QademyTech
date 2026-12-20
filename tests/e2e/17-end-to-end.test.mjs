/**
 * End-to-end journeys across features and roles (suite E2E), in Chrome, through the site only: every step is done
 * the way a person does it, in the browser, with no API calls or database writes standing in for a step. The tests
 * read the database and the inbox only to check what happened, and to clean up afterwards.
 *
 * E2E-01: an instructor builds a paid course, submits it, a moderator approves it into a subcategory, a learner finds
 *         it with search, buys it, takes it to the end, gets the certificate (public page and email) and the receipt.
 * E2E-02: a visitor signs up, edits the profile, buys a course, downloads the receipt and their data, and deletes the
 *         account, which can no longer log in.
 * E2E-03: the moderator unpublishes the E2E-01 course: it leaves the catalog and search, the learner keeps it, and the
 *         instructor gets it back with the reason.
 *
 * Needs the test checkout (no Razorpay keys) and COURSES_DIR for the published course's folder. Everything made here
 * is named tb-e2e… and removed afterwards.
 */
import assert from 'node:assert/strict';
import { readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { pdfText } from '../scripts/pdf-text.mjs';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, playerFrame, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, codeFrom, createAccount, forgetSignInCodes, inbox, newPassword, prisma, removeLearning, uniqueEmail, waitForMail } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR = process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const PAID = 'python-essentials-1'; // ₹750, bought in E2E-02
const run = Math.random().toString(36).slice(2, 8);
const COURSE = { title: `TB E2E Testing Basics ${run}`, slug: `tb-e2e-testing-basics-${run}`, price: 500 };
const REASON = 'The course needs a second lesson on test plans before it goes back.';

let sandbox = false;
let learner; // buys the E2E-01 course, keeps it in E2E-03
let sub; // the subcategory the moderator files the course in
const deletedIds = new Set();

before(async () => {
  await assertStackUp();
  sandbox = (await api('GET', '/payments/config')).body.gateway === 'SANDBOX';
  await removeTestData();
  const top = await prisma.category.create({ data: { name: 'Tb E2E Topic', slug: 'tb-e2e-topic' } });
  sub = await prisma.category.create({ data: { name: 'Tb E2E Testing', slug: 'tb-e2e-testing', parentId: top.id } });
  learner = await createAccount('e2e-lrn');
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeTestData();
  await cleanUp();
  await prisma.$disconnect();
});

async function removeTestData() {
  const ids = [...deletedIds];
  if (ids.length) {
    await prisma.auditLog.deleteMany({ where: { actorId: { in: ids } } });
    await removeLearning({ id: { in: ids } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
  await removeLearning({ email: { startsWith: 'tb-e2e', endsWith: '@qademy.test' } });
  const drafts = await prisma.courseDraft.findMany({ where: { slug: { startsWith: 'tb-e2e' } }, select: { id: true } });
  const courses = await prisma.course.findMany({ where: { slug: { startsWith: 'tb-e2e' } }, select: { id: true } });
  const courseIds = courses.map((c) => c.id);
  // Orders of people still around (for example the learner of an earlier, interrupted run) go with the course.
  await prisma.order.deleteMany({ where: { items: { some: { courseId: { in: courseIds } } } } });
  await prisma.enrollment.deleteMany({ where: { courseId: { in: courseIds } } });
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...courseIds, ...drafts.map((d) => d.id)] } } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: drafts.map((d) => d.id) } } });
  await prisma.course.deleteMany({ where: { id: { in: courseIds } } });
  await prisma.notification.deleteMany({ where: { type: { startsWith: 'course.' }, user: { email: { in: [TEST_INSTRUCTOR.email, TEST_MODERATOR.email] } } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-e2e' }, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-e2e' } } });
  if (COURSES_DIR) await rm(join(COURSES_DIR, 'tb-e2e-topic'), { recursive: true, force: true });
  if (PREVIEWS_DIR) for (const d of drafts) await rm(join(PREVIEWS_DIR, d.id), { recursive: true, force: true });
}

/** Run a journey and always close its browser context, also when a check fails. */
async function journeyOf(id, fn) {
  const j = await journey(id);
  try {
    await fn(j);
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
}
const needs = (t) => {
  if (!sandbox) t.skip('Razorpay keys are set, so the test checkout is off');
  else if (!COURSES_DIR) t.skip('COURSES_DIR is not set, so a course cannot be published');
  return !sandbox || !COURSES_DIR;
};
const mainText = (page) => page.locator('main').innerText();

/** Log in through the log-in page, as a person does. */
async function logIn(j, email, password) {
  const { page } = j;
  await j.context.clearCookies();
  await forgetSignInCodes(email);
  await j.go('/login');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: /^Log in/ }).click();
  // Staff have two-step sign-in on (FR-ACC-006): enter the emailed code.
  await page.waitForURL((url) => url.pathname === '/login/two-step' || !url.pathname.startsWith('/login'));
  if (new URL(page.url()).pathname === '/login/two-step') {
    const [mail] = await waitForMail(email, { subject: 'sign-in code' });
    await page.getByLabel('Sign-in code').fill(codeFrom(mail));
    await page.getByRole('button', { name: 'Log in', exact: true }).click();
    await page.waitForURL((url) => !url.pathname.startsWith('/login'));
  }
  await settle(page);
}

tc('E2E-01', async (t) => {
  if (needs(t)) return;
  await journeyOf('E2E-01', async (j) => {
    const { page } = j;

    // 1. The instructor builds the course.
    await logIn(j, TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password);
    await j.go('/instructor');
    await page.getByPlaceholder('Title of your new course').fill(COURSE.title);
    await j.step('Instructor: log in, open Teach on Qademy and name a new course');
    await page.getByRole('button', { name: 'New course' }).click();
    await page.waitForURL('**/instructor/courses/**');
    await settle(page);
    if (!(await page.locator('#d-sub').isVisible())) await page.getByRole('button', { name: /Course details/ }).first().click();
    await page.locator('#d-slug').fill(COURSE.slug);
    await page.locator('#d-sub').fill('Plan, write and run your first software tests.');
    await page.locator('#d-desc').fill('A short course made by the end-to-end tests: what testing is for, and how to write a first test case that checks one thing well.');
    await page.locator('#d-level').selectOption('BEGINNER');
    await page.locator('#d-price').selectOption(String(COURSE.price * 100));
    const outcomes = page.locator('fieldset', { hasText: 'What learners will be able to do' });
    if ((await outcomes.locator('li input').count()) === 0) await outcomes.getByRole('button', { name: '+ Add' }).click();
    await outcomes.locator('li input').first().fill('Write a test case with steps and an expected result');
    const lesson = page.locator('textarea[id^="md-"]').first();
    await lesson.fill('# Why we test\n\nA test case names **one** thing to check, the steps to get there and the result you expect.\n\n- Steps\n- Expected result');
    await page.getByText('Ready to submit for review ✓').waitFor({ timeout: 15_000 });
    await j.step('Fill in the details (₹500, one outcome) and write the lesson: ready to submit');
    await page.getByRole('button', { name: 'Submit for review' }).click();
    await page.getByText(/Submitted for review/).first().waitFor();
    const draft = await prisma.courseDraft.findFirstOrThrow({ where: { slug: COURSE.slug } });
    assert.equal(draft.status, 'IN_REVIEW');
    await j.step('Submit for review: the builder says it is with the moderators');

    // 2. The moderator approves it into a subcategory.
    await logIn(j, TEST_MODERATOR.email, TEST_MODERATOR.password);
    await j.go('/admin/review');
    await page.getByRole('link', { name: new RegExp(COURSE.title) }).first().click();
    await page.waitForURL(`**/admin/review/${draft.id}`);
    await settle(page);
    assert.match(await mainText(page), /Write a test case with steps and an expected result/);
    await page.locator('#r-cat').selectOption({ label: sub.name });
    for (const ok of await page.getByRole('radio', { name: 'OK', exact: true }).all()) await ok.check();
    await j.step('Moderator: log in, open the course from Course review, go through the quality checklist and file it in Tb E2E Testing');
    await page.getByRole('button', { name: 'Approve and publish' }).click();
    await page.getByText(/Published/).first().waitFor();
    const course = await prisma.course.findUniqueOrThrow({ where: { slug: COURSE.slug } });
    assert.equal(course.status, 'PUBLISHED');
    assert.equal(course.categoryId, sub.id);
    assert.equal(course.priceMinor, COURSE.price * 100);
    await j.step('Approve and publish: the course is live');

    // 3. A learner finds it, buys it and takes it.
    await logIn(j, learner.email, learner.password);
    await j.go('/');
    await page.getByRole('search').getByRole('searchbox').fill('TB E2E Testing Basics');
    await page.getByRole('search').getByRole('searchbox').press('Enter');
    await page.waitForURL(/\/courses\?q=/);
    await settle(page);
    await page.getByRole('link', { name: new RegExp(COURSE.title) }).first().click();
    await page.waitForURL(`**/courses/${COURSE.slug}`);
    await settle(page);
    const page1 = await mainText(page);
    for (const want of [COURSE.title, 'Plan, write and run your first software tests.', 'Write a test case with steps and an expected result']) assert.ok(page1.includes(want), want);
    await j.step('Learner: log in, search for the course and open its page');
    await page.getByRole('button', { name: `Buy for ₹${COURSE.price}` }).click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    await dialog.getByRole('radio', { name: /UPI/ }).check();
    await dialog.getByRole('combobox', { name: 'UPI app' }).selectOption({ label: 'Google Pay' });
    await j.step('Buy for ₹500: the test checkout, paying by UPI with Google Pay');
    await dialog.getByRole('button', { name: new RegExp(`Pay ₹${COURSE.price} \\(test\\)`) }).click();
    await page.waitForURL(`**/learn/${COURSE.slug}**`);
    const frame = await playerFrame(page);
    assert.match(await frame.locator('body').innerText(), /Why we test/);
    await j.step('Pay: the course opens in the player at its lesson');

    // Reading the only page completes the course; My learning then has the certificate.
    let enrollment;
    for (let i = 0; i < 30; i++) {
      enrollment = await prisma.enrollment.findFirst({ where: { userId: learner.user.id, courseId: course.id }, include: { certificate: true } });
      if (enrollment?.certificate) break;
      await page.waitForTimeout(500);
    }
    await j.go('/my-learning');
    enrollment = await prisma.enrollment.findFirstOrThrow({ where: { userId: learner.user.id, courseId: course.id }, include: { certificate: true } });
    assert.ok(enrollment.certificate, 'a certificate is issued');
    const code = enrollment.certificate.verifyCode;
    assert.match(await mainText(page), new RegExp(COURSE.title));
    await page.locator(`a[href="/certificates/${code}"]`).first().waitFor();
    await j.step('My learning: the course is complete, with a link to its certificate');
    await page.locator(`a[href="/certificates/${code}"]`).first().click();
    await page.waitForURL(`**/certificates/${code}`);
    await settle(page);
    const cert = await mainText(page);
    assert.ok(cert.includes(COURSE.title) && cert.includes(code));
    await j.step(`The public certificate page: ${code}`);
    const [certMail] = await waitForMail(learner.email, { subject: 'Your certificate for' });
    assert.ok(certMail.text.includes(code), 'the certificate is emailed');

    // 4. The receipt: emailed and on Purchases.
    const [receiptMail] = await waitForMail(learner.email, { subject: 'receipt' });
    assert.equal(receiptMail.attachments.length, 1, 'the receipt PDF is attached');
    await j.go('/purchases');
    const purchases = await mainText(page);
    for (const want of [COURSE.title, '₹500', 'UPI (Google Pay)', 'Paid']) assert.ok(purchases.includes(want), want);
    const link = page.getByRole('link', { name: /^Download (invoice|receipt) / });
    const [file] = await Promise.all([page.waitForEvent('download'), link.first().click()]);
    const pdf = pdfText(await readFile(await file.path()));
    for (const want of ['500.00', 'UPI (Google Pay)', 'Payment details', 'qademy.tech']) assert.ok(pdf.includes(want), `the PDF shows "${want}"`);
    assert.ok(pdf.replace(/\n/g, ' ').includes('TB E2E Testing Basics'), 'the PDF names the course');
    await j.step(`Purchases: the order paid by UPI (Google Pay); ${file.suggestedFilename()} downloaded`);
  });
});

tc('E2E-02', async (t) => {
  if (!sandbox) return t.skip('Razorpay keys are set, so the test checkout is off');
  await journeyOf('E2E-02', async (j) => {
    const { page } = j;
    const email = uniqueEmail('e2e-acct');
    const password = newPassword();

    // Sign up in four steps.
    await j.go('/signup');
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: /^Next/ }).click();
    const [mail] = await waitForMail(email, { subject: 'verification code' });
    await page.getByLabel('Verification code').fill(codeFrom(mail));
    await page.getByRole('button', { name: /^Next/ }).click();
    await page.getByLabel('First name').fill('Esha');
    await page.getByLabel('Last name').fill('Endtoend');
    await page.getByLabel('Country or region').selectOption('IN');
    await page.getByRole('button', { name: /^Next/ }).click();
    await page.getByRole('checkbox', { name: /I agree to the Qademy/ }).check();
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.waitForURL('**/my-learning');
    await settle(page);
    assert.match(await mainText(page), /Welcome, Esha\./);
    await waitForMail(email, { subject: 'Welcome' });
    await j.step('Sign up with the emailed code: signed in, welcomed on My learning and by email');

    // Profile.
    await j.go('/account');
    await page.getByLabel(/^Headline/).fill('QA engineer learning automation');
    await page.getByLabel(/^Bio/).fill('I test web apps and want to automate the boring parts.');
    await page.getByRole('button', { name: 'Save profile' }).click();
    await page.getByText('Profile saved.').waitFor();
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    assert.equal(user.headline, 'QA engineer learning automation');
    await j.step('Account › Profile: add a headline and bio and save');

    // Buy a course.
    await j.go(`/courses/${PAID}`);
    await page.getByRole('button', { name: 'Buy for ₹750' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: /card/i }).check();
    await dialog.getByRole('button', { name: /Pay ₹750 \(test\)/ }).click();
    await page.waitForURL(`**/learn/${PAID}**`);
    await playerFrame(page);
    await j.step('Buy Python Essentials 1 by card: it opens in the player');
    await j.go('/purchases');
    const [receipt] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /^Download (invoice|receipt) / }).first().click()]);
    assert.ok(pdfText(await readFile(await receipt.path())).includes('750.00'));
    await j.step(`Purchases: download the receipt, ${receipt.suggestedFilename()}`);

    // Download the data: it has the profile and the order.
    await j.go('/account');
    const [data] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download my data' }).click()]);
    const json = JSON.parse(await readFile(await data.path(), 'utf8'));
    const text = JSON.stringify(json);
    assert.ok(text.includes('QA engineer learning automation'), 'the profile is in the data');
    assert.ok(text.includes('Python Essentials 1'), 'the purchase is in the data');
    assert.ok(!/passwordHash|tokenHash/.test(text), 'no secrets');
    await j.step(`Download my data: ${data.suggestedFilename()}, with the profile and the purchase`);

    // Delete the account; it cannot log in any more.
    await page.getByRole('button', { name: 'Delete my account…' }).click();
    await page.getByLabel('Your password').fill(password);
    await page.getByRole('checkbox', { name: /I understand/ }).check();
    await page.getByRole('button', { name: 'Delete my account', exact: true }).click();
    await page.waitForURL('**/account/deleted');
    deletedIds.add(user.id);
    await j.step('Delete the account with the password: deleted and signed out');
    await waitForMail(email, { subject: 'account has been deleted' });
    await j.go('/login');
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: /^Log in/ }).click();
    await page.getByText(/incorrect|wrong|doesn.t match|invalid/i).first().waitFor();
    assert.match(page.url(), /\/login/);
    const order = await prisma.order.findFirstOrThrow({ where: { userId: user.id } });
    assert.deepEqual(order.invoice.buyer, { name: 'Deleted user', email: null }, 'the order is kept without the buyer');
    await j.step('Log in with the old email and password: refused');
  });
});

tc('E2E-03', async (t) => {
  if (needs(t)) return;
  const course = await prisma.course.findUnique({ where: { slug: COURSE.slug } });
  if (!course || course.status !== 'PUBLISHED') return t.skip('needs the course published by E2E-01');
  await journeyOf('E2E-03', async (j) => {
    const { page } = j;

    // The moderator unpublishes it with a reason.
    await logIn(j, TEST_MODERATOR.email, TEST_MODERATOR.password);
    await j.go('/admin/courses');
    const row = page.locator('tr', { hasText: COURSE.title });
    assert.match(await row.innerText(), /1 learner · 1 order/);
    await j.step('Moderator: Admin › Courses lists the course with 1 learner and 1 order');
    page.removeAllListeners('dialog');
    page.on('dialog', (d) => (d.type() === 'prompt' ? d.accept(REASON) : d.accept()));
    await row.getByRole('button', { name: 'Unpublish' }).click();
    await page.getByText(/Unpublished and sent back/).waitFor();
    assert.equal((await prisma.course.findUniqueOrThrow({ where: { id: course.id } })).status, 'UNPUBLISHED');
    assert.equal(await row.getByRole('button', { name: 'Delete' }).isDisabled(), true, 'it cannot be deleted: someone bought it');
    await j.step('Unpublish with a reason: sent back to the instructor; it cannot be deleted');

    // Visitors no longer find it.
    await j.context.clearCookies();
    await j.go(`/courses?q=${encodeURIComponent('TB E2E Testing Basics')}`);
    assert.doesNotMatch(await mainText(page), new RegExp(COURSE.title));
    const res = await page.goto(`${page.url().split('/courses')[0]}/courses/${COURSE.slug}`);
    assert.equal(res.status(), 404);
    await j.step('Visitor: search no longer finds it and its page is not found');

    // The learner keeps it.
    await logIn(j, learner.email, learner.password);
    await j.go('/my-learning');
    assert.match(await mainText(page), new RegExp(COURSE.title));
    await j.go(`/learn/${COURSE.slug}`);
    const frame = await playerFrame(page);
    assert.match(await frame.locator('body').innerText(), /Why we test/);
    await j.step('Learner: the course is still in My learning and opens in the player');

    // The instructor gets it back with the reason.
    await logIn(j, TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password);
    await j.go('/instructor');
    await page.getByRole('link', { name: new RegExp(COURSE.title) }).first().click();
    await page.waitForURL('**/instructor/courses/**');
    await settle(page);
    assert.ok((await mainText(page)).includes(REASON), 'the builder shows the reason');
    await j.step('Instructor: the course is back in the builder with the moderator\'s reason');
    const notes = await prisma.notification.findMany({ where: { user: { email: TEST_INSTRUCTOR.email }, type: { startsWith: 'course.' } } });
    assert.ok(notes.some((n) => JSON.stringify(n).includes(REASON) || /unpublish/i.test(n.type)), 'the instructor is notified');
    assert.equal((await inbox(learner.email, 'unpublished')).length, 0, 'learners are not emailed about it');
  });
});
