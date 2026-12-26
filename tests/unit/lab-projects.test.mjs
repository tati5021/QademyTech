/** Hands-on labs (FR-ADV-009): what a project needs, planted bugs, and marking (UT-LAB-01 to 03). */
import assert from 'node:assert/strict';
import { EXAMPLE_PROJECT, learnerFilesProblem, markProject, projectOf, projectProblems, projectRunsProblem, readProject, withBug } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

const example = (change = () => {}) => {
  const p = structuredClone(EXAMPLE_PROJECT);
  change(p);
  return p;
};

tc('UT-LAB-01', () => {
  assert.deepEqual(projectProblems(example()), []);
  assert.deepEqual(readProject(example()), { ok: true, project: example() });
  assert.deepEqual(projectOf({ project: example() }), example());
  const says = (change, words) => assert.match(projectProblems(example(change)).join('\n'), words);
  says((p) => p.files.shift(), /called index\.html/);
  says((p) => p.files.pop(), /learner’s tests/);
  says((p) => void (p.solution = ' '), /sample tests/);
  says((p) => void (p.files[1].path = 'INDEX.html'), /two files/);
  for (const bad of ['../a.html', '/a.html', 'a.exe', 'a b.js', '']) says((p) => void (p.files[1].path = bad), /Name a file/);
  says((p) => void (p.bugs[0].find = 'not there'), /bug 1: the text to change/);
  says((p) => void (p.bugs[0].find = 'const'), /exactly once/); // it is there more than once
  says((p) => void (p.bugs[1].replace = p.bugs[1].find), /bug 2: the new text is the same/);
  says((p) => void (p.bugs[2].file = 'tests/list.spec.js'), /bug 3/);
  assert.equal(projectOf({ project: example((p) => p.files.shift()) }), null);
  assert.equal(projectOf({}), null);
  assert.deepEqual(readProject(null), { ok: true, project: { files: [], bugs: [], solution: '' } });
  assert.equal(readProject(example((p) => void (p.solution = 'x'.repeat(30_001)))).ok, false);
  assert.equal(readProject(example((p) => void (p.files = Array(13).fill(p.files[0])))).ok, false);
});

tc('UT-LAB-02', () => {
  const p = example();
  const broken = withBug(p.files, p.bugs[0]);
  assert.ok(!broken[3].text.includes('if (!name) return;'));
  assert.ok(p.files[3].text.includes('if (!name) return;'), 'the app itself stays as it is');
  // The new text is put in as it is, also when it has the marks that String.replace gives a meaning.
  assert.ok(withBug(p.files, { ...p.bugs[0], replace: "$& $' $1" })[3].text.includes("$& $' $1"));
  assert.equal(learnerFilesProblem([{ path: 'tests/a.spec.js', text: '' }]), null);
  assert.match(learnerFilesProblem([]), /Send/);
  assert.match(learnerFilesProblem([{ path: 'app.js', text: '' }]), /ends in \.spec\.js/);
  assert.match(learnerFilesProblem([{ path: '../a.spec.js', text: '' }]), /Name a file/);
  assert.match(learnerFilesProblem([{ path: 'a.spec.js', text: '' }, { path: 'A.spec.js', text: '' }]), /two files/);
  assert.match(learnerFilesProblem([{ path: 'a.spec.js', text: 'x'.repeat(60_001) }]), /60,000/);
});

tc('UT-LAB-03', () => {
  const r = (name, ok, skipped) => ({ name, ok, ...(skipped ? { skipped } : {}) });
  const good = [r('a', true), r('b', true)];
  assert.deepEqual(markProject([good, [r('a', false)], [r('a', true), r('b', false)]], 2), { passed: 2, total: 2, caught: [true, true], allPassed: true });
  assert.deepEqual(markProject([good, good, [r('b', false)]], 2).caught, [false, true]);
  assert.equal(markProject([good], 0).allPassed, true);
  assert.equal(markProject([good], 2).allPassed, false);
  // No tests, only skipped ones, or one that fails on the app itself: nothing counts.
  for (const base of [[], [r('a', true, true)], [r('a', true), r('b', false)]]) assert.deepEqual(markProject([base, [r('a', false)]], 1).caught, [false]);
  assert.equal(markProject([[], []], 0).allPassed, false);
  // A failure of a test that isn't among the good ones doesn't find a bug.
  assert.deepEqual(markProject([good, [r('new', false)]], 1).caught, [false]);
  assert.equal(projectRunsProblem([good], 3), null);
  assert.equal(projectRunsProblem([good, good, good, good], 3), null);
  for (const bad of [null, [], [good, good], [[{ name: 'a' }]], [[null]], [Array(61).fill(r('a', true))]]) assert.ok(projectRunsProblem(bad, 3), JSON.stringify(bad)?.slice(0, 60));
});
