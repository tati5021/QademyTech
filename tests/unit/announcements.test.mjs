/** Course announcements (FR-INS-015, FR-COM-003): suite UT-ANN. */
import assert from 'node:assert/strict';
import { ANNOUNCEMENT_LIMITS, checkAnnouncement, nextAnnouncementAt } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-ANN-01', () => {
  assert.deepEqual(checkAnnouncement({ title: '  New   page:\nloops ', body: ' Read it today.\r\n\n\n\nThanks!  ' }), {
    ok: true,
    value: { title: 'New page: loops', body: 'Read it today.\n\nThanks!' },
  });
  const problems = (v) => (checkAnnouncement(v).ok ? {} : checkAnnouncement(v).problems);
  assert.deepEqual(Object.keys(problems({})).sort(), ['body', 'title']);
  assert.deepEqual(Object.keys(problems({ title: 'Hi', body: 'Long enough body.' })), ['title']);
  assert.deepEqual(Object.keys(problems({ title: 'x'.repeat(ANNOUNCEMENT_LIMITS.titleMax + 1), body: 'Long enough body.' })), ['title']);
  assert.deepEqual(Object.keys(problems({ title: 'A good title', body: 'Too short' })), ['body']);
  assert.deepEqual(Object.keys(problems({ title: 'A good title', body: 'x'.repeat(ANNOUNCEMENT_LIMITS.bodyMax + 1) })), ['body']);
  assert.deepEqual(Object.keys(problems({ title: 42, body: ['not text'] })).sort(), ['body', 'title']);
});

tc('UT-ANN-02', () => {
  const now = new Date('2026-12-21T12:00:00Z');
  const ago = (days) => new Date(now.getTime() - days * 86_400_000);
  assert.equal(nextAnnouncementAt([], now), null);
  assert.equal(nextAnnouncementAt([ago(1), ago(2)], now), null, 'two in the week: a third may go');
  // Three in the last 7 days: the next may go when the oldest of them is 7 days old.
  assert.equal(nextAnnouncementAt([ago(1), ago(2), ago(5)], now).toISOString(), new Date(ago(5).getTime() + 7 * 86_400_000).toISOString());
  assert.equal(nextAnnouncementAt([ago(1), ago(2), ago(8)], now), null, 'one has left the window');
  // Four or more (sent before a limit change): the third newest decides.
  assert.equal(nextAnnouncementAt([ago(6), ago(1), ago(3), ago(2)], now).toISOString(), new Date(ago(3).getTime() + 7 * 86_400_000).toISOString());
});
