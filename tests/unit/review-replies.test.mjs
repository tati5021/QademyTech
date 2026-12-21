/** Instructors' replies to reviews (FR-INS-014): suite UT-RPL. */
import assert from 'node:assert/strict';
import { checkReply, REPORT_TARGET_LABEL, REPORT_TARGETS, REVIEW_LIMITS } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-RPL-01', () => {
  // Cleaned like a review: no control characters, at most one blank line in a row, trimmed.
  assert.deepEqual(checkReply({ body: '  Thanks, Ann!\r\n\n\n\nI added more exercises.\u0007  ' }), { ok: true, body: 'Thanks, Ann!\n\nI added more exercises.' });
  assert.deepEqual(checkReply({ body: 'x'.repeat(REVIEW_LIMITS.reply) }), { ok: true, body: 'x'.repeat(2000) });
  for (const bad of [{}, { body: '' }, { body: '   \n ' }, { body: 42 }, null, { body: 'x'.repeat(2001) }]) assert.equal(checkReply(bad).ok, false, JSON.stringify(bad)?.slice(0, 40));
  assert.match(checkReply({ body: 'x'.repeat(2001) }).message, /2,000 characters/);
  // A reply is reported as its own kind of post.
  assert.ok(REPORT_TARGETS.includes('reply'));
  assert.equal(REPORT_TARGET_LABEL.reply, 'Instructor’s reply');
});
