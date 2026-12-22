/** Transcripts (FR-LRN-010): suite UT-TRN. */
import assert from 'node:assert/strict';
import { activeLine, parseVtt, searchTranscript, TRANSCRIPT_LIMITS, vttSeconds } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-TRN-01', () => {
  const vtt = [
    '\uFEFFWEBVTT - Lesson 3',
    '',
    'NOTE written by the instructor',
    'over two lines',
    '',
    'STYLE',
    '::cue { color: yellow }',
    '',
    'intro',
    '00:00:00.500 --> 00:00:02.000 align:start position:10%',
    '<v Ana>Hello &amp; welcome</v>',
    '',
    '00:02.000 --> 00:04.000',
    'Hello &amp; welcome',
    '',
    '00:04,000 --> 00:06.250',
    'Café <i>loops</i>',
    '<00:00:05.000>second line',
    '',
    '01:02:03.004 --> 01:02:05.000',
    'Late &#233;t&#xE9; &lt;tag&gt; &nbsp;',
    '',
    '00:00:07.000 --> 00:00:08.000',
    '',
    '',
  ].join('\r\n');
  assert.deepEqual(parseVtt(vtt), [
    { start: 0.5, end: 4, text: 'Hello & welcome' }, // the line repeated by the next cue is kept once
    { start: 4, end: 6.25, text: 'Café loops second line' },
    { start: 3723.004, end: 3725, text: 'Late été <tag>' },
  ]);
  assert.equal(parseVtt('1\n00:00:01.000 --> 00:00:02.000\nAn SRT file'), null);
  assert.equal(parseVtt('WEBVTTX\n\n00:00:01.000 --> 00:00:02.000\nNot quite'), null);
  assert.deepEqual(parseVtt('WEBVTT\n'), []);
  assert.deepEqual([vttSeconds('00:01.5'), vttSeconds('1:00:00.000'), vttSeconds('00:00:02,250')], [1.5, 3600, 2.25]);

  // Out of order cues come back in time order; a very long file stops at the limit.
  assert.deepEqual(parseVtt('WEBVTT\n\n00:05.000 --> 00:06.000\nB\n\n00:01.000 --> 00:02.000\nA').map((l) => l.text), ['A', 'B']);
  const many = `WEBVTT\n\n${Array.from({ length: TRANSCRIPT_LIMITS.lines + 5 }, (_, i) => `00:00:${String(i % 60).padStart(2, '0')}.000 --> 00:00:${String(i % 60).padStart(2, '0')}.500\nLine ${i}`).join('\n\n')}`;
  assert.equal(parseVtt(many).length, TRANSCRIPT_LIMITS.lines);
});

tc('UT-TRN-02', () => {
  const lines = [
    { start: 0, end: 1.5, text: 'Welcome to the lesson on loops.' },
    { start: 1.5, end: 3, text: 'A loop repeats a block of code.' },
    { start: 3, end: 4.5, text: 'Here the Café menu prints & repeats.' },
    { start: 4.5, end: 6, text: 'That is all for now.' },
  ];
  // Every word, in any order, ignoring case and accents.
  assert.deepEqual(searchTranscript(lines, 'LOOP'), [0, 1]);
  assert.deepEqual(searchTranscript(lines, '  cafe   REPEATS '), [2]);
  assert.deepEqual(searchTranscript(lines, 'repeats code'), [1]);
  assert.deepEqual(searchTranscript(lines, 'loops python'), []);
  assert.deepEqual(searchTranscript(lines, '   '), []);

  // The line being spoken: the last one started (a twentieth of a second early counts); none before the first.
  assert.deepEqual([-1, 0, 1.4, 1.5, 3.2, 99].map((t) => activeLine(lines, t)), [-1, 0, 0, 1, 2, 3]);
  assert.equal(activeLine([{ start: 2, end: 3, text: 'x' }], 1), -1);
  assert.equal(activeLine([], 5), -1);
});
