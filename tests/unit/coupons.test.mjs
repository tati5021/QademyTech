/** Coupons (FR-INS-011, FR-PAY-005): suite UT-CPN. */
import assert from 'node:assert/strict';
import {
  COUPON_LIMITS,
  couponDiscountLabel,
  couponDiscountMinor,
  couponEndsAt,
  couponLastDay,
  couponProblems,
  couponState,
  indiaToday,
  isCouponCode,
  normalizeCouponCode,
} from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-CPN-01', () => {
  assert.equal(normalizeCouponCode('  python-50 '), 'PYTHON-50');
  for (const ok of ['PYTHON-50', 'LAUNCH2027', 'ABCD', 'A1-B2-C3', 'X'.repeat(COUPON_LIMITS.codeMax)]) assert.ok(isCouponCode(ok), ok);
  for (const bad of ['ABC', 'X'.repeat(COUPON_LIMITS.codeMax + 1), '-ABCD', 'ABCD-', 'AB--CD', 'AB CD', 'python', 'ÄBCD', 'AB_CD', '']) {
    assert.ok(!isCouponCode(bad), `${bad} is refused`);
  }
});

tc('UT-CPN-02', () => {
  // Percentages are taken in whole rupees, rounded down.
  assert.equal(couponDiscountMinor(49900, { percentOff: 20 }), 9900, '20% of ₹499 is ₹99.80: ₹99');
  assert.equal(couponDiscountMinor(100000, { percentOff: 50 }), 50000);
  assert.equal(couponDiscountMinor(100000, { amountOffMinor: 25000 }), 25000);
  // Whatever the coupon, at least ₹1 is paid.
  assert.equal(couponDiscountMinor(50000, { amountOffMinor: 60000 }), 49900);
  assert.equal(couponDiscountMinor(50000, { percentOff: 100 }), 49900);
  assert.equal(couponDiscountMinor(100, { percentOff: 50 }), 0, 'nothing off ₹1');
  assert.equal(couponDiscountLabel({ percentOff: 20 }), '20% off');
  assert.equal(couponDiscountLabel({ amountOffMinor: 150000 }), '₹1,500 off');
});

tc('UT-CPN-03', () => {
  const now = new Date('2026-12-21T20:00:00Z'); // 22 December, 1:30 am in India
  assert.equal(indiaToday(now), '2026-12-22');
  // A coupon's last day ends at midnight India time.
  const ends = couponEndsAt('2026-12-31');
  assert.equal(ends.toISOString(), '2026-12-31T18:30:00.000Z');
  assert.equal(couponLastDay(ends), '2026-12-31');
  assert.equal(couponEndsAt('2026-02-30'), null, 'no such day');
  assert.equal(couponEndsAt('31/12/2026'), null);

  const good = { courseSlug: 'x', code: 'python-50', percentOff: 20, lastDay: '2027-01-31', maxUses: 100 };
  assert.deepEqual(couponProblems(good, 49900, now), {});
  assert.deepEqual(couponProblems({ ...good, percentOff: null, amountOffMinor: 10000 }, 49900, now), {});
  const keys = (c, price = 49900) => Object.keys(couponProblems({ ...good, ...c }, price, now)).sort();
  assert.deepEqual(keys({ code: 'AB' }), ['code']);
  assert.deepEqual(keys({ amountOffMinor: 10000 }), ['discount'], 'not both');
  assert.deepEqual(keys({ percentOff: null }), ['discount'], 'one of them');
  assert.deepEqual(keys({ percentOff: 91 }), ['discount']);
  assert.deepEqual(keys({ percentOff: 12.5 }), ['discount']);
  assert.deepEqual(keys({ percentOff: null, amountOffMinor: 10050 }), ['discount'], 'whole rupees');
  assert.deepEqual(keys({ percentOff: null, amountOffMinor: 49900 }), ['discount'], 'leaves less than ₹1');
  assert.deepEqual(keys({ lastDay: '2026-12-21' }), ['lastDay'], 'yesterday in India');
  assert.deepEqual(keys({ lastDay: '2026-12-22' }), [], 'today is fine');
  assert.deepEqual(keys({ lastDay: '2027-12-23' }), ['lastDay'], 'over a year ahead');
  assert.deepEqual(keys({ maxUses: 0 }), ['maxUses']);
  assert.deepEqual(keys({ maxUses: COUPON_LIMITS.maxUses + 1 }), ['maxUses']);

  const base = { endedAt: null, expiresAt: new Date('2027-01-01'), usedCount: 0, maxUses: 2 };
  assert.equal(couponState(base, now), 'running');
  assert.equal(couponState({ ...base, usedCount: 2 }, now), 'used-up');
  assert.equal(couponState({ ...base, expiresAt: now }, now), 'expired');
  assert.equal(couponState({ ...base, usedCount: 2, endedAt: now }, now), 'ended');
});
