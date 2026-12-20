/** The instructor dashboard (FR-INS-017): suite UT-DSH. */
import assert from 'node:assert/strict';
import { addDays, addFigures, bucketKeys, bucketLabel, daysBetween, emptyFigures, ratingLabel, resolvePeriod, todayIn } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

const TODAY = '2026-12-20';
const range = (r) => [r.period, r.from, r.to, r.unit];

tc('UT-DSH-01', () => {
  assert.deepEqual(range(resolvePeriod({ period: '7d' }, TODAY, null)), ['7d', '2026-12-14', TODAY, 'day']);
  assert.deepEqual(range(resolvePeriod({}, TODAY, null)), ['30d', '2026-11-21', TODAY, 'day'], 'the last 30 days to start with');
  assert.deepEqual(range(resolvePeriod({ period: 'nonsense' }, TODAY, null)), ['30d', '2026-11-21', TODAY, 'day']);
  assert.deepEqual(range(resolvePeriod({ period: '90d' }, TODAY, null)), ['90d', '2026-09-22', TODAY, 'day']);
  assert.deepEqual(range(resolvePeriod({ period: '12m' }, TODAY, null)), ['12m', '2026-01-01', TODAY, 'month']);
  assert.deepEqual(range(resolvePeriod({ period: 'all' }, TODAY, '2025-03-05')), ['all', '2025-03-05', TODAY, 'month']);
  assert.deepEqual(range(resolvePeriod({ period: 'all' }, TODAY, null)), ['all', TODAY, TODAY, 'month'], 'nothing yet: today');
  assert.equal(resolvePeriod({ period: 'custom', from: '2026-09-20', to: TODAY }, TODAY, null).unit, 'day', '92 days, day by day');
  assert.equal(resolvePeriod({ period: 'custom', from: '2026-09-19', to: TODAY }, TODAY, null).unit, 'month', '93 days, month by month');
  for (const p of ['7d', '30d', '90d']) assert.equal(daysBetween(resolvePeriod({ period: p }, TODAY, null).from, TODAY), parseInt(p, 10));
  // 20:00 UTC on 20 December is the 21st in India and still the 20th in New York.
  const at = new Date('2026-12-20T20:00:00Z');
  assert.equal(todayIn('Asia/Kolkata', at), '2026-12-21');
  assert.equal(todayIn('America/New_York', at), '2026-12-20');
});

tc('UT-DSH-02', () => {
  const custom = (from, to) => resolvePeriod({ period: 'custom', from, to }, TODAY, null);
  assert.deepEqual(custom(undefined, undefined), { problem: 'Choose both dates.' });
  assert.deepEqual(custom('2026-02-30', '2026-03-01'), { problem: 'Choose both dates.' }, 'no 30 February');
  assert.deepEqual(custom('2026-1-1', '2026-03-01'), { problem: 'Choose both dates.' });
  assert.deepEqual(custom('2026-03-02', '2026-03-01'), { problem: 'The first date has to be on or before the last.' });
  assert.deepEqual(custom('2026-12-21', '2026-12-25'), { problem: 'The first date can’t be in the future.' });
  assert.deepEqual(custom('2016-01-01', '2026-12-01'), { problem: 'Choose at most 10 years.' });
  assert.deepEqual(range(custom('2026-12-01', '2027-01-31')), ['custom', '2026-12-01', TODAY, 'day'], 'an end after today is cut to today');
  assert.deepEqual(range(custom(TODAY, TODAY)), ['custom', TODAY, TODAY, 'day'], 'one day');
});

tc('UT-DSH-03', () => {
  assert.deepEqual(bucketKeys('2028-02-27', '2028-03-02', 'day'), ['2028-02-27', '2028-02-28', '2028-02-29', '2028-03-01', '2028-03-02'], 'a leap day');
  assert.deepEqual(bucketKeys('2026-11-15', '2027-02-03', 'month'), ['2026-11', '2026-12', '2027-01', '2027-02'], 'across a year end');
  assert.equal(bucketKeys('2026-01-01', '2026-12-31', 'day').length, 365);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(bucketLabel('2028-02-29'), '29 Feb 2028');
  assert.equal(bucketLabel('2026-12'), 'Dec 2026');
  assert.equal(ratingLabel(9, 2), '4.5');
  assert.equal(ratingLabel(12, 3), '4.0');
  assert.equal(ratingLabel(0, 0), '–');
  const f = addFigures(addFigures(emptyFigures(), { enrolments: 2, earnedMinor: 33000 }), { enrolments: 1, reviews: 1, ratingSum: 5 });
  assert.deepEqual(f, { enrolments: 3, sales: 0, earnedMinor: 33000, salesMinor: 0, reviews: 1, ratingSum: 5 });
});
