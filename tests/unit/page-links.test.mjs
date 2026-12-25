/** Links to pages of courses (NFR-007, NFR-008): UT-SPD-01. */
import assert from 'node:assert/strict';
import { pageLinks } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-SPD-01', () => {
  const shown = (page, pages) => pageLinks(page, pages).map((n) => n ?? '…').join(' ');
  assert.equal(shown(1, 1), '1');
  assert.equal(shown(1, 2), '1 2');
  assert.equal(shown(1, 42), '1 2 … 42');
  assert.equal(shown(3, 42), '1 2 3 4 … 42');
  assert.equal(shown(4, 42), '1 2 3 4 5 … 42', 'one page left out is shown, not dots');
  assert.equal(shown(20, 42), '1 … 19 20 21 … 42');
  assert.equal(shown(42, 42), '1 … 41 42');
  for (let pages = 1; pages <= 12; pages++) {
    for (let page = 1; page <= pages; page++) {
      const numbers = pageLinks(page, pages).filter((n) => n !== null);
      assert.ok([1, page, pages].every((n) => numbers.includes(n)));
      assert.deepEqual(numbers, [...new Set(numbers)].sort((a, b) => a - b));
    }
  }
});
