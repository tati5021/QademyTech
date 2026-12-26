/** Automatic captions (FR-INS-008): cutting the sound at pauses, reading what Whisper heard, and correcting lines. */
import assert from 'node:assert/strict';
import { captionLanguage, captionLineProblem, editableTime, parseVtt, readTime, writeVtt } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-CAP-01', async () => {
  const { filterValue, parsePauses, readPart, speechParts } = await import('../../apps/worker/dist/jobs/video-captions.js');
  assert.deepEqual(parsePauses('[silencedetect @ 1] silence_start: -0.01\nx silence_end: 1.5 | silence_duration: 1.5\nsilence_start: 58\n', 60), [{ start: 0, end: 1.5 }, { start: 58, end: 60 }]);

  // A minute and a half of speech with a pause every 7 seconds: no part is too long, and each ends in a pause.
  const pauses = Array.from({ length: 12 }, (_, i) => ({ start: 7 * (i + 1), end: 7 * (i + 1) + 0.6 }));
  const parts = speechParts(pauses, 90);
  assert.equal(parts[0].start, 0);
  assert.equal(parts.at(-1).end, 90);
  for (const [i, p] of parts.entries()) {
    assert.ok(p.end - p.start > 0 && p.end - p.start <= 28.001, `part ${i} is ${p.end - p.start} s`);
    if (i) assert.ok(pauses.some((q) => p.start >= q.start && p.start <= q.end), `part ${i} starts in a pause`);
    if (i) assert.ok(p.start >= parts[i - 1].end - 0.001 && p.start - parts[i - 1].end < 0.6, 'and nothing said is left out');
  }
  // No pauses: cut anyway. Only silence: nothing to hear. A long silence, and one at each end, is not listened to.
  assert.deepEqual(speechParts([], 60).map((p) => p.end), [28, 56, 60]);
  assert.deepEqual(speechParts([{ start: 0, end: 60 }], 60), []);
  const gap = speechParts([{ start: 0, end: 5 }, { start: 10, end: 40 }, { start: 50, end: 60 }], 60);
  assert.equal(gap.length, 2);
  for (const [i, [start, end]] of [[4.8, 10.2], [39.8, 50.2]].entries()) assert.ok(Math.abs(gap[i].start - start) < 0.01 && Math.abs(gap[i].end - end) < 0.01, JSON.stringify(gap[i]));

  const heard = ['{"start":0,"end":2000,"text":" Hello <b>."}', '{"start":2000,"end":3000,"text":"[Music]"}', 'not json', '{"start":3000,"end":4000,"text":"Again."}', '{"start":4000,"end":99000,"text":"Again."}'].join('\n');
  assert.deepEqual(readPart(heard, { start: 10, end: 16 }), [{ start: 10, end: 12, text: 'Hello <b>.' }, { start: 13, end: 16, text: 'Again.' }]);
  assert.equal(filterValue("D:/a b/it's.bin"), "D\\\\:/a b/it\\\\\\'s.bin");
});

tc('UT-CAP-02', () => {
  const lines = [{ start: 3661.5, end: 3663, text: 'Later' }, { start: 1, end: 2.25, text: ' a < b &\n\n--> c ' }, { start: 5, end: 6, text: '  ' }];
  assert.deepEqual(parseVtt(writeVtt(lines)), [{ start: 1, end: 2.25, text: 'a < b & --> c' }, { start: 3661.5, end: 3663, text: 'Later' }], 'read back as written');
  for (const [text, seconds] of [['75.5', 75.5], ['1:15.50', 75.5], ['1:01:15,5', 3675.5], ['0:00.00', 0]]) assert.equal(readTime(text), seconds, text);
  for (const bad of ['', 'x', '1:75', '1:75:00', '-1', '1:2:3:4']) assert.equal(readTime(bad), null, bad);
  for (const s of [0, 59.99, 75.5, 3599.99, 3675.25]) assert.equal(readTime(editableTime(s)), s);
  assert.equal(editableTime(59.999), '1:00.00');
  assert.equal(captionLineProblem([{ start: 1, end: 2, text: 'ok' }]), null);
  assert.equal(captionLineProblem([{ start: 1, end: 2, text: 'ok' }, { start: null, end: 2, text: 'x' }]).line, 1);
  assert.match(captionLineProblem([{ start: 2, end: 2, text: 'x' }]).problem, /end after it starts/);
  assert.match(captionLineProblem([{ start: 1, end: 2, text: 'x'.repeat(301) }]).problem, /300/);
  assert.match(captionLineProblem([{ start: 1, end: 2, text: ' ' }]).problem, /at least one line/);
  assert.deepEqual(['en-IN', 'hi', 'or', 'xx'].map(captionLanguage), ['en', 'hi', null, null]);
});
