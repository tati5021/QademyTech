/** The privacy policy agrees with what the code does (NFR-005): suite UT-PRV. */
import assert from 'node:assert/strict';
import { EXAM_LIMITS, INBOX_LIMITS, policyBlanks, PRIVACY_POLICY, PRIVACY_POLICY_DRAFT, PRIVACY_POLICY_VERSION } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-PRV-01', () => {
  assert.match(PRIVACY_POLICY_VERSION, /^\d{4}-\d{2}-\d{2}$/);
  if (!PRIVACY_POLICY_DRAFT) assert.deepEqual(policyBlanks(), [], 'a published policy still has blanks');
  assert.deepEqual(policyBlanks([{ id: 'a', heading: 'A', blocks: ['Write to [x].', { list: ['[x] and [y z]'] }, { caption: 'C', head: ['H'], rows: [['[w]']] }] }]), ['[x]', '[y z]', '[w]']);
  assert.equal(new Set(PRIVACY_POLICY.map((s) => s.id)).size, PRIVACY_POLICY.length);
  for (const s of PRIVACY_POLICY) for (const b of s.blocks) if (b.rows) for (const r of b.rows) assert.equal(r.length, b.head.length, r[0]);
  const part = (id) => JSON.stringify(PRIVACY_POLICY.find((s) => s.id === id));
  for (const name of ['Razorpay', 'Google', 'LinkedIn', 'GitHub', 'YouTube', 'Vimeo', 'Zoom', 'Anthropic', 'PostHog', 'Expo', 'jsDelivr']) assert.ok(part('services').includes(name), name);
  assert.ok(part('how-long').includes(`"Notifications you have read","${INBOX_LIMITS.keepReadDays} days"`));
  assert.ok(part('how-long').includes(`"${EXAM_LIMITS.keepPhotosDays} days after the review or a failed exam, at most ${EXAM_LIMITS.keepPhotosAtMostDays} days after it began"`));
  assert.ok(part('exams').includes(`about every ${EXAM_LIMITS.photoEvery} seconds`));
});
