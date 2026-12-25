/**
 * Many learners at once (NFR-009): API-LOD-01 to API-LOD-03. These check that the lighter ways of saving progress keep
 * what the old ones did. How many learners the servers carry is measured with tests/tools/load.mjs on a copy of the database.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { tc } from '../scripts/tc.mjs';
import { api, assertStackUp, cleanUp, createAccount, makeFree, prisma } from './helpers.mjs';

const COURSE = 'c-essentials-1';
let restorePrices;
let lectures;
let course;

before(async () => {
  await assertStackUp();
  restorePrices = await makeFree([COURSE]);
  course = await prisma.course.findUniqueOrThrow({ where: { slug: COURSE }, select: { id: true } });
  lectures = (await prisma.lecture.findMany({ where: { section: { courseId: course.id }, type: 'ARTICLE' }, orderBy: [{ section: { position: 'asc' } }, { position: 'asc' }], select: { id: true, sourceKey: true } })).map((l) => ({ id: l.id, pageId: l.sourceKey.slice(COURSE.length + 1) }));
});
after(async () => {
  await restorePrices?.();
  await cleanUp();
  await prisma.$disconnect();
});
const learner = async (name) => {
  const who = await createAccount(name);
  assert.equal((await api('POST', '/learning/enrollments', { session: who.session, body: { slug: COURSE } })).status, 200);
  return who;
};
const open = (who, page, what = 'progress', extra = {}) => api('POST', `/learning/player/${COURSE}/${what}`, { session: who.session, body: { pageId: page.pageId, ...extra } });

tc('API-LOD-01', async () => {
  const who = await learner('lod-same');
  const [first] = lectures;
  // A video was being watched on the page: its parts are dropped once the page is complete.
  await prisma.lectureProgress.create({ data: { userId: who.user.id, lectureId: first.id, positionSeconds: 42, watched: { video: 'v', parts: [[0, 5]] } } });
  const replies = await Promise.all(Array.from({ length: 20 }, () => open(who, first)));
  assert.ok(replies.every((r) => r.status === 200 && r.body.pageCompleted), JSON.stringify(replies.find((r) => r.status !== 200)?.body));
  const rows = await prisma.lectureProgress.findMany({ where: { userId: who.user.id } });
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].positionSeconds, rows[0].watched], [42, null]);
  assert.ok(Math.abs(rows[0].completedAt - Date.now()) < 60_000, 'the time is kept in UTC');
  const firstTime = rows[0].completedAt.getTime();
  await open(who, first);
  const again = await prisma.lectureProgress.findFirstOrThrow({ where: { userId: who.user.id } });
  assert.equal(again.completedAt.getTime(), firstTime, 'the first completion keeps its date');
  assert.ok(again.updatedAt.getTime() >= firstTime);
  // One badge for the first page, and one notification of it.
  assert.equal(await prisma.learnerBadge.count({ where: { userId: who.user.id, key: 'first-page' } }), await prisma.learnerBadge.count({ where: { userId: who.user.id } }));
  assert.equal(await prisma.notification.count({ where: { userId: who.user.id, type: 'badge.earned' } }), 1);
  // A position without parts played leaves the page complete.
  const position = await open(who, first, 'position', { seconds: 60 });
  assert.deepEqual([position.status, position.body.pageCompleted], [200, true]);
});

tc('API-LOD-02', async () => {
  const people = await Promise.all(Array.from({ length: 8 }, (_, i) => learner(`lod-${i}`)));
  const total = await prisma.lecture.count({ where: { section: { courseId: course.id } } });
  const opened = lectures.slice(0, 10);
  const replies = await Promise.all(people.flatMap((who) => opened.map((p) => open(who, p))));
  assert.ok(replies.every((r) => r.status === 200));
  for (const who of people) {
    const { body } = await open(who, opened[0]);
    assert.equal(body.progressPct, Math.round((100 * opened.length) / total));
    const state = (await api('GET', `/learning/courses/${COURSE}/state`, { session: who.session })).body;
    assert.deepEqual([...state.completedPageIds].sort(), opened.map((p) => p.pageId).sort());
    assert.equal(state.progressPct, body.progressPct);
    // The badges given while learning are those the Achievements page counts.
    const held = (await prisma.learnerBadge.findMany({ where: { userId: who.user.id }, select: { key: true } })).map((b) => b.key).sort();
    const view = (await api('GET', '/learning/achievements', { session: who.session })).body;
    assert.deepEqual(view.badges.filter((b) => b.earnedAt).map((b) => b.key).sort(), held);
    assert.ok(held.length > 0);
  }
});

tc('API-LOD-03', async () => {
  // What every visit looks up by must have an index, or it slows down as learners are added.
  const rows = await prisma.$queryRaw`SELECT tablename AS "table", indexdef AS "def" FROM pg_indexes WHERE schemaname = 'public'`;
  const led = (table, column) => rows.some((r) => r.table === table && new RegExp(`\\("?${column}"?[,)]`).test(r.def));
  for (const [table, ...columns] of [
    ['Session', 'refreshTokenHash', 'userId'], ['Enrollment', 'userId', 'courseId'], ['LectureProgress', 'userId', 'lectureId'], ['Lecture', 'sectionId', 'sourceKey'],
    ['Section', 'courseId'], ['QuizAttempt', 'userId', 'quizId'], ['LearnerActivity', 'userId', 'courseId'], ['Notification', 'userId'], ['Answer', 'userId', 'questionId'],
    ['Order', 'userId'], ['OrderItem', 'orderId', 'courseId'], ['Submission', 'userId'], ['SubmissionFile', 'submissionId'], ['Refund', 'orderId'],
  ]) for (const column of columns) assert.ok(led(table, column), `${table}.${column} has no index`);
});
