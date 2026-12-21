/** Platform coupons and timed sales (FR-ADM-007): suite UT-SAL. */
import assert from 'node:assert/strict';
import { bestOffer, indiaDayStart, SALE_LIMITS, saleFor, saleProblems, saleState, splitFundedSale, splitSale } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-SAL-01', () => {
  const now = new Date('2026-12-21T20:00:00Z'); // 22 December in India
  const good = { name: ' Diwali sale ', percentOff: 40, firstDay: '2026-12-22', lastDay: '2027-01-05', categories: ['programming'] };
  const known = ['programming', 'data'];
  assert.deepEqual(saleProblems(good, known, now), {});
  assert.deepEqual(saleProblems({ ...good, categories: [] }, known, now), {}, 'every paid course');
  const keys = (s) => Object.keys(saleProblems({ ...good, ...s }, known, now)).sort();
  assert.deepEqual(keys({ name: 'ab' }), ['name']);
  assert.deepEqual(keys({ name: 'x'.repeat(SALE_LIMITS.nameMax + 1) }), ['name']);
  assert.deepEqual(keys({ percentOff: 0 }), ['percentOff']);
  assert.deepEqual(keys({ percentOff: 91 }), ['percentOff']);
  assert.deepEqual(keys({ percentOff: 12.5 }), ['percentOff']);
  assert.deepEqual(keys({ firstDay: '2026-12-21' }), ['firstDay'], 'yesterday in India');
  assert.deepEqual(keys({ firstDay: '2028-01-01', lastDay: '2028-01-02' }), ['firstDay'], 'over a year ahead');
  assert.deepEqual(keys({ lastDay: '2026-12-20' }), ['lastDay'], 'before the first day');
  assert.deepEqual(keys({ lastDay: '2027-03-22' }), ['lastDay'], `over ${SALE_LIMITS.maxDays} days`);
  assert.deepEqual(keys({ lastDay: '2027-03-21' }), [], `${SALE_LIMITS.maxDays} days exactly`);
  assert.deepEqual(keys({ categories: ['nope'] }), ['categories']);
  assert.deepEqual(keys({ categories: ['data', 'data'] }), ['categories']);
});

tc('UT-SAL-02', () => {
  // A day starts at midnight India time.
  assert.equal(indiaDayStart('2026-12-25').toISOString(), '2026-12-24T18:30:00.000Z');
  const end = new Date('2027-01-01');
  const sales = [
    { id: 'all', name: 'All', percentOff: 20, categoryIds: [], endsAt: end },
    { id: 'prog', name: 'Programming', percentOff: 40, categoryIds: ['p'], endsAt: end },
    { id: 'data', name: 'Data', percentOff: 60, categoryIds: ['d'], endsAt: end },
  ];
  assert.equal(saleFor({ priceMinor: 50000, topCategoryId: 'p' }, sales).id, 'prog', 'the biggest discount that covers it');
  assert.equal(saleFor({ priceMinor: 50000, topCategoryId: 'x' }, sales).id, 'all');
  assert.equal(saleFor({ priceMinor: 50000, topCategoryId: null }, sales).id, 'all', 'a course with no category is in "all"');
  assert.equal(saleFor({ priceMinor: 0, topCategoryId: 'p' }, sales), null, 'free courses are never on sale');
  assert.equal(saleFor({ priceMinor: 50000, topCategoryId: 'x' }, sales.slice(1)), null);

  const now = new Date('2026-12-22T00:00:00Z');
  const s = (startsAt, endsAt, endedAt = null) => saleState({ startsAt: new Date(startsAt), endsAt: new Date(endsAt), endedAt: endedAt && new Date(endedAt) }, now);
  assert.equal(s('2026-12-23', '2026-12-30'), 'upcoming');
  assert.equal(s('2026-12-20', '2026-12-30'), 'running');
  assert.equal(s('2026-12-10', '2026-12-21'), 'over');
  assert.equal(s('2026-12-20', '2026-12-30', '2026-12-21'), 'ended');
});

tc('UT-SAL-03', () => {
  // The lower price wins, never both; a tie goes to the sale.
  assert.deepEqual(bestOffer(100000, 30, { percentOff: 20 }), { by: 'sale', discountMinor: 30000 });
  assert.deepEqual(bestOffer(100000, 30, { amountOffMinor: 40000 }), { by: 'coupon', discountMinor: 40000 });
  assert.deepEqual(bestOffer(100000, 30, { percentOff: 30 }), { by: 'sale', discountMinor: 30000 });
  assert.deepEqual(bestOffer(100000, null, { percentOff: 10 }), { by: 'coupon', discountMinor: 10000 });
  assert.deepEqual(bestOffer(100000, null, null), { by: null, discountMinor: 0 });

  // Qademy pays the discount: the instructor's share is of the full price.
  assert.deepEqual(splitFundedSale(60000, 0, 33, 100000, 0), { taxMinor: 0, instructorShareMinor: 33000, platformShareMinor: 27000 });
  // With GST: 18% of ₹600 paid, and of the ₹1,000 full price for the share.
  assert.deepEqual(splitFundedSale(60000, 9153, 50, 100000, 15254), { taxMinor: 9153, instructorShareMinor: 42373, platformShareMinor: 8474 });
  // A big discount: Qademy's part is below nothing.
  assert.deepEqual(splitFundedSale(10000, 0, 70, 100000, 0), { taxMinor: 0, instructorShareMinor: 70000, platformShareMinor: -60000 });
  assert.deepEqual(splitFundedSale(50000, 0, 33, 50000, 0), splitSale(50000, 0, 33), 'no discount: the usual split');
});
