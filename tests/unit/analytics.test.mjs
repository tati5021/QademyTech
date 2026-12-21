/** Learning analytics and the admin dashboard (FR-INS-018, FR-ADM-008): suite UT-ANL. */
import assert from 'node:assert/strict';
import { ANALYTICS_LIMITS, hardestQuestions, markDrops, pctLabel, questionText, sharePct } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-ANL-01', () => {
  assert.deepEqual([sharePct(1, 3), sharePct(2, 3), sharePct(0, 5), sharePct(3, 0)], [33, 67, 0, null]);
  assert.deepEqual([pctLabel(45), pctLabel(0), pctLabel(null)], ['45%', '0%', '–']);
  assert.equal(questionText('<p>Use <span class="gap"></span> to show text in <b>Python</b>.</p>'), 'Use ___ to show text in Python.');
  assert.equal(questionText('<p>Is 2 &lt; 3 &amp;&amp; 3 &gt; 1?</p><pre><code>x = 1</code></pre>'), 'Is 2 < 3 && 3 > 1? x = 1');
  assert.equal(questionText(undefined), '');
  const long = questionText(`<p>${'word '.repeat(60)}</p>`);
  assert.equal(long.length, ANALYTICS_LIMITS.questionText);
  assert.ok(long.endsWith('…'));
});

tc('UT-ANL-02', () => {
  // 80%, 40%, 40%, 20% reached: drops of 20, 40, 0 and 20; the biggest three marked, 40 first.
  const pages = markDrops([{ reachedPct: 80 }, { reachedPct: 40 }, { reachedPct: 40 }, { reachedPct: 20 }]);
  assert.deepEqual(pages.map((p) => p.dropPct), [20, 40, 0, 20]);
  assert.deepEqual(pages.map((p) => p.biggestDrop), [true, true, false, true]);
  assert.deepEqual(markDrops([{ reachedPct: 80 }, { reachedPct: 40 }, { reachedPct: 20 }], 1).map((p) => p.biggestDrop), [false, true, false]);
  // No learners: nothing to drop; a page reached by more than the one before is no drop.
  assert.deepEqual(markDrops([{ reachedPct: null }, { reachedPct: null }]).map((p) => [p.dropPct, p.biggestDrop]), [[0, false], [0, false]]);
  assert.deepEqual(markDrops([{ reachedPct: 50 }, { reachedPct: 60 }]).map((p) => p.dropPct), [50, 0]);

  const q = (number, rightPct) => ({ number, text: `Q${number}`, answered: rightPct === null ? 0 : 4, rightPct });
  assert.deepEqual(hardestQuestions([q(1, 75), q(2, 25), q(3, null), q(4, 25), q(5, 50)]).map((x) => x.number), [2, 4, 5]);
  assert.deepEqual(hardestQuestions([q(1, 10), q(2, 0)], 1).map((x) => x.number), [2]);
});
