/** Regional prices (FR-PAY-013): suite UT-RGN. */
import assert from 'node:assert/strict';
import { countryName, lowerBy, priceCountryOf, regionProblems, visitorCountry } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-RGN-01', () => {
  const others = [{ name: 'Africa', countries: ['NG', 'KE'] }];
  const good = { name: 'South Asia', countries: ['LK', 'NP'], prices: [{ standardMinor: 100000, priceMinor: 40000 }] };
  const of = (change) => regionProblems({ ...good, ...change }, others, [25000, 100000]);
  assert.deepEqual(of({}), {});
  const price = (priceMinor, standardMinor = 100000) => ({ prices: [{ standardMinor, priceMinor }] });
  for (const [field, change] of [
    ['name', { name: ' ab ' }], ['name', { name: 'africa' }],
    ['countries', { countries: [] }], ['countries', { countries: ['IN'] }], ['countries', { countries: ['LK', 'LK'] }], ['countries', { countries: ['ZZ'] }], ['countries', { countries: ['LK', 'KE'] }],
    ['prices', { prices: [] }], ['prices', price(100000)], ['prices', price(9900)], ['prices', price(40050)], ['prices', price(NaN)], ['prices', price(20000, 30000)], ['prices', { prices: [...good.prices, ...good.prices] }],
  ])
    assert.deepEqual(Object.keys(of(change)), [field], JSON.stringify(change));
  assert.match(of({ countries: ['KE'] }).countries, /Kenya is in Africa already/);
  assert.deepEqual([lowerBy(100000, 50), lowerBy(75000, 33), lowerBy(25000, 60), lowerBy(25000, 61)], [50000, 50000, 10000, 10000]);
  assert.equal(lowerBy(25000, 70), null, 'under the least price');
  assert.equal(countryName('LK'), 'Sri Lanka');
});

tc('UT-RGN-02', () => {
  const lk = { country: 'LK' };
  assert.equal(priceCountryOf(lk, null), 'LK', 'no content network to say');
  assert.equal(priceCountryOf(lk, 'LK'), 'LK');
  assert.equal(priceCountryOf(lk, 'IN'), null, 'a cheaper country chosen at sign-up isn’t enough');
  assert.equal(priceCountryOf({ country: 'IN' }, 'LK'), null, 'nor is travelling to one');
  assert.equal(priceCountryOf({ country: 'IN' }, null), null);
  assert.equal(priceCountryOf({ country: null }, 'LK'), null);
  assert.deepEqual([priceCountryOf(null, 'LK'), priceCountryOf(null, 'IN'), priceCountryOf(null, null)], ['LK', null, null], 'guests');
  const seen = (headers) => visitorCountry((n) => headers[n]);
  assert.deepEqual([seen({}), seen({ 'cf-ipcountry': 'XX' }), seen({ 'cf-ipcountry': 'T1' }), seen({ 'cf-ipcountry': 'nonsense', 'x-vercel-ip-country': 'lk' })], [null, null, 'T1', 'LK']);
});
