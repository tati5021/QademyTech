/** The revenue share rules (FR-PAY-007): suite UT-SHR. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { DEFAULT_SHARE_RATES, gstFromInclusive, sharePctFor, sharePctProblem, splitSale } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-SHR-01', () => {
  // ₹1,180 with 18% GST: ₹180 GST, then half of ₹1,000 each.
  assert.deepEqual(splitSale(118000, 18000, 50), { taxMinor: 18000, instructorShareMinor: 50000, platformShareMinor: 50000 });
  assert.deepEqual(splitSale(49900, 0, 97), { taxMinor: 0, instructorShareMinor: 48403, platformShareMinor: 1497 });
  assert.deepEqual(splitSale(49900, 7612, 0), { taxMinor: 7612, instructorShareMinor: 0, platformShareMinor: 42288 });
  assert.deepEqual(splitSale(49900, 7612, 100), { taxMinor: 7612, instructorShareMinor: 42288, platformShareMinor: 0 });
  for (let price = 1; price <= 200000; price += 97) {
    const gst = gstFromInclusive(price, 18);
    for (const pct of [0, 33, 50, 97, 100]) {
      const s = splitSale(price, gst.cgstMinor + gst.sgstMinor, pct);
      assert.equal(s.taxMinor + s.instructorShareMinor + s.platformShareMinor, price, `${price} at ${pct}% adds up`);
      assert.ok(s.instructorShareMinor >= 0 && s.platformShareMinor >= 0 && Number.isInteger(s.instructorShareMinor));
      assert.ok(Math.abs(s.instructorShareMinor - (gst.taxableMinor * pct) / 100) <= 0.5, 'to the nearest paisa');
    }
  }
});

tc('UT-SHR-02', () => {
  assert.deepEqual(DEFAULT_SHARE_RATES, { STANDARD: 33, INSTRUCTOR_COUPON: 70, AFFILIATE: 50 });
  const rates = { STANDARD: 60, INSTRUCTOR_COUPON: 95, AFFILIATE: 30 };
  assert.deepEqual(['STANDARD', 'INSTRUCTOR_COUPON', 'AFFILIATE'].map((k) => sharePctFor(k, rates, null)), [60, 95, 30]);
  assert.deepEqual(['STANDARD', 'INSTRUCTOR_COUPON', 'AFFILIATE'].map((k) => sharePctFor(k, rates, 70)), [70, 95, 30], 'their own share replaces the standard one only');
  assert.equal(sharePctFor('STANDARD', rates, 0), 0, 'an agreed 0% is a share too');
  for (const good of [0, 1, 50, 100]) assert.equal(sharePctProblem(good), null);
  for (const bad of [-1, 101, 50.5, NaN, '50', null, undefined]) assert.match(sharePctProblem(bad), /whole number from 0 to 100/, String(bad));
});

tc('UT-SHR-04', () => {
  // ₹1,180 with 18% GST leaves ₹1,000 to share, in paise.
  const parts = (kind, own = null) => {
    const s = splitSale(118000, 18000, sharePctFor(kind, DEFAULT_SHARE_RATES, own));
    return [s.instructorShareMinor, s.platformShareMinor];
  };
  assert.deepEqual(parts('STANDARD'), [33000, 67000]);
  assert.deepEqual(parts('INSTRUCTOR_COUPON'), [70000, 30000]);
  assert.deepEqual(parts('AFFILIATE'), [50000, 50000]);
  assert.deepEqual(parts('STANDARD', 45), [45000, 55000], 'a share agreed with the instructor');
});

tc('UT-SHR-03', async () => {
  const { recordSplits } = createRequire(import.meta.url)('../../apps/api/dist/modules/commerce/revenue-share.service.js');
  const teachers = {
    a: { id: 'ann', email: 'ann@example.com', instructorProfile: { revenueSharePct: null } },
    b: { id: 'bob', email: 'bob@example.com', instructorProfile: { revenueSharePct: 70 } },
    house: { id: 'q', email: 'courses@qademy.tech', instructorProfile: null },
  };
  const saved = {};
  const tx = {
    revenueShareRate: { findMany: async () => [{ kind: 'STANDARD', instructorPct: 40 }] },
    course: { findUniqueOrThrow: async ({ where }) => ({ instructor: teachers[where.id] }) },
    orderItem: { update: async ({ where, data }) => void (saved[where.id] = data) },
  };
  // A tax invoice: each course carries its own GST.
  await recordSplits(tx, ['a', 'b', 'house'].map((courseId, i) => ({ id: `i${i}`, courseId, priceMinor: 11800 * (i + 1), saleKind: 'STANDARD' })), [1800, 3600, 5400]);
  assert.deepEqual(saved, {
    i0: { instructorId: 'ann', sharePct: 40, taxMinor: 1800, instructorShareMinor: 4000, platformShareMinor: 6000 },
    i1: { instructorId: 'bob', sharePct: 70, taxMinor: 3600, instructorShareMinor: 14000, platformShareMinor: 6000 },
    i2: { instructorId: null, sharePct: 0, taxMinor: 5400, instructorShareMinor: 0, platformShareMinor: 30000 },
  });
});
