/** In-app notifications (FR-NOT-003): suite UT-INB. */
import assert from 'node:assert/strict';
import { safeNotificationLink, unreadBadge } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-INB-01', () => {
  // Only a path on this site is followed; anything that could lead elsewhere is dropped.
  for (const ok of ['/courses/python#announcements', '/learn/x?page=1&question=abc', '/instructor/submissions', ' /account '])
    assert.equal(safeNotificationLink(ok), ok.trim(), ok);
  for (const bad of ['https://evil.example/', '//evil.example/x', '/\\evil.example', 'javascript:alert(1)', 'courses/x', '', '/a b', '/x\nSet-Cookie:y', '/' + 'a'.repeat(2001), null, undefined, 42])
    assert.equal(safeNotificationLink(bad), null, String(bad));
  // The bell's count: as it is up to 99, then 99+.
  assert.deepEqual([0, 1, 9, 99, 100, 1234, -3, 2.7].map(unreadBadge), ['0', '1', '9', '99', '99+', '99+', '0', '2']);
});
