/** Prices in the learner's local currency (FR-PAY-003): suite UT-CUR. Amounts, countries, and reading the bank's feed. */
import assert from 'node:assert/strict';
import { tc } from '../scripts/tc.mjs';

tc('UT-CUR-01', async () => {
  const { localPrice, currencyOfCountry, isDisplayCurrency, currencyLabel, LOCAL_CURRENCIES } = await import('@qademy/shared');
  assert.equal(localPrice(49900, 'USD', 0.01), 'US$4.99');
  assert.equal(localPrice(50000, 'EUR', 0.01), '€5.00');
  // Whole numbers from 100 up, also when it only rounds to 100.
  assert.equal(localPrice(1234500, 'AUD', 0.01), 'A$123');
  assert.equal(localPrice(999960, 'USD', 0.01), 'US$100');
  assert.equal(localPrice(999900, 'USD', 0.01), 'US$99.99');
  assert.equal(localPrice(49900, 'JPY', 1.742), 'JP¥869', 'yen have no decimals');
  assert.equal(localPrice(499900, 'IDR', 198.6), 'Rp992,801');
  // Nothing for a free course, too small an amount, or a currency or rate we don't know.
  for (const args of [[0, 'USD', 0.01], [10, 'USD', 0.01], [49900, 'XYZ', 1], [49900, 'INR', 1], [49900, 'toString', 1], [49900, 'USD', NaN], [49900, 'USD', undefined], [49900, 'USD', 0], [49900, 'USD', -1]])
    assert.equal(localPrice(...args), null, args.join(' '));

  assert.equal(currencyOfCountry('US'), 'USD');
  assert.equal(currencyOfCountry('de'), 'EUR');
  assert.equal(currencyOfCountry('AE'), 'AED');
  for (const c of ['IN', 'AQ', 'XX', '', null, undefined]) assert.equal(currencyOfCountry(c), 'INR', String(c));
  const countries = Object.values(LOCAL_CURRENCIES).flatMap((c) => c.countries);
  assert.equal(new Set(countries).size, countries.length, 'no country has two currencies');

  for (const c of ['INR', 'USD', 'NPR']) assert.ok(isDisplayCurrency(c), c);
  for (const c of ['usd', 'XYZ', '', null, 5, 'constructor']) assert.ok(!isDisplayCurrency(c), String(c));
  assert.equal(currencyLabel('USD'), 'US dollar (USD)');
  assert.equal(currencyLabel('INR'), 'Indian rupee (INR)');
});

tc('UT-CUR-02', async () => {
  const { parseEcbRates } = await import('@qademy/shared');
  const feed = (cubes, time = "time='2026-12-22'") => `<gesmes:Envelope><Cube><Cube ${time}>${cubes}</Cube></Cube></gesmes:Envelope>`;
  const cube = (c, r) => `<Cube currency='${c}' rate='${r}'/>`;
  const { asOf, rates } = parseEcbRates(feed(cube('USD', '1.25') + cube('INR', '100') + cube('GBP', '0.8') + cube('XAU', '3')));
  assert.equal(asOf, '2026-12-22');
  const near = (code, want) => assert.ok(Math.abs(rates[code] - want) < 1e-9, `${code}: ${rates[code]}`);
  near('EUR', 0.01);
  near('USD', 0.0125);
  near('GBP', 0.008);
  // Held at a fixed rate to the dollar or the rupee by their own central banks.
  near('AED', 0.0125 * 3.6725);
  near('SAR', 0.0125 * 3.75);
  near('QAR', 0.0125 * 3.64);
  near('NPR', 1.6);
  assert.deepEqual(Object.keys(rates).sort(), ['AED', 'EUR', 'GBP', 'NPR', 'QAR', 'SAR', 'USD'], 'only currencies we show, and none without a rate');

  // Not the feed we know: nothing is taken from it.
  for (const bad of ['', '<html>Sorry</html>', feed(cube('USD', '1.25')), feed(cube('INR', '100')), feed(cube('USD', '1.25') + cube('INR', '0')), feed(cube('USD', '1.25') + cube('INR', '100'), ''), feed(cube('USD', '1.25') + cube('INR', '100'), "time='2026-13-45'")])
    assert.equal(parseEcbRates(bad), null, bad);
});
