/** Proctored exams (FR-ADV-005): the rules shared by the exam page, the API and the review (UT-EXM-01, UT-EXM-02). */
import assert from 'node:assert/strict';
import { checkExamDecision, examFlags, photosExpected, photosMissing, draftProblems, parseDraftContent, topicOfNotificationType } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-EXM-01', () => {
  assert.equal(photosExpected(0), 1);
  assert.equal(photosExpected(300), 11);
  assert.equal(photosMissing(11, 300), false);
  assert.equal(photosMissing(8, 300), false);
  assert.equal(photosMissing(7, 300), true);
  assert.deepEqual(examFlags({ events: [], photos: 11, seconds: 300 }), []);
  assert.deepEqual(examFlags({ events: ['copy', 'left', 'camera-off', 'reloaded'].map((kind) => ({ kind })), photos: 0, seconds: 300 }), [
    'Left the exam', 'The camera stopped', 'Photos are missing', 'Tried to copy', 'Opened the page again',
  ]);
});

tc('UT-EXM-02', () => {
  assert.deepEqual(checkExamDecision({ accept: true }), { ok: true, accept: true, note: null });
  assert.equal(checkExamDecision({}).ok, false);
  assert.equal(checkExamDecision({ accept: false, note: 'No.' }).ok, false);
  assert.equal(checkExamDecision({ accept: true, note: 'x'.repeat(1001) }).ok, false);
  assert.equal(checkExamDecision({ accept: true, note: 5 }).ok, false);
  assert.deepEqual(checkExamDecision({ accept: false, note: '  Someone else is in the photos. ' }), { ok: true, accept: false, note: 'Someone else is in the photos.' });
  assert.equal(topicOfNotificationType('exam.submitted'), 'assignment-submissions');
  assert.equal(topicOfNotificationType('exam.accepted'), 'assignment-results');
});

tc('UT-EXM-03', () => {
  const quiz = (over) => ({ modules: [{ id: 'exmmodule001', title: 'M', lessons: [{ id: 'exmlesson001', title: 'L', pages: [{ id: 'exmpage00001', title: 'Exam', kind: 'quiz', markdown: '', quiz: { kind: 'Test', minutes: 20, pass: 70, questions: [{ q: 'One?', options: ['A', 'B'], answer: [0] }], ...over } }] }] }] });
  const read = (over) => parseDraftContent(quiz(over)).modules[0].lessons[0].pages[0].quiz;
  assert.equal(read({ proctored: true }).proctored, true);
  assert.equal('proctored' in read({}), false);
  assert.equal('proctored' in read({ proctored: 'yes' }), false);
  const problems = (over) => draftProblems({ title: '', subtitle: '', description: '', outcomes: [], requirements: [], slug: '' }, parseDraftContent(quiz(over))).filter((p) => /time limit/.test(p));
  assert.equal(problems({ proctored: true, minutes: 0 }).length, 1);
  assert.equal(problems({ proctored: true }).length, 0);
  assert.equal(problems({ minutes: 0 }).length, 0);
});
