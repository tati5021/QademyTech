/**
 * Assignments (FR-INS-007, FR-LRN-008, FR-INS-016): suite UT-ASG. What learners may hand in, what a grade may be, when
 * it passes and how peer grades combine; assignment pages and true-or-false questions in the course builder.
 */
import assert from 'node:assert/strict';
import { tc } from '../scripts/tc.mjs';

const ALL = { text: true, link: true, files: true };

tc('UT-ASG-01', async () => {
  const { checkSubmission, checkGrade, passes, peerGrade, SUBMISSION_LIMITS, SUBMISSION_FILE, isSubmissionType } = await import('@qademy/shared');
  assert.deepEqual([SUBMISSION_LIMITS.text, SUBMISSION_LIMITS.link, SUBMISSION_LIMITS.files, SUBMISSION_LIMITS.bytes, SUBMISSION_LIMITS.feedback], [20_000, 500, 5, 20 * 1024 * 1024, 5000]);

  // Something must be handed in, and only what the assignment takes.
  for (const empty of [{}, null, undefined, { text: '   ' }, { text: '', link: '', fileIds: [] }])
    assert.deepEqual(checkSubmission(empty, ALL), { ok: false, message: 'Add your work before handing it in.' }, JSON.stringify(empty));
  assert.deepEqual(checkSubmission({ text: 'My essay' }, { ...ALL, text: false }), { ok: false, message: 'This assignment doesn’t take written work.' });
  assert.deepEqual(checkSubmission({ link: 'https://github.com/a/b' }, { ...ALL, link: false }), { ok: false, message: 'This assignment doesn’t take a link.' });
  assert.deepEqual(checkSubmission({ fileIds: ['f1'] }, { ...ALL, files: false }), { ok: false, message: 'This assignment doesn’t take files.' });
  assert.equal(checkSubmission({ text: 42 }, ALL).ok, false);
  assert.equal(checkSubmission({ fileIds: 'f1' }, ALL).ok, false);

  // Text is cleaned and limited; links must be web addresses.
  assert.deepEqual(checkSubmission({ text: '  Line 1\r\nLine 2\u0007\n\n\n\n\nEnd  ' }, ALL), { ok: true, text: 'Line 1\nLine 2\n\n\nEnd', link: null, fileIds: [] });
  assert.equal(checkSubmission({ text: 'x'.repeat(20_000) }, ALL).ok, true);
  assert.equal(checkSubmission({ text: 'x'.repeat(20_001) }, ALL).ok, false);
  for (const bad of ['github.com/a', 'javascript:alert(1)', 'ftp://files.example.com/x', 'https://localhost', `https://example.com/${'a'.repeat(500)}`])
    assert.equal(checkSubmission({ link: bad }, ALL).ok, false, bad);
  assert.deepEqual(checkSubmission({ link: ' https://github.com/me/project ' }, ALL), { ok: true, text: null, link: 'https://github.com/me/project', fileIds: [] });

  // Files: at most five, duplicates once.
  assert.deepEqual(checkSubmission({ fileIds: ['a', 'b', 'a'] }, ALL), { ok: true, text: null, link: null, fileIds: ['a', 'b'] });
  assert.deepEqual(checkSubmission({ fileIds: ['1', '2', '3', '4', '5', '6'] }, ALL), { ok: false, message: 'Hand in at most 5 files.' });
  assert.equal(isSubmissionType('report.PDF'), true);
  assert.equal(isSubmissionType('notebook.py'), true);
  assert.equal(isSubmissionType('setup.exe'), false);
  assert.equal(isSubmissionType('noextension'), false);
  assert.match('0123456789abcdef01234567.pdf', SUBMISSION_FILE);
  assert.doesNotMatch('../0123456789abcdef01234567.pdf', SUBMISSION_FILE);
  assert.doesNotMatch('0123456789abcdef01234567.exe', SUBMISSION_FILE);

  // Grades: a whole number from 0 to the points; feedback optional, but required to send work back.
  for (const bad of [{}, { score: -1 }, { score: 101 }, { score: 7.5 }, { score: '80' }])
    assert.deepEqual(checkGrade(bad, 100), { ok: false, message: 'Give a whole number of points from 0 to 100.' }, JSON.stringify(bad));
  assert.deepEqual(checkGrade({ score: 0 }, 100), { ok: true, score: 0, feedback: null });
  assert.deepEqual(checkGrade({ score: 100, feedback: ' Great work.\r\n' }, 100), { ok: true, score: 100, feedback: 'Great work.' });
  assert.equal(checkGrade({ score: 5, feedback: 'x'.repeat(5001) }, 10).ok, false);
  assert.deepEqual(checkGrade({ feedback: '  ' }, 100, { scoreRequired: false, feedbackRequired: true }), { ok: false, message: 'Say what to change.' });
  assert.deepEqual(checkGrade({ feedback: 'Add tests.' }, 100, { scoreRequired: false, feedbackRequired: true }), { ok: true, score: null, feedback: 'Add tests.' });

  // A pass is at least the pass mark's share of the points; peer grades average to whole points.
  assert.equal(passes(60, 100, 60), true);
  assert.equal(passes(59, 100, 60), false);
  assert.equal(passes(7, 10, 70), true);
  assert.equal(passes(2, 3, 67), false, '2 of 3 is 66.7%');
  assert.equal(peerGrade([80, 90]), 85);
  assert.equal(peerGrade([7, 8]), 8, 'rounded');
  assert.equal(peerGrade([]), 0);
});

/** A draft with one page, as the builder sends it. */
const draft = (page) => ({ modules: [{ id: 'm1', title: 'Module 1', lessons: [{ id: 'l1', title: 'Lesson 1', pages: [{ id: 'p1', title: 'Page', markdown: '', ...page }] }] }] });
const details = { title: 'T', slug: 'tb-t', subtitle: 'S', description: 'x'.repeat(60), level: 'BEGINNER', outcomes: ['o'], requirements: [], priceMinor: 0, codeLanguage: 'PYTHON', previewPages: 1, categoryId: null };

tc('UT-ASG-02', async () => {
  const { parseDraftContent, draftProblems, newAssignment, TRUE_FALSE_OPTIONS, QUESTION_TYPES, ASSIGNMENT_LIMITS } = await import('@qademy/shared');
  assert.deepEqual(newAssignment(), { points: 100, pass: 60, accepts: { text: true, link: false, files: true }, reviewer: 'instructor', peerReviews: 2, rubric: '' });
  assert.deepEqual(ASSIGNMENT_LIMITS, { points: 1000, peerReviews: 5, rubric: 10_000 });

  // An assignment page keeps its settings, within their limits.
  const a = { points: 50, pass: 70, accepts: { text: false, link: true, files: true }, reviewer: 'peers', peerReviews: 3, rubric: '- Works: 30\n- Clear: 20' };
  const parsed = parseDraftContent(draft({ kind: 'assignment', markdown: 'Build a to-do app.', assignment: a }));
  assert.deepEqual(parsed.modules[0].lessons[0].pages[0].assignment, a);
  const loose = parseDraftContent(draft({ kind: 'assignment', markdown: 'B', assignment: { points: 10, pass: 50, accepts: { text: 'yes' }, reviewer: 'robots' } }));
  assert.deepEqual(loose.modules[0].lessons[0].pages[0].assignment, { points: 10, pass: 50, accepts: { text: false, link: false, files: false }, reviewer: 'instructor', peerReviews: 2, rubric: undefined });
  for (const bad of [{ ...a, points: 0 }, { ...a, points: 1001 }, { ...a, pass: 101 }, { ...a, peerReviews: 6 }, { ...a, accepts: null }, { ...a, rubric: 'x'.repeat(10_001) }])
    assert.throws(() => parseDraftContent(draft({ kind: 'assignment', markdown: 'B', assignment: bad })), undefined, JSON.stringify(bad).slice(0, 80));
  assert.throws(() => parseDraftContent(draft({ kind: 'assignment', markdown: 'B' })), /assignment/);

  // Submitting needs a brief and something to hand in.
  assert.deepEqual(
    draftProblems(details, parseDraftContent(draft({ kind: 'assignment', assignment: { ...a, accepts: { text: false, link: false, files: false } } }))),
    ['Module 1 › Lesson 1 › Page: write the brief: what learners should do and hand in.', 'Module 1 › Lesson 1 › Page: choose what learners hand in: text, a link or files.'],
  );
  assert.deepEqual(draftProblems(details, parsed), []);

  // True or false: always the two choices, one of them right, and no blank to mark.
  assert.deepEqual(TRUE_FALSE_OPTIONS, ['True', 'False']);
  assert.ok(QUESTION_TYPES.some((t) => t.value === 'true-false' && t.label === 'True or false'));
  const quiz = (q) => draft({ kind: 'quiz', quiz: { kind: 'Quiz', minutes: 0, pass: 70, questions: [{ type: 'true-false', q: 'Python lists are mutable.', ...q }] } });
  const tf = parseDraftContent(quiz({ options: ['Yes', 'No', 'Maybe'], answer: [1] })).modules[0].lessons[0].pages[0].quiz.questions[0];
  assert.deepEqual([tf.type, tf.options, tf.answer], ['true-false', ['True', 'False'], [1]]);
  assert.throws(() => parseDraftContent(quiz({ answer: [2] })));
  assert.throws(() => parseDraftContent(quiz({ answer: [0, 1] })));
  assert.deepEqual(draftProblems(details, parseDraftContent(quiz({ answer: [0] }))), []);
  assert.deepEqual(draftProblems(details, parseDraftContent(quiz({ answer: [] }))), ['Module 1 › Lesson 1 › Page, question 1: say whether the statement is true or false.']);
});
