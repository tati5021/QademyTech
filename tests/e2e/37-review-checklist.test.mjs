/**
 * The quality checklist for submitted courses (FR-ADM-004): approving needs every point OK, sending back says what to
 * change, and progress is kept (API-ADM-14 to API-ADM-17, UI-77, UI-78).
 *
 * Uses the seeded test instructor and moderator. Courses and categories are named TB Chk… / tb-chk… and are removed
 * afterwards.
 */
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR, TEST_MODERATOR } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { ALL_OK, api, assertStackUp, cleanUp, login, prisma } from './helpers.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const NO_DIR = 'COURSES_DIR is not set, so a course cannot be published';
const rid = () => Math.random().toString(36).slice(2, 14).padEnd(12, 'f');
const POINTS = Object.keys(ALL_OK).length;

const s = {};
const users = {};
let sub;
const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[0]} ${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const review = (id, action) => `/admin/review/drafts/${id}/${action}`;
const read = (who, id) => ok(who, 'GET', `/studio/drafts/${id}`);
const submit = (id) => ok('teacher', 'POST', `/studio/drafts/${id}/submit`);

/** A one-page course (with a code page when asked), submitted for review. */
async function submitted(slug, title, { code = false } = {}) {
  const { id } = await ok('teacher', 'POST', '/studio/drafts', { title });
  const details = {
    slug, title, subtitle: 'A course for the checklist.', description: 'A course made by the tests, to be reviewed against the checklist.',
    level: 'BEGINNER', outcomes: ['Pass a review'], requirements: [], priceMinor: 0, codeLanguage: code ? 'PYTHON' : 'NONE', previewPages: 1, categoryId: sub.id,
  };
  const pages = [{ id: rid(), title: 'Welcome', kind: 'text', markdown: 'Hello.' }, ...(code ? [{ id: rid(), title: 'Try it', kind: 'code', markdown: 'Run it.', code: 'print(1)' }] : [])];
  await ok('teacher', 'PUT', `/studio/drafts/${id}`, { details, content: { modules: [{ id: rid(), title: 'Basics', lessons: [{ id: rid(), title: 'Start', pages }] }] } });
  await submit(id);
  return id;
}

async function removeTestData() {
  const where = { slug: { startsWith: 'tb-chk' } };
  const drafts = (await prisma.courseDraft.findMany({ where, select: { id: true } })).map((d) => d.id);
  const courses = (await prisma.course.findMany({ where, select: { id: true } })).map((c) => c.id);
  const categories = (await prisma.category.findMany({ where, select: { id: true } })).map((c) => c.id);
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [...courses, ...drafts, ...categories] } } });
  await prisma.courseDraft.deleteMany({ where: { id: { in: drafts } } });
  await prisma.course.deleteMany({ where: { id: { in: courses } } });
  await prisma.notification.deleteMany({ where: { title: { contains: 'TB Chk' }, user: { email: TEST_INSTRUCTOR.email } } });
  await prisma.category.deleteMany({ where: { ...where, parentId: { not: null } } });
  await prisma.category.deleteMany({ where });
  if (COURSES_DIR) rmSync(join(COURSES_DIR, 'tb-chk'), { recursive: true, force: true });
}

before(async () => {
  await assertStackUp();
  await removeTestData();
  for (const [who, account] of [['teacher', TEST_INSTRUCTOR], ['mod', TEST_MODERATOR]]) {
    const res = await login(account.email, account.password);
    assert.equal(res.status, 200, `log in as ${account.email}`);
    s[who] = res.session.value;
    users[who] = res.body.user;
  }
  const top = (await ok('mod', 'POST', '/admin/categories', { name: 'Tb Chk' })).find((c) => c.slug === 'tb-chk');
  sub = (await ok('mod', 'POST', '/admin/categories', { name: 'Tb Chk Sub', parentId: top.id })).find((c) => c.id === top.id).children[0];
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeTestData();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-ADM-14', async (t) => {
  const id = await submitted('tb-chk-approve', 'TB Chk Approve', { code: true });
  const approve = (checklist) => call('mod', 'POST', review(id, 'approve'), { categoryId: sub.id, ...(checklist ? { checklist } : {}) });
  const { practice, ...rest } = ALL_OK;
  assert.ok(practice);
  for (const [name, checklist, message] of [
    ['none', undefined, /9 of 9 points are not checked/],
    ['one left', rest, /1 of 9 points is not checked/],
    ['needs changes', { ...ALL_OK, rights: { result: 'fix', note: 'Name the source of page 1.' } }, /“Original work” needs changes/],
  ]) {
    const res = await approve(checklist);
    assert.deepEqual([res.status, res.body.code], [400, 'CHECKLIST'], name);
    assert.match(res.body.message, message);
  }
  for (const bad of [{ nope: { result: 'ok' } }, { rights: { result: 'maybe' } }, { rights: 'ok' }]) {
    const res = await approve(bad);
    assert.deepEqual([res.status, res.body.code], [400, 'BAD_CHECKLIST'], JSON.stringify(bad));
  }
  assert.equal((await approve('ok')).status, 400);
  assert.equal((await read('mod', id)).status, 'IN_REVIEW', 'nothing was published');
  if (!COURSES_DIR) return t.skip(NO_DIR);

  const done = await approve(ALL_OK);
  assert.equal(done.status, 200, JSON.stringify(done.body));
  assert.deepEqual(done.body.reviewChecklist, ALL_OK, 'kept with the course');
  const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'course.approve', actorId: users.mod.id }, orderBy: { createdAt: 'desc' } });
  assert.equal(audit.after.draftId, id);
  assert.deepEqual(audit.after.checklist, Object.fromEntries(Object.keys(ALL_OK).map((k) => [k, 'ok'])));

  // A course of reading pages has no code, labs or quizzes to check.
  const plain = await submitted('tb-chk-plain', 'TB Chk Plain');
  const res = await call('mod', 'POST', review(plain, 'approve'), { categoryId: sub.id, checklist: rest });
  assert.equal(res.status, 200, JSON.stringify(res.body));
});

tc('API-ADM-15', async () => {
  const id = await submitted('tb-chk-reject', 'TB Chk Reject');
  const reject = (body) => call('mod', 'POST', review(id, 'reject'), body);
  for (const body of [{}, { note: 'short' }, { checklist: { media: { result: 'fix' } } }, { checklist: { media: { result: 'fix', note: 'Louder' } }, note: 'A long enough note.' }]) {
    const res = await reject(body);
    assert.deepEqual([res.status, res.body.code], [400, 'NO_REASON'], JSON.stringify(body));
  }
  const checklist = { details: { result: 'ok' }, content: { result: 'fix', note: 'Lesson 1 leaves out the second outcome.' }, rights: { result: 'fix', note: 'Say where the picture is from.' } };
  const back = await reject({ checklist, note: 'Nearly there.' });
  assert.equal(back.status, 200, JSON.stringify(back.body));
  const reason = 'Nearly there.\n\nAccurate and complete: Lesson 1 leaves out the second outcome.\n\nOriginal work: Say where the picture is from.';
  const seen = await read('teacher', id);
  assert.deepEqual([seen.status, seen.reviewNote, seen.reviewChecklist], ['REJECTED', reason, checklist]);
  const note = await prisma.notification.findFirstOrThrow({ where: { title: '“TB Chk Reject” needs changes' } });
  assert.equal(note.body, reason);
  const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'course.reject', targetId: id } });
  assert.deepEqual(audit.after, { note: reason, checklist: { details: 'ok', content: 'fix', rights: 'fix' } });

  // Points alone are a reason; so is a note alone (as before).
  const other = await submitted('tb-chk-points', 'TB Chk Points');
  assert.equal((await ok('mod', 'POST', review(other, 'reject'), { checklist: { media: { result: 'fix', note: 'The video has no sound.' } } })).reviewNote, 'Pictures, videos and files: The video has no sound.');
});

tc('API-ADM-16', async () => {
  const id = await submitted('tb-chk-progress', 'TB Chk Progress');
  const save = (who, checklist, more = {}) => call(who, 'PUT', review(id, 'checklist'), { checklist, ...more });
  const part = { details: { result: 'ok' }, media: { result: 'fix', note: 'The video has no sound.' } };
  assert.equal((await save('mod', part)).status, 200);
  assert.deepEqual((await read('mod', id)).reviewChecklist, part, 'a reviewer goes on where they were');
  assert.deepEqual((await read('teacher', id)).reviewChecklist, {}, 'the instructor does not see a review in progress');
  assert.equal((await save('teacher', part)).status, 403);
  assert.equal((await save(null, part)).status, 401);
  assert.equal((await save('mod', { nope: {} })).status, 400);
  assert.equal((await call('mod', 'PUT', review('nosuchdraft000', 'checklist'), { checklist: {} })).status, 404);
  await ok('mod', 'PUT', review(id, 'checklist'), { checklist: { ...part, details: { result: 'ok', last: 'Made up by the browser.' } } });
  assert.deepEqual((await read('mod', id)).reviewChecklist, part, 'what was asked for last time comes from the server only');

  // Taken back and submitted again: half a review doesn't count.
  await ok('teacher', 'POST', `/studio/drafts/${id}/withdraw`);
  assert.equal((await save('mod', part)).status, 404);
  await submit(id);
  assert.deepEqual((await read('mod', id)).reviewChecklist, {});
  await ok('mod', 'POST', review(id, 'reject'), { note: 'Please add one more page.' });
  assert.equal((await save('mod', part)).status, 409, 'decided');
});

tc('API-ADM-17', async () => {
  const id = await submitted('tb-chk-again', 'TB Chk Again');
  const first = await read('mod', id);
  await ok('mod', 'POST', review(id, 'reject'), { checklist: { details: { result: 'ok' }, rights: { result: 'fix', note: 'Say where the picture is from.' } } });
  await submit(id);
  const second = await read('mod', id);
  assert.deepEqual(second.reviewChecklist, { rights: { last: 'Say where the picture is from.' } }, 'all to check again, with what was asked for');

  // A reviewer still looking at the first version can't decide on the second one unseen.
  for (const [method, action, body] of [['POST', 'approve', { categoryId: sub.id, checklist: ALL_OK }], ['POST', 'reject', { note: 'Please change one thing.' }], ['PUT', 'checklist', { checklist: ALL_OK }]]) {
    const res = await call('mod', method, review(id, action), { ...body, submittedAt: first.submittedAt });
    assert.deepEqual([res.status, res.body.code], [409, 'RESUBMITTED'], action);
  }
  // Settled this time: not brought up again after the next round.
  await ok('mod', 'POST', review(id, 'reject'), { submittedAt: second.submittedAt, checklist: { rights: { result: 'ok' }, media: { result: 'fix', note: 'The video has no sound.' } } });
  await submit(id);
  assert.deepEqual((await read('mod', id)).reviewChecklist, { media: { last: 'The video has no sound.' } });
});

/** Run a browser journey and always close it, also when a check fails. */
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

let uiDraft;

tc('UI-77', async (t) => {
  if (!COURSES_DIR) return t.skip(NO_DIR);
  uiDraft = await submitted('tb-chk-screens', 'TB Chk Screens', { code: true });
  await run('UI-77', { session: s.mod }, async (j) => {
    const { page: p } = j;
    const point = (name) => p.getByRole('group', { name });
    const mark = (name, how) => point(name).getByRole('radio', { name: how, exact: true }).check();
    const progress = (n) => p.getByText(`${n} of ${POINTS} checked`).waitFor();
    const approve = p.getByRole('button', { name: 'Approve and publish' });
    const saved = () => p.waitForResponse((r) => r.url().endsWith('/checklist') && r.request().method() === 'PUT' && r.ok());

    await j.go(`/admin/review/${uiDraft}`);
    await progress(0);
    assert.equal(await approve.isDisabled(), true);
    await p.getByText(`${POINTS} of ${POINTS} points are not checked yet`).waitFor();
    await p.getByRole('heading', { name: 'Decision' }).scrollIntoViewIfNeeded();
    await j.step('The decision starts with the quality checklist; Approve waits for it');

    await mark('Title and details', 'OK');
    await mark('Original work', 'Needs changes');
    await p.getByRole('button', { name: 'Send back with notes' }).click();
    await p.getByText('Say what to change for “Original work”').waitFor();
    const done = saved();
    await p.getByRole('textbox', { name: 'What to change: Original work' }).fill('Say where the picture is from.');
    await progress(2);
    await p.getByText('“Original work” needs changes: send the course back').waitFor();
    await j.step('One point OK, one that needs changes: the reviewer must say what');
    await done;
    for (const colorScheme of ['dark', 'light']) {
      await p.emulateMedia({ colorScheme });
      await p.waitForTimeout(300);
      const found = await axeViolations(p);
      assert.equal(found.length, 0, `${colorScheme}: ${describeViolations(found)}`);
    }

    // Away and back, then a reload: the review goes on where it was.
    await p.getByRole('link', { name: '← Review queue' }).click();
    await p.waitForURL('**/admin/review');
    await p.goBack();
    await p.waitForURL(`**/admin/review/${uiDraft}`);
    await progress(2);
    await p.reload();
    await settle(p);
    await progress(2);
    assert.equal(await p.getByRole('textbox', { name: 'What to change: Original work' }).inputValue(), 'Say where the picture is from.');

    await p.getByRole('button', { name: 'Send back with notes' }).click();
    await p.getByText('Sent back to the instructor:').waitFor();
    await p.getByRole('heading', { name: 'Quality checklist' }).scrollIntoViewIfNeeded();
    await j.step('Sent back with that point as the reason; the checklist stays on record');

    await submit(uiDraft);
    await j.go(`/admin/review/${uiDraft}`);
    await progress(0);
    await point('Original work').getByText('Asked for last time: Say where the picture is from.').waitFor();
    await point('Original work').scrollIntoViewIfNeeded();
    await j.step('Submitted again: everything is checked anew, with what was asked for last time');
    for (const radio of await p.getByRole('radio', { name: 'OK', exact: true }).all()) await radio.check();
    await progress(POINTS);
    await approve.click();
    await p.getByText('Open the course page').waitFor();
    await p.getByRole('heading', { name: 'Quality checklist' }).waitFor();
    assert.equal((await prisma.course.findUniqueOrThrow({ where: { slug: 'tb-chk-screens' } })).status, 'PUBLISHED');
    await j.step('Every point OK: approved and published');
  });
});

tc('UI-78', async () => {
  const id = await submitted('tb-chk-builder', 'TB Chk Builder');
  await ok('mod', 'POST', review(id, 'reject'), { note: 'Nearly there.', checklist: { content: { result: 'fix', note: 'Lesson 1 leaves out the second outcome.' } } });
  await run('UI-78', { session: s.teacher }, async (j) => {
    const { page: p } = j;
    await j.go(`/instructor/courses/${id}`);
    await p.getByText('The reviewer asked for changes').waitFor();
    await p.getByText('Accurate and complete: Lesson 1 leaves out the second outcome.').waitFor();
    await j.step('The instructor sees the note and each point to change');
    await p.getByText('What reviewers check').click();
    await p.getByText('nothing copied from books, sites or other courses').waitFor();
    assert.equal(await p.getByText('Code, labs and quizzes.').count(), 0, 'a reading course has none');
    await j.step('What reviewers check, before submitting');
  });
});
