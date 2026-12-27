/** Subscriptions (FR-PAY-008, FR-PAY-009): suite UT-SUB. */
import assert from 'node:assert/strict';
import { accruedMinor, canPaySubscription, canTurnOnRenewal, DEFAULT_SUBSCRIPTION_RULES, graceEnd, monthRange, poolOf, renewalReminderDue, renewedPeriodEnd, saleFor, splitPool, subscriptionPeriodEnd, subscriptionRulesProblems } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

const ist = (s) => new Date(`${s}+05:30`);

tc('UT-SUB-01', () => {
  assert.deepEqual(subscriptionRulesProblems(DEFAULT_SUBSCRIPTION_RULES), []);
  assert.equal(DEFAULT_SUBSCRIPTION_RULES.open, false, 'nothing is on sale at placeholder prices');
  assert.equal(subscriptionRulesProblems({}).length, 4, 'every problem at once');
  const of = (change) => subscriptionRulesProblems({ ...DEFAULT_SUBSCRIPTION_RULES, ...change });
  for (const bad of [{ monthlyMinor: 49950 }, { monthlyMinor: 0 }, { annualMinor: 49900 * 12 + 100 }, { annualMinor: 49800 }, { poolPct: 101 }, { poolPct: 33.5 }, { open: 'yes' }]) assert.equal(of(bad).length, 1, JSON.stringify(bad));

  // The same time a month or a year later in India, or the month's last day.
  const end = (from, plan) => subscriptionPeriodEnd(ist(from), plan).toISOString();
  assert.equal(end('2026-12-24T10:00:00', 'MONTHLY'), ist('2027-01-24T10:00:00').toISOString());
  assert.equal(end('2027-01-31T00:30:00', 'MONTHLY'), ist('2027-02-28T00:30:00').toISOString(), 'the day in India, not in UTC');
  assert.equal(end('2028-02-29T10:00:00', 'ANNUAL'), ist('2029-02-28T10:00:00').toISOString());

  // At most one period ahead.
  const now = ist('2026-12-24T10:00:00');
  assert.equal(canPaySubscription(null, now), true);
  assert.equal(canPaySubscription(ist('2027-01-24T10:00:00'), now), true, 'just paid for a month: the next one can be paid');
  assert.equal(canPaySubscription(ist('2027-02-24T10:00:00'), now), false);
  assert.equal(canPaySubscription(ist('2026-12-01T10:00:00'), now), true, 'ended');
});

tc('UT-SUB-02', () => {
  // A payment's months add up to it exactly, whatever the amount.
  const [start, end] = [ist('2026-12-24T10:00:00'), ist('2027-12-24T10:00:00')];
  for (const amount of [211441, 99999, 1, 0]) {
    let sum = 0;
    for (let i = 0; i < 13; i++) {
      const m = `${2026 + (i > 0 ? 1 : 0)}-${String(i ? i : 12).padStart(2, '0')}`;
      const r = monthRange(m);
      const part = accruedMinor(amount, start, end, r.end) - accruedMinor(amount, start, end, r.start);
      assert.ok(part >= 0);
      sum += part;
    }
    assert.equal(sum, amount);
  }
  assert.equal(accruedMinor(100, start, end, new Date(0)), 0, 'nothing before it starts');
  assert.equal(poolOf(42288, 50), 21144);

  const amounts = (pool, days) => splitPool(pool, days.map((d) => ({ days: d }))).map((p) => p.amountMinor);
  assert.deepEqual(amounts(50000, [3, 1]), [37500, 12500]);
  assert.deepEqual(amounts(100, [1, 1, 1]), [34, 33, 33], 'the odd paisa goes to one of them');
  assert.deepEqual(amounts(101, [2, 1]), [67, 34], 'the largest remainder first');
  assert.deepEqual(amounts(500, [0, 0]), [0, 0], 'nobody learned: nothing is given out');
  assert.deepEqual(amounts(500, []), []);
});

tc('UT-SUB-03', () => {
  const now = ist('2026-12-24T10:00:00');
  const due = (plan, until, cancelled = false) => renewalReminderDue({ plan, accessUntil: ist(until), cancelled }, now);
  assert.equal(due('MONTHLY', '2026-12-27T10:00:00'), true);
  assert.equal(due('MONTHLY', '2026-12-28T10:00:00'), false);
  assert.equal(due('ANNUAL', '2027-01-07T10:00:00'), true, 'two weeks for a year');
  assert.equal(due('ANNUAL', '2027-01-08T10:00:00'), false);
  assert.equal(due('MONTHLY', '2026-12-25T10:00:00', true), false, 'cancelled');
  assert.equal(due('MONTHLY', '2026-12-23T10:00:00'), false, 'ended');

  // A course whose instructor hasn't opted in is in no sale (FR-INS-012).
  const sales = [{ id: 'all', name: 'All', percentOff: 20, categoryIds: [], endsAt: now }];
  assert.equal(saleFor({ priceMinor: 50000, topCategoryId: null, inSales: false }, sales), null);
  assert.equal(saleFor({ priceMinor: 50000, topCategoryId: null, inSales: true }, sales).id, 'all');
});

tc('UT-SUB-04', () => {
  const start = ist('2027-01-31T10:00:00');
  const ours = ist('2027-02-28T10:00:00');
  const end = (gateway) => renewedPeriodEnd(start, 'MONTHLY', gateway).toISOString();
  assert.equal(end(null), ours.toISOString());
  assert.equal(end(ist('2027-03-03T00:00:00')), ist('2027-03-03T00:00:00').toISOString(), 'the day Razorpay charges again');
  for (const odd of ['2027-01-31T10:00:00', '2028-01-31T10:00:00']) assert.equal(end(ist(odd)), ours.toISOString(), 'one that makes no sense');
  assert.equal(graceEnd(ours).toISOString(), ist('2027-03-04T10:00:00').toISOString());
  assert.equal(canTurnOnRenewal(ours, ist('2027-02-26T10:00:00')), true);
  assert.equal(canTurnOnRenewal(ours, ist('2027-02-26T10:00:01')), false, 'too late to tell the bank first');
});
