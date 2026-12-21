/**
 * Quizzes marked on the server (FR-LRN-007, finding F-12; suite UT-QZM): the marking rules, what an enrolled learner's
 * player gets, and the change to every course player so that it hands its answers to the server.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { checkQuizAnswers, hideQuizAnswers, markQuiz, QUIZ_LIMITS, quizKey } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

const choice = { q: 'Pick one', options: ['a', 'b', 'c'], answer: [1], explain: '<p>Because b.</p>' };
const multi = { q: 'Pick two', options: ['a', 'b', 'c', 'd'], answer: [0, 2] };
const gap = { q: 'x <span class="gap"></span>', gap: true, options: ['=', '=='], answer: [1] };
const typed = { q: 'Type it', typed: true, accept: ['print', 'echo'], options: [], answer: [], explain: 'Print it.' };
const exact = { q: 'Type it', typed: true, accept: ['NULL'], matchCase: true, options: [], answer: [] };
const QUESTIONS = [choice, multi, gap, typed, exact];

tc('UT-QZM-01', () => {
  // Every kind marked as the player marks it.
  const right = [[1], [2, 0], [1], ['  PRINT '], ['NULL']];
  assert.deepEqual(markQuiz(QUESTIONS, right), { correct: 5, total: 5, pct: 100, right: [true, true, true, true, true] });
  const wrong = [[0], [0], [0], ['printf'], ['null']];
  assert.deepEqual(markQuiz(QUESTIONS, wrong), { correct: 0, total: 5, pct: 0, right: [false, false, false, false, false] });
  // Part of a multiple choice is wrong, and so is choosing too many; nothing chosen or typed is wrong.
  assert.deepEqual(markQuiz([multi, multi, multi, typed], [[0], [0, 1, 2], [], []]).right, [false, false, false, false]);
  assert.equal(markQuiz(QUESTIONS, [[1], [0, 2], [1], ['echo'], ['x']]).pct, 80, 'any accepted answer; the score is rounded');
  assert.equal(markQuiz([typed, typed, typed], [['print'], ['x'], ['y']]).pct, 33);
  assert.equal(markQuiz([], []).pct, 0);

  // Answers are checked before marking: one list per question, of the question's kind.
  assert.equal(checkQuizAnswers(QUESTIONS, right), null);
  assert.equal(checkQuizAnswers(QUESTIONS, [[], [], [], [], []]), null, 'unanswered questions are allowed');
  const problems = [
    ['not a list', 'all'],
    ['one too few', right.slice(1)],
    ['a question not a list', [1, ...right.slice(1)]],
    ['an option past the end', [[3], ...right.slice(1)]],
    ['a negative option', [[-1], ...right.slice(1)]],
    ['a fraction', [[0.5], ...right.slice(1)]],
    ['an option twice', [[1], [0, 0], ...right.slice(2)]],
    ['text for a choice', [['b'], ...right.slice(1)]],
    ['two typed answers', [...right.slice(0, 3), ['a', 'b'], ['NULL']]],
    ['a number typed', [...right.slice(0, 3), [1], ['NULL']]],
    ['too long', [...right.slice(0, 3), ['x'.repeat(QUIZ_LIMITS.typedMax + 1)], ['NULL']]],
  ];
  for (const [what, answers] of problems) assert.ok(checkQuizAnswers(QUESTIONS, answers), what);
  assert.equal(checkQuizAnswers([typed], [['x'.repeat(QUIZ_LIMITS.typedMax)]]), null, 'the longest typed answer is fine');

  // What an enrolled learner's player gets: no answers and no explanation, only how many options to choose.
  assert.deepEqual(hideQuizAnswers(choice), { q: 'Pick one', options: ['a', 'b', 'c'], answer: [-1] });
  assert.deepEqual(hideQuizAnswers(multi).answer, [-1, -1]);
  assert.deepEqual(hideQuizAnswers(gap), { q: gap.q, gap: true, options: ['=', '=='], answer: [-1] });
  assert.deepEqual(hideQuizAnswers(typed), { q: 'Type it', typed: true, options: [], answer: [], accept: [] });
  assert.equal(hideQuizAnswers(exact).matchCase, true, 'the letter-case rule is no secret');
  assert.deepEqual(choice.answer, [1], 'the package question is left as it was');
  // ...and what it gets once its answers are marked, for the answer review.
  assert.deepEqual(quizKey(choice), { answer: [1], explain: '<p>Because b.</p>' });
  assert.deepEqual(quizKey(multi), { answer: [0, 2] });
  assert.deepEqual(quizKey(typed), { answer: [], accept: ['print', 'echo'], explain: 'Print it.' });
});

tc('UT-QZM-02', async () => {
  const { canPatchPlayerQuiz, patchPlayerQuiz } = await import('../../apps/api/dist/modules/learning/player-quiz.js');
  // Every course player in use: the templates new courses get, and the published courses and drafts.
  const root = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR, '..') : null;
  const players = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name === 'player.js' && dir.endsWith('js')) players.push(path);
    }
  };
  if (root) for (const part of ['templates', 'published', 'drafts']) { try { walk(join(root, part)); } catch { /* not there */ } }
  assert.ok(players.length > 0 || !root, 'the course players were found');
  for (const file of players) {
    const source = readFileSync(file, 'utf8');
    assert.ok(canPatchPlayerQuiz(source), `${file} can hand its answers to the server`);
    const patched = patchPlayerQuiz(source);
    assert.match(patched, /function startQuiz\(\) \{ if \(window\.__qademyQuiz\) window\.__qademyQuiz\.start\(Q\.p\);/);
    assert.match(patched, /if \(window\.__qademyQuiz\) \{ const T = Q; window\.__qademyQuiz\.submit\(T, \(\) => \{ if \(Q === T\) renderQuiz\(\); \}\); return; \}/);
    assert.doesNotThrow(() => new Function(patched), `${file} still runs`);
  }
  // A player without the two functions is served as it is.
  assert.equal(patchPlayerQuiz('console.log(1)'), 'console.log(1)');
  // The patched submit marks on the server only when the bridge offers it, and in the browser otherwise.
  const tiny = 'let Q = { p: { id: "p" }, timer: 0 }; let marked = "";\n' +
    'function startQuiz() { marked += "s"; }\nfunction submitQuiz() {\n    clearInterval(Q.timer);\n    marked += "browser"; }\nfunction renderQuiz() {}\n' +
    'startQuiz(); submitQuiz(); return marked;';
  const run = (withBridge) => {
    const w = withBridge ? { __qademyQuiz: { start: () => {}, submit: () => {} } } : {};
    return new Function('window', 'clearInterval', patchPlayerQuiz(tiny))(w, () => {});
  };
  assert.equal(run(false), 'sbrowser');
  assert.equal(run(true), 's', 'with the bridge, the answers go to the server instead');
});
