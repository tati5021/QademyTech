/** The quality checklist reviewers go through (packages/shared/src/review-checklist.ts, FR-ADM-004). */
import assert from 'node:assert/strict';
import { checklistProblem, parseChecklist, rejectionProblem, rejectionReason, resubmitted, REVIEW_ITEMS, reviewItems, unfinished } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

const course = (...kinds) => ({ modules: [{ id: 'm1', title: 'M', lessons: [{ id: 'l1', title: 'L', pages: kinds.map((kind, i) => ({ id: `p${i}`, title: 'P', kind, markdown: 'x' })) }] }] });
const reading = course('text');
const coding = course('text', 'code');
const allOk = (content) => Object.fromEntries(reviewItems(content).map((i) => [i.key, { result: 'ok' }]));

tc('UT-CHK-01', () => {
  assert.equal(reviewItems(coding).length, REVIEW_ITEMS.length);
  assert.deepEqual(REVIEW_ITEMS.filter((i) => !reviewItems(reading).includes(i)).map((i) => i.key), ['practice'], 'reading only: nothing to run or answer');
  for (const kind of ['lab', 'quiz']) assert.equal(reviewItems(course(kind)).length, REVIEW_ITEMS.length, kind);

  assert.equal(checklistProblem(coding, allOk(coding)), null);
  assert.equal(checklistProblem(reading, allOk(reading)), null);
  assert.match(checklistProblem(coding, {}), /9 of 9 points are not checked yet/);
  assert.match(checklistProblem(coding, allOk(reading)), /1 of 9 points is not checked yet/);
  assert.match(checklistProblem(coding, { ...allOk(coding), media: { result: 'fix', note: 'The sound is too low.' } }), /“Pictures, videos and files” needs changes/);

  const fix = (note) => ({ media: { result: 'fix', note }, content: { result: 'ok' } });
  assert.match(rejectionProblem(coding, {}, ''), /at least 10 characters/);
  assert.match(rejectionProblem(coding, fix('Too low'), 'A long enough note.'), /what to change for “Pictures, videos and files”/);
  assert.match(rejectionProblem(coding, fix('The sound is too low.'), 'short'), /at least 10 characters/, 'a note that says nothing');
  assert.equal(rejectionProblem(coding, fix('The sound is too low.'), ''), null);
  assert.equal(rejectionProblem(coding, {}, 'Please add a summary.'), null);
  assert.equal(rejectionReason(coding, fix('The sound is too low.'), ' Nearly there! '), 'Nearly there!\n\nPictures, videos and files: The sound is too low.');
});

tc('UT-CHK-02', () => {
  assert.deepEqual(parseChecklist(null), {});
  assert.deepEqual(parseChecklist({ media: { result: 'fix', note: '  Louder, please. ', other: 1 }, rights: {} }), { media: { result: 'fix', note: 'Louder, please.' }, rights: {} });
  for (const [raw, why] of [
    ['ok', /not an object/], [[], /not an object/], [{ nope: { result: 'ok' } }, /no point called/], [{ media: 'ok' }, /not an object/],
    [{ media: { result: 'yes' } }, /ok or fix/], [{ media: { note: 5 } }, /not text/], [{ media: { note: 'x'.repeat(501) } }, /longer than 500/],
  ]) assert.throws(() => parseChecklist(raw), why, JSON.stringify(raw));

  const decided = { media: { result: 'fix', note: 'Louder, please.' }, rights: { result: 'ok', last: 'Name the source.' }, details: { last: 'A clearer title.' } };
  const again = resubmitted(decided);
  assert.deepEqual(again, { media: { last: 'Louder, please.' }, details: { last: 'A clearer title.' } }, 'nothing is checked; a point that was settled is not brought up again');
  assert.deepEqual(resubmitted(again), again);
  assert.deepEqual(unfinished(decided), { rights: { last: 'Name the source.' }, details: { last: 'A clearer title.' } }, 'half a review does not count');
});
