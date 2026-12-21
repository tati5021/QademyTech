/**
 * Instructors' public replies to reviews (FR-INS-014): the course's instructor replies under a review, on the course page
 * or in Instructor › Reviews, changes or deletes it; the reviewer is told of a new reply; anyone signed in can report a
 * reply, and moderators hide, restore or remove it (FR-COM-006, FR-ADM-005) (API-RPL-01 to API-RPL-04, UI-108, UI-109).
 *
 * Two free published courses (tb-rpl-course, tb-rpl-other) are made directly in the database, with their own instructors,
 * throwaway learners and reviews; everything is deleted afterwards.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, login, prisma, waitForMail } from './helpers.mjs';

const started = new Date();
const SLUG = 'tb-rpl-course';
const OTHER = 'tb-rpl-other';
const TITLE = 'TB Reply Course';
const REVIEWS = `/catalog/courses/${SLUG}/reviews`;
const s = {};
const people = {};
const ids = {};

const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const reply = (who, id, body) => call(who, 'PUT', `${REVIEWS}/${id}/reply`, { body });
/** A review as `who` sees it on the course page (or `mine`, for its author). */
const seen = async (who, id) => {
  const list = await ok(who, 'GET', REVIEWS);
  return list.mine?.id === id ? list.mine : list.reviews.find((r) => r.id === id);
};

const removeAll = async () => {
  const courses = await prisma.course.findMany({ where: { slug: { in: [SLUG, OTHER] } }, select: { id: true } });
  const cid = courses.map((c) => c.id);
  const reviews = (await prisma.review.findMany({ where: { courseId: { in: cid } }, select: { id: true } })).map((r) => r.id);
  await prisma.report.deleteMany({ where: { targetId: { in: reviews } } });
  await prisma.review.deleteMany({ where: { courseId: { in: cid } } });
  await prisma.enrollment.deleteMany({ where: { courseId: { in: cid } } });
  await prisma.course.deleteMany({ where: { id: { in: cid } } });
  await prisma.notification.deleteMany({ where: { title: { contains: TITLE } } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  s.mod = (await login(TEST_MODERATOR.email, TEST_MODERATOR.password)).session.value;
  for (const key of ['teacher', 'other', 'ann', 'bob', 'cat']) {
    const a = await createAccount(`rpl-${key}`);
    s[key] = a.session;
    people[key] = { id: a.user.id, email: a.email };
  }
  for (const [key, name] of [['teacher', 'TB Reply Teacher'], ['other', 'TB Other Teacher']])
    await prisma.user.update({ where: { id: people[key].id }, data: { name, roles: ['LEARNER', 'INSTRUCTOR'], instructorProfile: { create: { termsAcceptedAt: new Date(), termsVersion: 'test' } } } });
  for (const [key, name] of [['ann', 'Ann Reviewer'], ['bob', 'Bob Learner'], ['cat', 'Cat Learner']]) await prisma.user.update({ where: { id: people[key].id }, data: { name } });
  const course = await prisma.course.create({ data: { slug: SLUG, title: TITLE, priceMinor: 0, status: 'PUBLISHED', instructorId: people.teacher.id } });
  const other = await prisma.course.create({ data: { slug: OTHER, title: 'TB Reply Other', priceMinor: 0, status: 'PUBLISHED', instructorId: people.other.id } });
  ids.course = course.id;
  const minutesAgo = (m) => new Date(Date.now() - m * 60_000);
  for (const [key, rating, body, ago] of [['ann', 2, 'The loops chapter was too short and confusing.', 30], ['bob', 5, 'Great course, clear examples.', 20], ['cat', 4, null, 10]]) {
    await prisma.enrollment.create({ data: { userId: people[key].id, courseId: course.id } });
    ids[key] = (await prisma.review.create({ data: { userId: people[key].id, courseId: course.id, rating, body, createdAt: minutesAgo(ago) }, select: { id: true } })).id;
  }
  await prisma.enrollment.create({ data: { userId: people.ann.id, courseId: other.id } });
  ids.otherReview = (await prisma.review.create({ data: { userId: people.ann.id, courseId: other.id, rating: 3, body: 'Fine.' }, select: { id: true } })).id;
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await prisma.auditLog.deleteMany({ where: { createdAt: { gte: started }, targetType: 'ReviewReply' } });
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-RPL-01', async () => {
  // Only the course's own instructor replies, to a visible review, with some text.
  assert.equal((await reply(null, ids.ann, 'Hello')).status, 401);
  assert.equal((await reply('bob', ids.ann, 'Hello')).body.code, 'NOT_YOUR_COURSE');
  assert.equal((await reply('other', ids.ann, 'Hello')).body.code, 'NOT_YOUR_COURSE');
  assert.equal((await reply('teacher', ids.otherReview, 'Hello')).body.code, 'NO_REVIEW', 'a review of another course');
  assert.equal((await reply('teacher', ids.ann, '   ')).body.code, 'REPLY_INVALID');
  assert.equal((await reply('teacher', ids.ann, 'x'.repeat(2001))).body.code, 'REPLY_INVALID');
  assert.equal((await call('teacher', 'DELETE', `${REVIEWS}/${ids.ann}/reply`)).body.code, 'NO_REPLY');
  // The course page says who may reply.
  assert.equal((await ok('teacher', 'GET', REVIEWS)).canReply, true);
  assert.equal((await ok('bob', 'GET', REVIEWS)).canReply, false);
  assert.equal((await ok(null, 'GET', REVIEWS)).canReply, false);
  assert.equal((await ok(null, 'GET', REVIEWS)).reviews.every((r) => r.reply === null), true);
});

tc('API-RPL-02', async () => {
  // A reply shows under the review for everyone, with the instructor's name; the reviewer is told.
  const after = await ok('teacher', 'PUT', `${REVIEWS}/${ids.ann}/reply`, { body: '  Thanks, Ann. I have added a longer loops chapter with three new exercises.  ' });
  const r = after.reviews.find((x) => x.id === ids.ann);
  assert.equal(r.reply.body, 'Thanks, Ann. I have added a longer loops chapter with three new exercises.');
  assert.deepEqual([r.reply.author, r.reply.editedAt, r.reply.hidden], [{ name: 'TB Reply Teacher' }, null, null]);
  const guest = (await ok(null, 'GET', REVIEWS)).reviews.find((x) => x.id === ids.ann);
  assert.deepEqual(Object.keys(guest.reply).sort(), ['author', 'body', 'createdAt', 'editedAt'], 'others are not shown moderation details');
  assert.equal((await seen('ann', ids.ann)).reply.body, r.reply.body, 'Ann sees it under her own review');
  const [note] = await prisma.notification.findMany({ where: { userId: people.ann.id, type: 'review.reply' } });
  assert.deepEqual([note.title, note.link], [`TB Reply Teacher replied to your review of “${TITLE}”`, `/courses/${SLUG}#review-${ids.ann}`]);
  const [mail] = await waitForMail(people.ann.email, { subject: `TB Reply Teacher replied to your review of “${TITLE}”` });
  assert.match(mail.text, /longer loops chapter/);
  assert.match(mail.text, /\/unsubscribe\?token=/);

  // Changing it marks it edited and tells nobody again; the same text changes nothing.
  await ok('teacher', 'PUT', `${REVIEWS}/${ids.ann}/reply`, { body: 'Thanks, Ann. I have added a longer loops chapter with four new exercises.' });
  const edited = await seen('bob', ids.ann);
  assert.match(edited.reply.body, /four new exercises/);
  assert.ok(edited.reply.editedAt);
  assert.equal(await prisma.notification.count({ where: { userId: people.ann.id, type: 'review.reply' } }), 1);
  // Bob's reply, then deleted: gone for everyone.
  await ok('teacher', 'PUT', `${REVIEWS}/${ids.bob}/reply`, { body: 'Thank you, Bob!' });
  const gone = await ok('teacher', 'DELETE', `${REVIEWS}/${ids.bob}/reply`);
  assert.equal(gone.reviews.find((x) => x.id === ids.bob).reply, null);
  // Ann changes her review: the reply stays.
  await ok('ann', 'PUT', `${REVIEWS}/mine`, { rating: 3, body: 'Better now that the loops chapter is longer.' });
  assert.match((await seen('ann', ids.ann)).reply.body, /four new exercises/);
});

tc('API-RPL-03', async () => {
  // Instructor › Reviews: the reviews of their published courses, those without a reply first, then newest.
  assert.equal((await call('bob', 'GET', '/studio/reviews')).status, 403);
  const all = await ok('teacher', 'GET', '/studio/reviews');
  assert.deepEqual(all.reviews.map((r) => [r.author.name, !!r.reply]), [['Cat L.', false], ['Bob L.', false], ['Ann R.', true]]);
  assert.deepEqual(all.courses, [{ slug: SLUG, title: TITLE, reviews: 3, unreplied: 2 }]);
  assert.equal(all.unreplied, 2);
  assert.equal(all.reviews[0].course.slug, SLUG);
  assert.equal(all.nextCursor, null);
  // Another instructor sees only theirs; a course that isn't theirs shows nothing.
  assert.deepEqual((await ok('other', 'GET', '/studio/reviews')).reviews.map((r) => r.id), [ids.otherReview]);
  assert.deepEqual((await ok('other', 'GET', `/studio/reviews?course=${SLUG}`)).reviews, []);
  // A hidden review isn't listed.
  await prisma.review.update({ where: { id: ids.cat }, data: { hiddenAt: new Date(), hiddenReason: 'spam' } });
  assert.deepEqual((await ok('teacher', 'GET', `/studio/reviews?course=${SLUG}`)).reviews.map((r) => r.author.name), ['Bob L.', 'Ann R.']);
  assert.equal((await reply('teacher', ids.cat, 'Hello')).body.code, 'NO_REVIEW');
  await prisma.review.update({ where: { id: ids.cat }, data: { hiddenAt: null, hiddenReason: null } });
});

tc('API-RPL-04', async () => {
  const path = `${REVIEWS}/${ids.ann}/reply/report`;
  // Anyone signed in can report the reply, once; not its author.
  assert.equal((await call(null, 'POST', path, { reason: 'abuse' })).status, 401);
  assert.equal((await call('teacher', 'POST', path, { reason: 'abuse' })).body.code, 'REPORT_OWN_POST');
  await ok('bob', 'POST', path, { reason: 'abuse', details: 'It is rude to the learner.' });
  assert.equal((await call('bob', 'POST', path, { reason: 'abuse' })).body.code, 'ALREADY_REPORTED');
  await ok('ann', 'POST', path, { reason: 'inappropriate' });
  const q = await ok('mod', 'GET', '/admin/moderation');
  const item = q.open.find((i) => i.type === 'reply' && i.id === ids.ann);
  assert.deepEqual([item.title, item.author, item.reports.total, item.course.slug], ['Reply to Ann R.’s 3-star review', { name: 'TB Reply Teacher' }, 2, SLUG]);
  assert.match(item.body, /four new exercises/);

  // Hidden: others don't see it; the instructor sees it with why and can only delete it; the instructor is told.
  await ok('mod', 'POST', `/admin/moderation/reply/${ids.ann}`, { action: 'hide', reason: 'abuse', note: 'Please keep replies polite.' });
  assert.equal((await seen('bob', ids.ann)).reply, null);
  assert.equal((await seen('ann', ids.ann)).reply, null);
  assert.deepEqual((await seen('teacher', ids.ann)).reply.hidden, { reason: 'abuse' });
  assert.equal((await reply('teacher', ids.ann, 'Changed text')).body.code, 'REPLY_HIDDEN');
  assert.equal((await call('cat', 'POST', path, { reason: 'spam' })).body.code, 'POST_NOT_FOUND', 'a hidden reply cannot be reported');
  const told = await prisma.notification.findFirst({ where: { userId: people.teacher.id, type: 'content.hide' }, orderBy: { createdAt: 'desc' } });
  assert.equal(told.title, `A moderator hid your reply to a review of “${TITLE}”`);
  assert.ok((await ok('mod', 'GET', '/admin/moderation')).hidden.some((i) => i.type === 'reply' && i.id === ids.ann));
  assert.ok(await prisma.auditLog.findFirst({ where: { action: 'content.hide', targetType: 'ReviewReply', targetId: ids.ann } }));

  // Restored, then removed for good: the review stays, without the reply.
  await ok('mod', 'POST', `/admin/moderation/reply/${ids.ann}`, { action: 'restore' });
  assert.match((await seen('bob', ids.ann)).reply.body, /four new exercises/);
  await ok('cat', 'POST', path, { reason: 'spam' });
  await ok('mod', 'POST', `/admin/moderation/reply/${ids.ann}`, { action: 'remove', reason: 'abuse' });
  const after = await seen('bob', ids.ann);
  assert.deepEqual([after.rating, after.reply], [3, null]);
  // The instructor can write a new one, and those who reported the old one can report it.
  await ok('teacher', 'PUT', `${REVIEWS}/${ids.ann}/reply`, { body: 'Sorry, Ann. Thank you for the feedback on loops.' });
  await ok('bob', 'POST', path, { reason: 'off-topic' });
  // The data download has the replies the instructor wrote.
  const data = await ok('teacher', 'GET', '/account/export');
  assert.deepEqual(data.community.repliesToReviews.map((r) => [r.course, r.reply]), [[SLUG, 'Sorry, Ann. Thank you for the feedback on loops.']]);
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
}

tc('UI-108', async () => {
  await run('UI-108', { session: s.teacher }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/instructor');
    await main.getByRole('link', { name: 'Reviews', exact: true }).click();
    await main.getByRole('heading', { name: 'Reviews', level: 1 }).waitFor();
    await main.getByText('2 reviews without a reply.').waitFor();
    await settle(p);
    await j.step('Instructor › Reviews: those without a reply first');

    const bob = main.getByRole('article').filter({ hasText: 'Great course, clear examples.' });
    await bob.getByRole('button', { name: 'Reply to Bob L.’s review' }).click();
    await bob.getByRole('button', { name: 'Post reply' }).click();
    await bob.getByText('Write your reply.').waitFor();
    await bob.getByLabel('Your reply').fill('Thank you, Bob! A new chapter on functions is coming next month.');
    await settle(p);
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('Reply to Bob: an empty reply is refused, then write it');

    await bob.getByRole('button', { name: 'Post reply' }).click();
    await main.getByText('1 review without a reply.').waitFor();
    await main.getByRole('group', { name: 'Reply from the instructor to Bob L.' }).getByText('A new chapter on functions is coming next month.').waitFor();
    await settle(p);
    await j.step('Posted: the reply shows under the review and the count drops');
  });
});

tc('UI-109', async () => {
  await run('UI-109', { session: s.bob }, async (j) => {
    const { page: p } = j;
    await j.go(`/courses/${SLUG}#review-${ids.ann}`);
    const ann = p.getByRole('listitem').filter({ has: p.getByText('Sorry, Ann. Thank you for the feedback on loops.') });
    const group = ann.getByRole('group', { name: 'Reply from the instructor to Ann R.' });
    await group.waitFor();
    await group.getByText('TB Reply Teacher', { exact: false }).waitFor();
    await ann.scrollIntoViewIfNeeded();
    await settle(p);
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('A learner sees the instructor’s reply under a review, with the instructor’s name');

    await group.getByRole('button', { name: 'Report this instructor’s reply' }).click();
    await group.getByRole('radio', { name: 'Off-topic or not about the course' }).waitFor();
    await settle(p);
    await j.step('Report opens the form to report the reply');
  });
});
