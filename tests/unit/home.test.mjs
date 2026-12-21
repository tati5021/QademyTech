/** The home page's rows (FR-DSC-007) and the wishlist (FR-DSC-006): suites UT-HOM and UT-WSH. */
import assert from 'node:assert/strict';
import { HOME_LIMITS, isNewCourse, pickBestsellers, WISHLIST_LIMITS, WishlistErrorCode } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-HOM-01', () => {
  const sold = [
    { courseId: 'a', sold: 2, learners: 900 },
    { courseId: 'b', sold: 7, learners: 10 },
    { courseId: 'c', sold: 3, learners: 5 },
    { courseId: 'd', sold: 7, learners: 40 },
    { courseId: 'e', sold: 3, learners: 5 },
  ];
  // At least 3 paid purchases; most sold first, then most learners, then by id.
  assert.deepEqual(pickBestsellers(sold), ['d', 'b', 'c', 'e']);
  assert.deepEqual(pickBestsellers(sold, 2), ['d', 'b']);
  assert.deepEqual(pickBestsellers(sold, 10, 7), ['d', 'b']);
  assert.deepEqual(pickBestsellers([]), []);
  assert.deepEqual(pickBestsellers(sold, 0), []);
  // At most 10 get the badge.
  const many = Array.from({ length: 15 }, (_, i) => ({ courseId: `c${String(i).padStart(2, '0')}`, sold: 20 - i }));
  assert.deepEqual(pickBestsellers(many), many.slice(0, 10).map((s) => s.courseId));
  assert.deepEqual([HOME_LIMITS.bestsellers, HOME_LIMITS.bestsellerMinSales, HOME_LIMITS.perRow], [10, 3, 10]);
});

tc('UT-HOM-02', () => {
  const now = new Date('2026-12-21T12:00:00Z');
  const daysAgo = (d) => new Date(now.getTime() - d * 86_400_000);
  assert.equal(isNewCourse(daysAgo(0), now), true);
  assert.equal(isNewCourse(daysAgo(89.9), now), true);
  assert.equal(isNewCourse(daysAgo(90), now), false, 'new for 90 days');
  assert.equal(isNewCourse(daysAgo(200).toISOString(), now), false);
  assert.equal(isNewCourse(null, now), false, 'never published');
  assert.equal(isNewCourse('not a date', now), false);
  assert.equal(isNewCourse(daysAgo(-1), now), false, 'a date in the future');
  assert.equal(isNewCourse(daysAgo(20), now, 14), false);
  assert.deepEqual([HOME_LIMITS.trendingDays, HOME_LIMITS.newDays, HOME_LIMITS.tabs], [30, 90, 6]);
});

tc('UT-WSH-01', () => {
  assert.equal(WISHLIST_LIMITS.max, 200);
  assert.deepEqual(WishlistErrorCode, { NOT_FOUND: 'COURSE_NOT_FOUND', ENROLLED: 'ALREADY_ENROLLED', FULL: 'WISHLIST_FULL' });
});
