/**
 * Reporting and moderation (FR-COM-006, FR-ADM-005): people report reviews, questions and answers; content moderators
 * and super admins hide (and restore), remove or keep them in Admin › Reported content, and the author is told why
 * (API-MOD-01 to API-MOD-05, UI-102, UI-103).
 *
 * A free published course (tb-mod-course) with one page is made directly in the database, with its own instructor and
 * throwaway learners; everything is deleted afterwards.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { TEST_FINANCE, TEST_MODERATOR, TEST_SUPER_ADMIN, TEST_SUPPORT } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, login, prisma, waitForMail } from './helpers.mjs';

const started = new Date();
const SLUG = 'tb-mod-course';
const TITLE = 'TB Moderation Course';
const PAGE = 'p1';
const REVIEWS = `/catalog/courses/${SLUG}/reviews`;
const QA = `/learning/courses/${SLUG}`;
const s = {};
const people = {};
const ids = {};

const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const act = (who, type, id, body) => call(who, 'POST', `/admin/moderation/${type}/${id}`, body);
const reportsOf = (targetId) => prisma.report.findMany({ where: { targetId }, orderBy: { createdAt: 'asc' } });
const findItem = (q, list, id) => q[list].find((i) => i.id === id);

const removeAll = async () => {
  const course = await prisma.course.findUnique({ where: { slug: SLUG }, select: { id: true } });
  if (course) {
    const posts = [
      ...(await prisma.review.findMany({ where: { courseId: course.id }, select: { id: true } })),
      ...(await prisma.question.findMany({ where: { lecture: { section: { courseId: course.id } } }, select: { id: true } })),
      ...(await prisma.answer.findMany({ where: { question: { lecture: { section: { courseId: course.id } } } }, select: { id: true } })),
    ].map((p) => p.id);
    await prisma.report.deleteMany({ where: { targetId: { in: posts } } });
    await prisma.review.deleteMany({ where: { courseId: course.id } });
    await prisma.enrollment.deleteMany({ where: { courseId: course.id } });
    await prisma.course.delete({ where: { id: course.id } });
  }
  await prisma.notification.deleteMany({ where: { title: { contains: TITLE } } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  for (const [key, who] of [['mod', TEST_MODERATOR], ['super', TEST_SUPER_ADMIN], ['support', TEST_SUPPORT], ['finance', TEST_FINANCE]]) s[key] = (await login(who.email, who.password)).session.value;
  for (const key of ['teacher', 'ann', 'bob', 'cat', 'out']) {
    const a = await createAccount(`mod-${key}`);
    s[key] = a.session;
    people[key] = { id: a.user.id, email: a.email };
  }
  await prisma.user.update({ where: { id: people.teacher.id }, data: { name: 'TB Mod Teacher', roles: ['LEARNER', 'INSTRUCTOR'], instructorProfile: { create: { termsAcceptedAt: new Date(), termsVersion: 'test' } } } });
  for (const [key, name] of [['ann', 'Ann Reviewer'], ['bob', 'Bob Learner'], ['cat', 'Cat Learner']]) await prisma.user.update({ where: { id: people[key].id }, data: { name } });
  const course = await prisma.course.create({
    data: {
      slug: SLUG,
      title: TITLE,
      priceMinor: 0,
      status: 'PUBLISHED',
      instructorId: people.teacher.id,
      sections: { create: { title: 'Module 1', position: 0, lectures: { create: { title: 'Loops', type: 'ARTICLE', position: 0, sourceKey: `${SLUG}/${PAGE}` } } } },
    },
  });
  ids.course = course.id;
  for (const key of ['ann', 'bob', 'cat']) await prisma.enrollment.create({ data: { userId: people[key].id, courseId: course.id } });
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await prisma.auditLog.deleteMany({ where: { createdAt: { gte: started }, targetType: { in: ['Review', 'Question', 'Answer'] } } });
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-MOD-01', async () => {
  await ok('ann', 'PUT', `${REVIEWS}/mine`, { rating: 1, body: 'Buy cheap followers at spam.example!' });
  await ok('bob', 'PUT', `${REVIEWS}/mine`, { rating: 5, body: 'Clear and kind. Loved the loops page.' });
  ids.annReview = (await prisma.review.findFirstOrThrow({ where: { courseId: ids.course, userId: people.ann.id } })).id;
  const path = `${REVIEWS}/${ids.annReview}/report`;

  assert.equal((await call(null, 'POST', path, { reason: 'spam' })).status, 401, 'guests log in first');
  const own = await call('ann', 'POST', path, { reason: 'spam' });
  assert.deepEqual([own.status, own.body.code], [403, 'REPORT_OWN_POST']);
  const bad = await call('bob', 'POST', path, { reason: 'other', details: 'short' });
  assert.deepEqual([bad.status, bad.body.code, bad.body.field], [400, 'REPORT_INVALID', 'details']);
  // Anyone signed in may report a review they can see, enrolled or not.
  assert.deepEqual(await ok('out', 'POST', path, { reason: 'spam', details: 'An advert for followers.' }), { reported: true });
  await ok('bob', 'POST', path, { reason: 'spam' });
  await ok('cat', 'POST', path, { reason: 'inappropriate' });
  const again = await call('bob', 'POST', path, { reason: 'abuse' });
  assert.deepEqual([again.status, again.body.code], [409, 'ALREADY_REPORTED']);
  assert.equal((await call('bob', 'POST', `${REVIEWS}/nope/report`, { reason: 'spam' })).body.code, 'POST_NOT_FOUND');
  const rows = await reportsOf(ids.annReview);
  assert.deepEqual(rows.map((r) => [r.targetType, r.reason, r.status]), [['review', 'spam', 'OPEN'], ['review', 'spam', 'OPEN'], ['review', 'inappropriate', 'OPEN']]);
  assert.equal(rows[0].details, 'An advert for followers.');
  // Nothing is hidden until a moderator acts.
  const list = (await api('GET', REVIEWS)).body;
  assert.ok(list.reviews.some((r) => r.id === ids.annReview));
});

tc('API-MOD-02', async () => {
  const q = await ok('bob', 'POST', `${QA}/questions`, { pageId: PAGE, title: 'Is this course any good at all?', body: 'Asking for everyone.' });
  ids.question = q.id;
  const ans = await ok('cat', 'POST', `${QA}/questions/${q.id}/answers`, { body: 'You are all idiots for asking.' });
  ids.answer = ans.answers.find((a) => a.body.startsWith('You are all')).id;
  await ok('ann', 'POST', `${QA}/questions/${q.id}/answers`, { body: 'Yes: try the first page.' });

  const qPath = `${QA}/questions/${ids.question}/report`;
  const aPath = `${QA}/answers/${ids.answer}/report`;
  assert.equal((await call('out', 'POST', aPath, { reason: 'abuse' })).body.code, 'NOT_ENROLLED', 'only those who take part');
  assert.equal((await call('mod', 'POST', aPath, { reason: 'abuse' })).body.code, 'NOT_ENROLLED', 'moderators act instead of reporting');
  assert.equal((await call('cat', 'POST', aPath, { reason: 'abuse' })).body.code, 'REPORT_OWN_POST');
  await ok('ann', 'POST', aPath, { reason: 'abuse', details: 'Insults the asker.' });
  await ok('teacher', 'POST', aPath, { reason: 'abuse' });
  await ok('ann', 'POST', qPath, { reason: 'off-topic' });
  assert.equal((await call('ann', 'POST', aPath, { reason: 'abuse' })).body.code, 'ALREADY_REPORTED');
  assert.equal((await call('ann', 'POST', `${QA}/answers/nope/report`, { reason: 'abuse' })).status, 404);
  assert.deepEqual((await reportsOf(ids.answer)).map((r) => [r.targetType, r.reason]), [['answer', 'abuse'], ['answer', 'abuse']]);
});

tc('API-MOD-03', async () => {
  for (const who of ['ann', 'support', 'finance']) assert.equal((await call(who, 'GET', '/admin/moderation')).status, 403, who);
  assert.equal((await act('support', 'review', ids.annReview, { action: 'dismiss' })).status, 403);
  await ok('super', 'GET', '/admin/moderation');
  const q = await ok('mod', 'GET', '/admin/moderation');
  const mine = q.open.filter((i) => i.course.slug === SLUG);
  // Most reported first: the review (3), the answer (2), the question (1).
  assert.deepEqual(mine.map((i) => [i.type, i.reports.total]), [['review', 3], ['answer', 2], ['question', 1]]);
  const review = mine[0];
  assert.deepEqual([review.author.name, review.rating, review.body, review.link], ['Ann Reviewer', 1, 'Buy cheap followers at spam.example!', `/courses/${SLUG}#reviews`]);
  assert.deepEqual(review.reports.byReason, [{ reason: 'spam', count: 2 }, { reason: 'inappropriate', count: 1 }]);
  assert.ok(review.reports.latest.some((r) => r.details === 'An advert for followers.'));
  const answer = mine[1];
  assert.deepEqual([answer.title, answer.link], ['Is this course any good at all?', `/learn/${SLUG}?page=${PAGE}&question=${ids.question}`]);
  assert.ok(q.counts.open >= 3);
  // Reporters are never named (Bob is named only as the question's author).
  const text = JSON.stringify(mine);
  for (const who of ['out', 'bob', 'cat', 'ann', 'teacher']) assert.ok(!text.includes(people[who].email), who);
  assert.ok(!text.includes('TB Mod Teacher'), 'the instructor reported the answer');
});

tc('API-MOD-04', async () => {
  const rating = async () => (await prisma.course.findUniqueOrThrow({ where: { id: ids.course } })).ratingCount;
  assert.equal(await rating(), 2);
  const noReason = await act('mod', 'review', ids.annReview, { action: 'hide' });
  assert.deepEqual([noReason.status, noReason.body.field], [400, 'reason']);

  const q = (await act('mod', 'review', ids.annReview, { action: 'hide', reason: 'spam', note: 'Reviews are for the course.' })).body;
  assert.equal(findItem(q, 'open', ids.annReview), undefined);
  assert.equal(findItem(q, 'hidden', ids.annReview).hiddenReason, 'spam');
  assert.equal(findItem(q, 'hidden', ids.annReview).reports.total, 3, 'the reports that led to it');
  assert.equal(await rating(), 1, 'a hidden review doesn’t count in the rating');
  assert.ok(!(await api('GET', REVIEWS)).body.reviews.some((r) => r.id === ids.annReview));
  const annView = await ok('ann', 'GET', REVIEWS);
  assert.deepEqual(annView.mine.hidden, { reason: 'spam' }, 'its author still sees it, and why');
  assert.ok((await reportsOf(ids.annReview)).every((r) => r.status === 'ACTIONED' && r.resolvedAt));
  assert.equal((await call('cat', 'POST', `${REVIEWS}/${ids.annReview}/report`, { reason: 'spam' })).status, 404, 'hidden: nothing to report');
  assert.equal((await act('mod', 'review', ids.annReview, { action: 'hide', reason: 'spam' })).status, 409);

  const note = await prisma.notification.findFirstOrThrow({ where: { userId: people.ann.id, type: 'content.hide' } });
  assert.equal(note.title, `A moderator hid your review of “${TITLE}”`);
  assert.match(note.body, /found to be spam or advertising\.\n\nReviews are for the course\./);
  const [mail] = await waitForMail(people.ann.email, { subject: 'A moderator hid your post on Qademy' });
  assert.match(mail.text, /found to be spam or advertising/);
  assert.match(mail.text, /From the moderator: Reviews are for the course\./);

  // Restore it: visible again, counted again, and its author is told.
  const restored = (await act('super', 'review', ids.annReview, { action: 'restore' })).body;
  assert.equal(findItem(restored, 'hidden', ids.annReview), undefined);
  assert.equal(await rating(), 2);
  assert.equal((await ok('ann', 'GET', REVIEWS)).mine.hidden, null);
  await waitForMail(people.ann.email, { subject: 'Your post on Qademy is visible again' });

  // Keep the question: its report is dismissed and it stays up.
  const kept = (await act('mod', 'question', ids.question, { action: 'dismiss' })).body;
  assert.equal(findItem(kept, 'open', ids.question), undefined);
  assert.equal((await reportsOf(ids.question))[0].status, 'DISMISSED');
  assert.equal((await act('mod', 'question', ids.question, { action: 'dismiss' })).body.code, 'MODERATION_INVALID', 'no open reports left');
  assert.equal((await ok('ann', 'GET', `${QA}/questions/${ids.question}`)).id, ids.question);
  assert.equal(await prisma.notification.count({ where: { userId: people.bob.id, type: { startsWith: 'content.' } } }), 0, 'nothing to tell when it is kept');

  const log = await prisma.auditLog.findMany({ where: { createdAt: { gte: started }, targetId: { in: [ids.annReview, ids.question] } }, orderBy: { createdAt: 'asc' } });
  assert.deepEqual(log.map((l) => [l.action, l.targetType]), [['content.hide', 'Review'], ['content.restore', 'Review'], ['reports.dismiss', 'Question']]);
  assert.deepEqual(log[0].after, { hidden: true, reason: 'spam', note: 'Reviews are for the course.', reports: 3 });
});

tc('API-MOD-05', async () => {
  // Remove the abusive answer for good.
  const q = (await act('mod', 'answer', ids.answer, { action: 'remove', reason: 'abuse' })).body;
  assert.equal(findItem(q, 'open', ids.answer), undefined);
  assert.equal(await prisma.answer.count({ where: { id: ids.answer } }), 0);
  assert.ok((await reportsOf(ids.answer)).every((r) => r.status === 'ACTIONED'));
  const question = await ok('bob', 'GET', `${QA}/questions/${ids.question}`);
  assert.deepEqual(question.answers.map((a) => a.body), ['Yes: try the first page.']);
  const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'content.remove', targetId: ids.answer } });
  assert.equal(log.before.body, 'You are all idiots for asking.', 'the audit log keeps what it said');
  assert.equal(log.before.author, 'Cat Learner');
  const [mail] = await waitForMail(people.cat.email, { subject: 'A moderator removed your post on Qademy' });
  assert.match(mail.text, /removed your answer to “Is this course any good at all\?”.*found to be harassment or hate/s);
  assert.equal((await act('mod', 'answer', ids.answer, { action: 'remove', reason: 'abuse' })).status, 404);

  // Hide the question, then remove it: its answers go with it, and their open reports close.
  const other = await ok('cat', 'POST', `${QA}/questions/${ids.question}/answers`, { body: 'Another reply to report.' });
  const otherId = other.answers.find((a) => a.body === 'Another reply to report.').id;
  await ok('ann', 'POST', `${QA}/answers/${otherId}/report`, { reason: 'spam' });
  await ok('mod', 'POST', `/admin/moderation/question/${ids.question}`, { action: 'hide', reason: 'off-topic' });
  assert.equal((await call('ann', 'GET', `${QA}/questions/${ids.question}`)).status, 404, 'hidden from the course');
  // An open report on an answer of a hidden question leaves the open list.
  const board = await ok('mod', 'GET', '/admin/moderation');
  assert.equal(findItem(board, 'open', otherId), undefined);
  await ok('mod', 'POST', `/admin/moderation/question/${ids.question}`, { action: 'remove', reason: 'off-topic' });
  assert.equal(await prisma.question.count({ where: { id: ids.question } }), 0);
  assert.equal(await prisma.answer.count({ where: { questionId: ids.question } }), 0);
  assert.notEqual((await reportsOf(otherId))[0].status, 'OPEN');
  assert.equal((await act('mod', 'review', 'nope', { action: 'restore' })).status, 404);
  assert.equal((await act('mod', 'lesson', ids.annReview, { action: 'restore' })).status, 404);
});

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
  return j;
}

tc('UI-102', async () => {
  await prisma.report.deleteMany({ where: { targetId: ids.annReview } });
  await run('UI-102', { session: s.out }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go(`/courses/${SLUG}#reviews`);
    const reviews = main.getByRole('list', { name: 'Reviews from learners' });
    const item = reviews.getByRole('listitem').filter({ hasText: 'Buy cheap followers' });
    await item.waitFor();
    await item.getByRole('button', { name: 'Report this review by Ann R.' }).click();
    const form = item.getByRole('form', { name: 'Report this review by Ann R.' });
    await form.getByRole('button', { name: 'Send report' }).click();
    await form.getByText('Choose why you are reporting it.').waitFor();
    await settle(p);
    await j.step('A learner opens Report on a review: a reason is needed');

    await form.getByRole('radio', { name: 'Spam or advertising' }).check();
    await form.getByLabel('Details').fill('It advertises followers, not the course.');
    await form.getByRole('button', { name: 'Send report' }).click();
    await item.getByText('Reported. Thanks: a moderator will look at it.').waitFor();
    await j.step('The report is sent; a moderator will look at it');
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
  });
  assert.deepEqual((await reportsOf(ids.annReview)).map((r) => [r.reason, r.details]), [['spam', 'It advertises followers, not the course.']]);
});

tc('UI-103', async () => {
  const first = await run('UI-103', { session: s.mod }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/admin');
    await main.getByRole('link', { name: /^Reported content/ }).click();
    await main.getByRole('heading', { name: 'Reported content', level: 1 }).waitFor();
    const card = main.getByRole('article').filter({ hasText: 'Buy cheap followers' });
    await card.getByText('1 report: Spam or advertising').waitFor();
    await card.getByText('“It advertises followers, not the course.”').waitFor();
    await settle(p);
    let found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('A moderator opens Reported content: the review, its report and the details');

    await card.getByRole('button', { name: 'Hide the review by Ann Reviewer' }).click();
    await card.getByLabel('Reason the author is told').selectOption('spam');
    await card.getByLabel('Note to the author').fill('Please review the course itself.');
    await card.scrollIntoViewIfNeeded();
    await j.step('Hide: the reason and a note for the author');
    await card.getByRole('button', { name: 'Hide review' }).click();
    await main.getByText('The review by Ann Reviewer is hidden. Its author has been told why.').waitFor();
    await main.getByRole('tab', { name: /^Hidden/ }).click();
    await main.getByRole('article').filter({ hasText: 'Buy cheap followers' }).getByRole('button', { name: 'Restore the review by Ann Reviewer' }).waitFor();
    await settle(p);
    found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('The review is hidden, and listed under Hidden with Restore');
  });
  await run('UI-103', { session: s.ann, joins: first }, async (j) => {
    const { page: p } = j;
    await j.go(`/courses/${SLUG}#reviews`);
    await p.getByText('A moderator hid your review: it was found to be spam or advertising.').waitFor();
    await settle(p);
    await j.step('Its author sees it was hidden, and why');
  });
});
