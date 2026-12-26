/** Automatic checks of a lab's code (FR-LRN-011): UT-CCK-01 and UT-CCK-02. */
import assert from 'node:assert/strict';
import { CHECK_LIMITS, checkPasses, checkRunsProblem, checksOf, compareVersions, draftProblems, hideExpected, parseDraftContent } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-CCK-01', () => {
  const passes = (expected, output, more = {}) => checkPasses({ expected, ...more }, { output });
  for (const [expected, output] of [['5', '5'], ['5', '5\n'], ['a\nb', 'a\r\nb\r\n'], ['a\nb', 'a  \nb\t\n\n'], ['\n  indented\n', '  indented'], ['a\n\nb', 'a\n\nb']]) {
    assert.equal(passes(expected, output), true, JSON.stringify([expected, output]));
  }
  for (const [expected, output] of [['5', '6'], ['5', '15'], ['Hi', 'hi'], ['a b', 'a  b'], ['a\nb', 'a\n\nb'], ['  x', 'x'], ['5', ''], ['', ''], ['', 'anything']]) {
    assert.equal(passes(expected, output), false, JSON.stringify([expected, output]));
  }
  assert.equal(passes('5', 'The sum is 5.', { match: 'contains' }), true);
  assert.equal(passes('6', 'The sum is 5.', { match: 'contains' }), false);
  assert.equal(checkPasses({ expected: '5' }, { output: '5', error: 'ValueError: x' }), false, 'a program that breaks fails');
  assert.equal(checkPasses({ expected: '5' }, { output: '5', error: null }), true);

  assert.equal(checkRunsProblem([{ output: '5' }, { output: '', error: 'x' }, { output: 'x'.repeat(CHECK_LIMITS.output), error: null }]), null);
  for (const [runs, why] of [['5', /Send/], [['5'], /Check 1/], [[{ output: '5' }, {}], /Check 2/], [[{ output: 5 }], /Check 1/], [[null], /Check 1/], [[{ output: 'x'.repeat(CHECK_LIMITS.output + 1) }], /longer/], [[{ output: '', error: 7 }], /error/], [[{ output: '', error: 'x'.repeat(CHECK_LIMITS.error + 1) }], /error/]]) {
    assert.match(checkRunsProblem(runs), why);
  }

  const shown = { name: 'Adds', expected: '5' };
  const hidden = { name: 'Secret', input: '1', expected: '9', hidden: true };
  assert.deepEqual(hideExpected(shown), shown);
  assert.deepEqual(hideExpected(hidden), { name: 'Secret', input: '1', hidden: true });
  assert.deepEqual(checksOf({ checks: [shown, null, 'x', { name: 'no output' }, { ...hidden, other: 1 }] }), [shown, hidden]);
  assert.deepEqual([checksOf({}), checksOf({ checks: 'x' })], [[], []]);
});

const lab = (more = {}) => ({ id: 'labpage00001', title: 'Add', kind: 'lab', markdown: 'Add two numbers.', code: 'pass', solution: 'print(5)', ...more });
const course = (page) => ({ modules: [{ id: 'm1', title: 'M', lessons: [{ id: 'l1', title: 'L', pages: [page] }] }] });
const pageOf = (content) => content.modules[0].lessons[0].pages[0];
const details = { slug: 'x', title: 'T', subtitle: 'S', description: 'd'.repeat(60), level: 'BEGINNER', outcomes: ['o'], requirements: [], priceMinor: 0, codeLanguage: 'PYTHON', previewPages: 0, categoryId: null };

tc('UT-CCK-02', async () => {
  const checks = [{ name: 'Adds', input: '2\n3', expected: '5' }, { name: '', expected: 'sum', match: 'contains', hidden: true }];
  const kept = parseDraftContent(course(lab({ checks: [{ ...checks[0], junk: 1, match: 'regex', hidden: 'yes' }, checks[1]] })));
  assert.deepEqual(pageOf(kept).checks, checks, 'only what is known is kept');
  assert.equal(pageOf(parseDraftContent(course(lab({ checks: [] })))).checks, undefined);
  assert.equal(pageOf(parseDraftContent(course(lab({ kind: 'code', checks })))).checks, undefined, 'only labs have checks');
  assert.throws(() => parseDraftContent(course(lab({ checks: Array(CHECK_LIMITS.perPage + 1).fill(checks[0]) }))), /more than 10/);
  assert.throws(() => parseDraftContent(course(lab({ checks: [{ name: 'x', expected: 'x'.repeat(CHECK_LIMITS.expected + 1) }] }))), /longer/);

  assert.deepEqual(draftProblems(details, kept), []);
  const unfinished = draftProblems(details, course(lab({ checks: [checks[0], { name: 'x', expected: ' \n' }] })));
  assert.equal(unfinished.length, 1);
  assert.match(unfinished[0], /check 2: say what the program should print/);
  assert.match(draftProblems(details, course(lab({ checks, extra: { files: [{ name: 'a.py', code: '' }] } }))).join(), /several code files can't have checks/);

  const { draftToPackage } = await import('../../apps/api/dist/modules/courses/course-folders.js');
  const { packageToDraft } = await import('../../apps/api/dist/modules/courses/course-import.js');
  const named = [checks[0], { ...checks[1], name: 'Check 2' }];
  for (const page of [lab({ checks }), lab({ checks, format: 'html', markdown: '<p>Add.</p>' })]) {
    const pkg = draftToPackage({ title: 'T', codeLanguage: 'PYTHON', content: course(page) });
    assert.deepEqual(pkg.modules[0].sections[0].pages[0].checks, named, 'each check has a name');
    const back = packageToDraft(pkg);
    assert.deepEqual(back.unknownKeys, []);
    assert.deepEqual(pageOf(back.content).checks, named);
  }
  assert.equal(draftToPackage({ title: 'T', codeLanguage: 'PYTHON', content: course(lab()) }).modules[0].sections[0].pages[0].checks, undefined);

  const version = (page) => ({ ...details, currency: 'INR', language: 'en', category: null, thumbnailUrl: null, promoVideoUrl: null, content: course(page) });
  assert.deepEqual(compareVersions(version(lab({ checks })), version(lab({ checks: [checks[0]] }))).outline[0].parts, ['Checks']);
  assert.equal(compareVersions(version(lab({ checks })), version(lab({ checks }))).same, true);

  const { PLAYER_CHECKS } = await import('../../apps/api/dist/modules/learning/player-checks.js');
  assert.doesNotThrow(() => new Function(PLAYER_CHECKS));
  assert.ok(!PLAYER_CHECKS.includes('__CHECK_PASSES__') && !PLAYER_CHECKS.includes('__LIMITS__'));
  // The browser's copy of the rule stands on its own and decides the same.
  const own = new Function(`return (${checkPasses.toString()})`)();
  assert.equal(own({ expected: '5' }, { output: '5 \r\n' }), true);
  assert.equal(own({ expected: '5' }, { output: '6' }), false);
});
