/** Notes and bookmarks (FR-LRN-009): suite UT-NTE. */
import assert from 'node:assert/strict';
import { checkNote, NOTE_LIMITS, notesMarkdown, sortNotes, timestampLabel } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-NTE-01', () => {
  // A note needs text; spaces around it are dropped and the time is rounded down to a second.
  assert.deepEqual(checkNote({ body: '  Loops repeat  ', seconds: 204.9 }), { ok: true, value: { kind: 'NOTE', seconds: 204, body: 'Loops repeat' } });
  assert.deepEqual(checkNote({ kind: 'NOTE', body: 'On the page', seconds: null }), { ok: true, value: { kind: 'NOTE', seconds: null, body: 'On the page' } });
  assert.equal(checkNote({ body: '   ' }).code, 'NOTE_EMPTY');
  assert.equal(checkNote({ body: 42 }).code, 'NOTE_EMPTY');
  assert.equal(checkNote({ body: 'x'.repeat(NOTE_LIMITS.body) }).ok, true);
  assert.equal(checkNote({ body: 'x'.repeat(NOTE_LIMITS.body + 1) }).code, 'NOTE_TOO_LONG');

  // A bookmark needs no label, and a label is short.
  assert.deepEqual(checkNote({ kind: 'BOOKMARK', seconds: 0 }), { ok: true, value: { kind: 'BOOKMARK', seconds: 0, body: '' } });
  assert.equal(checkNote({ kind: 'BOOKMARK', body: 'x'.repeat(NOTE_LIMITS.label + 1) }).code, 'NOTE_TOO_LONG');
  assert.equal(checkNote({ kind: 'HIGHLIGHT', body: 'x' }).code, 'NOTE_BAD_KIND');

  // The time is within the video: not negative, not a string, at most 24 hours.
  for (const seconds of [-1, '12', Number.NaN, Infinity, NOTE_LIMITS.maxSeconds + 1]) assert.equal(checkNote({ body: 'x', seconds }).code, 'NOTE_BAD_TIME', String(seconds));

  assert.deepEqual([0, 5, 204, 3723].map(timestampLabel), ['0:00', '0:05', '3:24', '1:02:03']);
});

tc('UT-NTE-02', () => {
  const n = (id, pageId, seconds, createdAt, extra = {}) => ({ id, kind: 'NOTE', pageId, pageTitle: `Page ${pageId}`, seconds, body: `Note ${id}`, createdAt, updatedAt: createdAt, ...extra });
  const notes = [
    n('a', 'p2', 30, '2026-12-01T10:00:00Z'),
    n('b', 'p1', 90, '2026-12-01T09:00:00Z'),
    n('c', 'p1', null, '2026-12-02T09:00:00Z'),
    n('d', 'p1', 10, '2026-12-03T09:00:00Z'),
    n('e', 'p1', 10, '2026-12-01T08:00:00Z'),
    n('f', 'gone', 5, '2026-12-01T08:00:00Z'),
  ];
  // The course's order of pages, then the page's own notes, then by time, then oldest first; unknown pages last.
  assert.deepEqual(sortNotes(notes, ['p1', 'p2']).map((x) => x.id), ['c', 'e', 'd', 'b', 'a', 'f']);

  const md = notesMarkdown('Python Basics', sortNotes(notes.slice(0, 4), ['p1', 'p2']).map((x) => (x.id === 'b' ? { ...x, kind: 'BOOKMARK', body: 'Key idea' } : x.id === 'd' ? { ...x, body: 'Line one\nLine two' } : x)));
  assert.equal(
    md,
    ['# Notes: Python Basics', '', '## Page p1', '', '- Note c', '- [0:10] Line one', '  Line two', '- [1:30] Bookmark: Key idea', '', '## Page p2', '', '- [0:30] Note a', ''].join('\n'),
  );
  assert.equal(notesMarkdown('Empty', []), '# Notes: Empty\n\nNo notes yet.\n');
});
