/**
 * Course reviews (FR-COM-002, suite API-REV) and the instructor's email for each new review (FR-NOT-002): learners
 * enrolled in a course rate it from 1 to 5 stars with an optional review, change or delete it, and the course's rating
 * follows; the instructor is emailed and notified of each new review, as they choose (FR-NOT-007).
 *
 * The test instructor publishes a free course (tb-rv-course) that throwaway learners enrol in. Everything is named
 * tb-rv… (drafts, the course, categories, its folder under COURSES_DIR) and is deleted afterwards. UI-45 writes,
 * changes and deletes a review on the course page in Chrome.
 */
import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, saveEvidence } from './browser.mjs';
import {
  ALL_OK,
  api,
  assertStackUp,
  cleanUp,
  createAccount,
  inbox,
  login,
  MAILPIT,
  page,
  prisma,
  reseed,
  sleep,
  waitForMail,
} from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR =
  process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const SLUG = 'tb-rv-course';
const TITLE = 'TB RV Course';
const REVIEWS = `/catalog/courses/${SLUG}/reviews`;

const s = {}; // sessions: teacher, mod, a, b, c (enrolled learners), out (not enrolled)
const people = {};
const ids = { drafts: [] };
const call = (who, method, path, body) =>
  api(method, path, { session: who ? s[who] : undefined, body });

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({
    where: { slug: { startsWith: 'tb-rv' } },
    select: { id: true },
  });
  const draftIds = [...new Set([...ids.drafts, ...drafts.map((d) => d.id)])];
  const courses = await prisma.course.findMany({
    where: { slug: { startsWith: 'tb-rv' } },
    select: { id: true },
  });
  const courseIds = courses.map((c) => c.id);
  await prisma.review.deleteMany({ where: { courseId: { in: courseIds } } });
  await prisma.lectureProgress
    .deleteMany({ where: { lecture: { section: { courseId: { in: courseIds } } } } })
    .catch(() => undefined);
  await prisma.enrollment.deleteMany({ where: { courseId: { in: courseIds } } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: draftIds } } });
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...draftIds, ...courseIds] } } });
  await prisma.course.deleteMany({ where: { id: { in: courseIds } } });
  await prisma.notification.deleteMany({ where: { title: { contains: TITLE } } });
  await prisma.category.deleteMany({
    where: { slug: { startsWith: 'tb-rv' }, parentId: { not: null } },
  });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'tb-rv' } } });
  await prisma.user.updateMany({
    where: { email: { in: [TEST_INSTRUCTOR.email, TEST_MODERATOR.email] } },
    data: { notificationPrefs: {} },
  });
  if (COURSES_DIR) rmSync(join(COURSES_DIR, 'tb-rv-topic'), { recursive: true, force: true });
  if (PREVIEWS_DIR && existsSync(PREVIEWS_DIR))
    for (const id of draftIds) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
}

async function clearMail() {
  const found = (await inbox(TEST_INSTRUCTOR.email))
    .filter((m) => m.Subject.includes(TITLE))
    .map((m) => m.ID);
  if (found.length)
    await fetch(`${MAILPIT}/api/v1/messages`, {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ IDs: found }),
    });
}

/** The test instructor builds a free one-page course; the moderator publishes it. */
async function publishCourse() {
  const draft = await call('teacher', 'POST', '/studio/drafts', { title: TITLE });
  assert.equal(draft.status, 201, JSON.stringify(draft.body));
  ids.drafts.push(draft.body.id);
  const details = {
    slug: SLUG,
    title: TITLE,
    subtitle: 'A course made by the review tests.',
    description: 'A free course made by the tests, for learners to rate and review.',
    level: 'BEGINNER',
    outcomes: ['Check course reviews'],
    requirements: [],
    priceMinor: 0,
    codeLanguage: 'PYTHON',
    previewPages: 0,
    categoryId: null,
  };
  const content = {
    modules: [
      {
        id: 'tbrvmodule01',
        title: 'Module 1',
        lessons: [
          {
            id: 'tbrvlesson01',
            title: 'Lesson 1',
            pages: [{ id: 'tbrvcoursep1', title: 'Welcome', kind: 'text', markdown: 'Hello.' }],
          },
        ],
      },
    ],
  };
  assert.equal(
    (await call('teacher', 'PUT', `/studio/drafts/${draft.body.id}`, { details, content })).status,
    200,
  );
  assert.equal(
    (await call('teacher', 'POST', `/studio/drafts/${draft.body.id}/submit`)).status,
    200,
  );
  const approved = await call('mod', 'POST', `/admin/review/drafts/${draft.body.id}/approve`, {
    checklist: ALL_OK,
    categoryId: ids.sub,
  });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
}

const course = () =>
  prisma.course.findUniqueOrThrow({
    where: { slug: SLUG },
    select: { ratingAvg: true, ratingCount: true },
  });
/** A star in the rating picker, as a person clicks it (its radio button is visually hidden). */
const star = (section, name) => section.getByRole('radio', { name }).locator('..');
const newReviewNotes = () =>
  prisma.notification.findMany({
    where: { type: 'review.new', title: { contains: TITLE } },
    orderBy: { createdAt: 'asc' },
  });

before(async () => {
  await assertStackUp();
  await reseed();
  await cleanUp();
  await removeTestData();
  await clearMail();
  for (const [who, email, password] of [
    ['teacher', TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password],
    ['mod', TEST_MODERATOR.email, TEST_MODERATOR.password],
  ]) {
    const res = await login(email, password);
    assert.equal(res.status, 200, `log in as ${email}`);
    s[who] = res.session.value;
  }
  const top = await prisma.category.create({ data: { name: 'Tb Rv Topic', slug: 'tb-rv-topic' } });
  ids.sub = (
    await prisma.category.create({
      data: { name: 'Tb Rv Courses', slug: 'tb-rv-courses', parentId: top.id },
    })
  ).id;
  await publishCourse();
  for (const who of ['a', 'b', 'c', 'out']) {
    const acct = await createAccount(`rv-${who}`);
    s[who] = acct.session;
    people[who] = acct;
    if (who !== 'out')
      assert.equal(
        (await call(who, 'POST', '/learning/enrollments', { slug: SLUG })).status,
        200,
        `enrol ${who}`,
      );
  }
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await cleanUp(); // the tb- learners, with their enrolments and reviews
  await removeTestData();
  await clearMail();
  await prisma.$disconnect();
});

// ------------------------------------------------------------------------------------------------ API

tc('API-REV-01', async () => {
  // Nobody has reviewed it yet; who may review it.
  const guest = await call(null, 'GET', REVIEWS);
  assert.equal(guest.status, 200);
  assert.deepEqual(
    [
      guest.body.ratingAvg,
      guest.body.ratingCount,
      guest.body.breakdown,
      guest.body.reviews,
      guest.body.canReview,
      guest.body.blocker,
    ],
    [0, 0, [0, 0, 0, 0, 0], [], false, 'sign-in'],
  );
  assert.deepEqual(
    [
      (await call('a', 'GET', REVIEWS)).body.canReview,
      (await call('a', 'GET', REVIEWS)).body.blocker,
    ],
    [true, null],
  );
  assert.equal((await call('out', 'GET', REVIEWS)).body.blocker, 'enrol');
  assert.equal((await call('teacher', 'GET', REVIEWS)).body.blocker, 'own-course');

  // Three learners review it: a rating alone is a review; text is cleaned and kept.
  const a = await call('a', 'PUT', `${REVIEWS}/mine`, {
    rating: 5,
    body: '  Clear and practical.\r\n\r\n\r\n\r\nThe examples helped.  ',
  });
  assert.equal(a.status, 200, JSON.stringify(a.body));
  assert.deepEqual(
    [a.body.mine.rating, a.body.mine.body, a.body.mine.editedAt],
    [5, 'Clear and practical.\n\nThe examples helped.', null],
  );
  assert.equal(a.body.mine.author.name, 'Testbed L.', 'first name and the initial of the last');
  assert.equal((await call('b', 'PUT', `${REVIEWS}/mine`, { rating: 4 })).body.mine.body, null);
  assert.equal(
    (await call('c', 'PUT', `${REVIEWS}/mine`, { rating: 2, body: 'Too short for me.' })).status,
    200,
  );
  assert.deepEqual(
    await course(),
    { ratingAvg: 3.67, ratingCount: 3 },
    'the course rating is the average',
  );

  // What a guest sees: the rating, the stars breakdown and the reviews, newest first.
  const all = await call(null, 'GET', REVIEWS);
  assert.deepEqual(
    [all.body.ratingAvg, all.body.ratingCount, all.body.breakdown],
    [3.67, 3, [0, 1, 0, 1, 1]],
  );
  assert.deepEqual(
    all.body.reviews.map((r) => r.rating),
    [2, 4, 5],
  );
  // A reviewer sees their own review apart from the others.
  const mineView = await call('a', 'GET', REVIEWS);
  assert.deepEqual(
    [mineView.body.mine.rating, mineView.body.reviews.map((r) => r.rating)],
    [5, [2, 4]],
  );
  const coursePage = await page(`/courses/${SLUG}`);
  assert.match(
    coursePage.main,
    /Rated 3\.7 out of 5 from 3 ratings/,
    'the course page shows the rating',
  );
  assert.match(coursePage.main, /Too short for me\./);

  // Changing a review marks it edited and changes the rating; deleting it takes it out.
  const changed = await call('c', 'PUT', `${REVIEWS}/mine`, {
    rating: 3,
    body: 'Better on a second look.',
  });
  assert.ok(changed.body.mine.editedAt, 'marked edited');
  assert.deepEqual(await course(), { ratingAvg: 4, ratingCount: 3 });
  const removed = await call('b', 'DELETE', `${REVIEWS}/mine`);
  assert.deepEqual([removed.status, removed.body.mine], [200, null]);
  assert.deepEqual(await course(), { ratingAvg: 4, ratingCount: 2 });
  assert.deepEqual((await call('b', 'DELETE', `${REVIEWS}/mine`)).body.code, 'NO_REVIEW');
});

tc('API-REV-02', async () => {
  // Refused: not enrolled, the course's own instructor, not logged in, and a course not in the catalog.
  const out = await call('out', 'PUT', `${REVIEWS}/mine`, { rating: 5 });
  assert.deepEqual([out.status, out.body.code], [403, 'NOT_ENROLLED']);
  const own = await call('teacher', 'PUT', `${REVIEWS}/mine`, { rating: 5 });
  assert.deepEqual([own.status, own.body.code], [403, 'OWN_COURSE']);
  assert.equal((await call(null, 'PUT', `${REVIEWS}/mine`, { rating: 5 })).status, 401);
  assert.equal((await call(null, 'DELETE', `${REVIEWS}/mine`)).status, 401);
  assert.deepEqual(
    (await call('a', 'PUT', '/catalog/courses/tb-rv-nowhere/reviews/mine', { rating: 5 })).body
      .code,
    'COURSE_NOT_FOUND',
  );

  // Bad ratings and text.
  for (const bad of [
    {},
    { rating: 0 },
    { rating: 6 },
    { rating: 4.5 },
    { rating: '5' },
    { rating: 5, body: 42 },
    { rating: 5, body: 'x'.repeat(2001) },
  ]) {
    const r = await call('a', 'PUT', `${REVIEWS}/mine`, bad);
    assert.deepEqual(
      [r.status, r.body.code],
      [400, 'BAD_REVIEW'],
      JSON.stringify(bad).slice(0, 60),
    );
  }
  assert.equal(
    (await call('a', 'PUT', `${REVIEWS}/mine`, { rating: 5, body: 'x'.repeat(2000) })).status,
    200,
    'exactly 2,000 characters is fine',
  );

  // A hidden review no longer counts, for the rating or the list.
  const c = await prisma.user.findUniqueOrThrow({
    where: { email: people.c.email },
    select: { id: true },
  });
  await prisma.review.updateMany({ where: { userId: c.id }, data: { hiddenAt: new Date() } });
  const { refreshCourseRatings } = await import('../../apps/api/dist/modules/community/ratings.js');
  await refreshCourseRatings([
    (await prisma.course.findUniqueOrThrow({ where: { slug: SLUG } })).id,
  ]);
  const listed = await call(null, 'GET', REVIEWS);
  assert.deepEqual([listed.body.ratingCount, listed.body.reviews.length], [1, 1]);
  await prisma.review.updateMany({ where: { userId: c.id }, data: { hiddenAt: null } });
  await refreshCourseRatings([
    (await prisma.course.findUniqueOrThrow({ where: { slug: SLUG } })).id,
  ]);

  // Pages of ten, newest first, with no review twice.
  const extra = [];
  for (let i = 0; i < 11; i++) extra.push((await createAccount(`rv-p${i}`)).session);
  for (const [i, session] of extra.entries()) {
    assert.equal(
      (await api('POST', '/learning/enrollments', { session, body: { slug: SLUG } })).status,
      200,
    );
    assert.equal(
      (await api('PUT', `${REVIEWS}/mine`, { session, body: { rating: (i % 5) + 1 } })).status,
      200,
    );
  }
  const first = await call(null, 'GET', REVIEWS);
  assert.deepEqual(
    [first.body.ratingCount, first.body.reviews.length, typeof first.body.nextCursor],
    [13, 10, 'string'],
  );
  const second = await call(
    null,
    'GET',
    `${REVIEWS}?cursor=${encodeURIComponent(first.body.nextCursor)}`,
  );
  assert.deepEqual([second.body.reviews.length, second.body.nextCursor], [3, null]);
  const seen = [...first.body.reviews, ...second.body.reviews].map((r) => r.id);
  assert.equal(new Set(seen).size, 13);
  const times = [...first.body.reviews, ...second.body.reviews].map((r) => r.createdAt);
  assert.deepEqual(times, [...times].sort().reverse(), 'newest first');
});

tc('API-REV-03', async () => {
  // The instructor's choices are the defaults: a new review notifies them on Qademy and by email.
  await prisma.review.deleteMany({ where: { course: { slug: SLUG } } });
  await prisma.notification.deleteMany({
    where: { type: 'review.new', title: { contains: TITLE } },
  });
  await clearMail();
  assert.equal(
    (
      await call('a', 'PUT', `${REVIEWS}/mine`, {
        rating: 4,
        body: 'Good pace and clear examples.',
      })
    ).status,
    200,
  );
  const [note] = await newReviewNotes();
  assert.deepEqual(
    [note?.title, note?.link],
    [`“${TITLE}” has a new 4-star review`, `/courses/${SLUG}#reviews`],
  );
  assert.match(note.body, /^★★★★☆ from Testbed L\.:\n\nGood pace and clear examples\.$/);
  const [mail] = await waitForMail(TEST_INSTRUCTOR.email, {
    subject: `“${TITLE}” has a new 4-star review`,
  });
  assert.match(mail.text, /Good pace and clear examples\./);
  assert.match(mail.text, new RegExp(`/courses/${SLUG}#reviews`));
  assert.match(mail.text, /learners review your courses/);
  assert.match(mail.text, /\/unsubscribe\?token=/, 'with an unsubscribe link');
  const headers = await (await fetch(`${MAILPIT}/api/v1/message/${mail.id}/headers`)).json();
  assert.deepEqual(headers['List-Unsubscribe-Post'], ['List-Unsubscribe=One-Click']);

  // Changing a review tells nobody; a rating alone says so.
  await call('a', 'PUT', `${REVIEWS}/mine`, { rating: 5, body: 'Even better the second time.' });
  assert.equal((await newReviewNotes()).length, 1, 'no notification for a change');
  await call('b', 'PUT', `${REVIEWS}/mine`, { rating: 1 });
  const notes = await newReviewNotes();
  assert.equal(notes.length, 2);
  assert.equal(notes[1].body, '★☆☆☆☆ from Testbed L., with no written review.');
  assert.equal(notes[1].title, `“${TITLE}” has a new 1-star review`);
  await waitForMail(TEST_INSTRUCTOR.email, { subject: `“${TITLE}” has a new 1-star review` });

  // The instructor chooses: review emails off (the account page offers it to instructors), notifications stay.
  const settings = await call('teacher', 'GET', '/account/notifications');
  assert.deepEqual(settings.body.topics.find((t) => t.key === 'course-reviews')?.channels, {
    email: true,
    inApp: true,
  });
  assert.equal(
    (
      await call('teacher', 'PATCH', '/account/notifications', {
        topics: { 'course-reviews': { email: false } },
      })
    ).status,
    200,
  );
  await call('c', 'PUT', `${REVIEWS}/mine`, { rating: 3, body: 'Fine.' });
  assert.equal((await newReviewNotes()).length, 3, 'still on Qademy');
  await sleep(3000);
  assert.equal(
    (await inbox(TEST_INSTRUCTOR.email, 'has a new 3-star review')).length,
    0,
    'no email',
  );
  // Turning off reviews leaves course emails (another topic) on.
  const after = await call('teacher', 'GET', '/account/notifications');
  assert.deepEqual(after.body.topics.find((t) => t.key === 'course-updates')?.channels, {
    email: true,
    inApp: true,
  });
  await call('teacher', 'PATCH', '/account/notifications', {
    topics: { 'course-reviews': { email: true } },
  });
});

// ------------------------------------------------------------------------------------------------ browser

tc('API-REV-04', async () => {
  // A review full of markup and script is kept as the learner wrote it and shown as text: on the course page, in the
  // instructor's notification and in their email.
  const HOSTILE = '<script>alert("x")</script> <img src=x onerror=alert(1)> <a href="javascript:alert(2)">see</a> **bold**';
  await prisma.review.deleteMany({ where: { course: { slug: SLUG } } });
  await prisma.notification.deleteMany({ where: { type: 'review.new', title: { contains: TITLE } } });
  await clearMail();
  const saved = await call('c', 'PUT', `${REVIEWS}/mine`, { rating: 2, body: HOSTILE });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  const listed = await call(null, 'GET', REVIEWS);
  assert.equal(listed.body.reviews[0].body, HOSTILE, 'stored and returned as written, as text');

  // The course page shows it as text: its words are there, its tags are not.
  const shown = await page(`/courses/${SLUG}`);
  assert.equal(shown.status, 200);
  assert.ok(shown.html.includes('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;') || shown.html.includes('&lt;script&gt;alert("x")&lt;/script&gt;'), 'the script shows as text');
  assert.doesNotMatch(shown.html, /<script>alert\("x"\)|<img src=x|href="javascript:/, 'no tag from the review');

  // The instructor's notification and email carry it as text too.
  const note = await prisma.notification.findFirst({ where: { type: 'review.new', title: { contains: TITLE } } });
  assert.ok(note?.body?.includes(HOSTILE), 'the notification has the review as text');
  const [mail] = await waitForMail(TEST_INSTRUCTOR.email, { subject: TITLE });
  assert.ok(mail.text.includes(HOSTILE), 'the plain-text email has it as written');
  assert.match(mail.html, /&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;|&lt;script&gt;alert\(&#34;x&#34;\)&lt;\/script&gt;/, 'the HTML email escapes it');
  assert.doesNotMatch(mail.html, /<script>alert|<img src=x|href="javascript:/, 'no tag from the review in the HTML email');
  await prisma.review.deleteMany({ where: { course: { slug: SLUG } } });
});

tc('UI-45', async () => {
  await prisma.review.deleteMany({ where: { course: { slug: SLUG } } });
  await call('b', 'PUT', `${REVIEWS}/mine`, { rating: 4, body: 'Short and useful.' });
  const j = await journey('UI-45', { session: s.a });
  try {
    const { page: p } = j;
    await j.go(`/courses/${SLUG}#reviews`);
    const section = p.locator('#reviews');
    await section.getByRole('heading', { name: 'Rate this course' }).waitFor();
    await section.getByText('Short and useful.').waitFor();
    await j.step(
      'The course page: one review, and a form for this enrolled learner to rate the course',
    );

    await section.getByRole('button', { name: 'Post review' }).click();
    await section.getByText('Choose from 1 to 5 stars.').waitFor();
    await star(section, '5 stars, Excellent').click();
    await section.getByLabel('Your review (optional)').fill('The labs made it click for me.');
    await j.step('Posting without stars asks for them; choose 5 stars and write a review');

    await section.getByRole('button', { name: 'Post review' }).click();
    await section.getByText('Your review', { exact: true }).waitFor();
    await section.getByText('The labs made it click for me.').waitFor();
    await p.getByText('4.5', { exact: true }).first().waitFor();
    assert.deepEqual(await course(), { ratingAvg: 4.5, ratingCount: 2 });
    await j.step('Post it: it shows as yours, and the rating becomes 4.5 from 2 ratings');

    await section.getByRole('button', { name: 'Edit your review' }).click();
    await star(section, '3 stars, Good').click();
    await section.getByRole('button', { name: 'Save changes' }).click();
    await section.getByText('· edited').waitFor();
    assert.deepEqual(await course(), { ratingAvg: 3.5, ratingCount: 2 });
    await j.step('Edit it to 3 stars: marked edited, and the rating follows');

    await section.getByRole('button', { name: 'Delete' }).click();
    await section.getByRole('button', { name: 'Yes, delete it' }).click();
    await section.getByRole('heading', { name: 'Rate this course' }).waitFor();
    assert.deepEqual(await course(), { ratingAvg: 4, ratingCount: 1 });
    await j.step('Delete it (after confirming): the form is back and only the other review counts');
  } catch (err) {
    await j
      .step(
        `FAILED here: ${String(err.message ?? err)
          .split('\n')[0]
          .slice(0, 80)}`,
      )
      .catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});
