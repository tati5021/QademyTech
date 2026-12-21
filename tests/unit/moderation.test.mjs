/** Reporting and moderation (FR-COM-006, FR-ADM-005): suite UT-MOD. */
import assert from 'node:assert/strict';
import { checkModeration, checkReport, MODERATION_LIMITS, REPORT_REASON_LABEL, REPORT_REASONS } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-MOD-01', () => {
  assert.deepEqual(checkReport({ reason: 'spam' }), { ok: true, reason: 'spam', details: null });
  assert.deepEqual(checkReport({ reason: 'abuse', details: '  Calls another learner names.\r\n\n\n\nTwice. ' }), { ok: true, reason: 'abuse', details: 'Calls another learner names.\n\nTwice.' });
  for (const r of REPORT_REASONS) assert.ok(REPORT_REASON_LABEL[r], r);
  const field = (v) => (checkReport(v).ok ? null : checkReport(v).field);
  assert.equal(field({}), 'reason');
  assert.equal(field({ reason: 'rude' }), 'reason');
  assert.equal(field({ reason: 'other' }), 'details', '"Something else" needs details');
  assert.equal(field({ reason: 'other', details: 'too short' }), 'details');
  assert.equal(field({ reason: 'other', details: 'It links to a pirated copy.' }), null);
  assert.equal(field({ reason: 'spam', details: 'x'.repeat(MODERATION_LIMITS.detailsMax + 1) }), 'details');
  assert.equal(field({ reason: 'spam', details: 42 }), 'details');
});

tc('UT-MOD-02', () => {
  assert.deepEqual(checkModeration({ action: 'hide', reason: 'spam', note: ' Please stop. ' }), { ok: true, action: 'hide', reason: 'spam', note: 'Please stop.' });
  assert.deepEqual(checkModeration({ action: 'remove', reason: 'abuse' }), { ok: true, action: 'remove', reason: 'abuse', note: null });
  // Dismissing and restoring take no reason or note.
  assert.deepEqual(checkModeration({ action: 'dismiss', reason: 'spam', note: 'x' }), { ok: true, action: 'dismiss', reason: null, note: null });
  assert.deepEqual(checkModeration({ action: 'restore' }), { ok: true, action: 'restore', reason: null, note: null });
  const field = (v) => (checkModeration(v).ok ? null : checkModeration(v).field);
  assert.equal(field({}), 'action');
  assert.equal(field({ action: 'delete' }), 'action');
  assert.equal(field({ action: 'hide' }), 'reason', 'the author must be told why');
  assert.equal(field({ action: 'remove', reason: 'nope' }), 'reason');
  assert.equal(field({ action: 'hide', reason: 'spam', note: 'x'.repeat(MODERATION_LIMITS.noteMax + 1) }), 'note');
});
