/** Price tiers (FR-INS-010): suite UT-TIER. */
import assert from 'node:assert/strict';
import { coursePriceProblem, DEFAULT_PRICE_TIERS_MINOR, PRICE_TIERS_MAX, priceOptions, priceTierProblem, tierLabel } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

const TIERS = [...DEFAULT_PRICE_TIERS_MINOR];

tc('UT-TIER-01', () => {
  assert.deepEqual(TIERS.map(tierLabel), ['₹250', '₹500', '₹600', '₹750', '₹1,000', '₹1,250', '₹1,500', '₹2,000', '₹2,500', '₹3,000', '₹4,000', '₹5,000']);
  assert.deepEqual([...TIERS].sort((a, b) => a - b), TIERS, 'cheapest first');
  // Every course on Qademy when tiers came in costs one of them.
  for (const price of [50000, 60000, 75000, 125000]) assert.ok(TIERS.includes(price), tierLabel(price));
  assert.equal(tierLabel(10_000_000), '₹1,00,000', 'Indian grouping');
});

tc('UT-TIER-02', () => {
  assert.equal(priceTierProblem(350000, TIERS), null);
  assert.equal(priceTierProblem(10_000, TIERS), null, '₹100, the cheapest a tier can be');
  assert.equal(priceTierProblem(10_000_000, TIERS), null, '₹1,00,000, the dearest');
  for (const bad of [9_900, 10_000_100, 0, -50000]) assert.equal(priceTierProblem(bad, TIERS), 'A tier has to be from ₹100 to ₹1,00,000.', String(bad));
  for (const bad of [123450, 1.5, NaN, '50000', null, undefined]) assert.equal(priceTierProblem(bad, TIERS), 'Give the tier in whole rupees, such as 1500.', String(bad));
  assert.equal(priceTierProblem(50000, TIERS), '₹500 is already a tier.');
  const full = Array.from({ length: PRICE_TIERS_MAX }, (_, i) => (i + 1) * 10_000);
  assert.equal(priceTierProblem(9_000_000, full), `There can be at most ${PRICE_TIERS_MAX} tiers. Remove one first.`);
});

tc('UT-TIER-03', () => {
  assert.equal(coursePriceProblem(0, TIERS), null, 'free');
  assert.equal(coursePriceProblem(75000, TIERS), null, 'a tier');
  assert.equal(coursePriceProblem(49900, TIERS), 'Choose Free or one of Qademy’s price tiers.');
  assert.equal(coursePriceProblem(55000, TIERS, [55000, null]), null, 'a price the course already has');
  assert.equal(coursePriceProblem(55000, TIERS, [60000, undefined]), 'Choose Free or one of Qademy’s price tiers.');

  const plain = priceOptions(TIERS, [75000, null]);
  assert.deepEqual(plain.map((o) => o.label), ['Free', ...TIERS.map(tierLabel)], 'Free, then each tier');
  assert.deepEqual(plain[0], { value: 0, label: 'Free' });
  const kept = priceOptions(TIERS, [55000, 55000, 350000]);
  assert.deepEqual(
    kept.filter((o) => !TIERS.includes(o.value) && o.value).map((o) => o.label),
    ['₹550 (its price now; no longer a tier)', '₹3,500 (its price now; no longer a tier)'],
    'kept prices once each, in price order',
  );
  assert.deepEqual(kept.map((o) => o.value), [...kept.map((o) => o.value)].sort((a, b) => a - b));
  assert.deepEqual(priceOptions([], [0]).map((o) => o.label), ['Free']);
});
