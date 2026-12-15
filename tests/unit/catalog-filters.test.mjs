/**
 * Catalog filters (FR-DSC-003): suite UT-FLT. Which courses each price, rating and duration choice keeps, at the edges.
 */
import assert from 'node:assert/strict';
import { tc } from '../scripts/tc.mjs';

tc('UT-FLT-01', async () => {
  const {
    matchesPrice,
    matchesRating,
    matchesDuration,
    DURATION_FILTERS,
    RATING_FILTERS,
    CATALOG_SORTS,
    LANGUAGE_CODE,
  } = await import('@qademy/shared');

  // Price: free is exactly 0.
  assert.deepEqual(
    [
      matchesPrice(0, 'free'),
      matchesPrice(0, 'paid'),
      matchesPrice(1, 'free'),
      matchesPrice(1, 'paid'),
    ],
    [true, false, false, true],
  );

  // Rating: at least the number, and only courses that have ratings.
  assert.equal(matchesRating(4.5, 3, '4.5'), true);
  assert.equal(matchesRating(4.49, 3, '4.5'), false);
  assert.equal(matchesRating(4.49, 3, '4'), true);
  assert.equal(matchesRating(5, 0, '3'), false, 'no ratings yet: never matches');
  assert.deepEqual(
    RATING_FILTERS.map((r) => r.value),
    ['4.5', '4', '3.5', '3'],
  );

  // Duration: from the lower bound up to (not including) the upper one; no study time matches nothing.
  assert.deepEqual(
    DURATION_FILTERS.map((d) => d.value),
    ['0-1', '1-3', '3-6', '6-17', '17+'],
  );
  const bucket = (m) =>
    DURATION_FILTERS.filter((d) => matchesDuration(m, d.value)).map((d) => d.value);
  assert.deepEqual(bucket(0), ['0-1']);
  assert.deepEqual(bucket(59), ['0-1']);
  assert.deepEqual(bucket(60), ['1-3']);
  assert.deepEqual(bucket(359), ['3-6']);
  assert.deepEqual(bucket(360), ['6-17']);
  assert.deepEqual(bucket(17 * 60), ['17+']);
  assert.deepEqual(bucket(100_000), ['17+']);
  assert.deepEqual(bucket(null), []);
  assert.deepEqual(bucket(undefined), []);

  // Sorts and language codes the API accepts.
  assert.deepEqual(
    [...CATALOG_SORTS],
    ['recommended', 'relevance', 'rating', 'newest', 'price-low', 'price-high', 'title'],
  );
  for (const ok of ['en', 'hi', 'pt-BR', 'fil']) assert.ok(LANGUAGE_CODE.test(ok), ok);
  for (const bad of ['EN', 'english', 'e', 'pt-br', 'en_US', ''])
    assert.ok(!LANGUAGE_CODE.test(bad), bad);
});
