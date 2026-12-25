/** Payouts (FR-INS-020) and holding them (FR-ADM-006): suite UT-POUT. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  basisPointsOf,
  DEFAULT_PAYOUT_SETTINGS,
  holdReasonProblem,
  istDay,
  monthOf,
  nextMonth,
  nextRun,
  payoutRulesProblems,
  planPayout,
  previousMonth,
  runCutoff,
  tdsOf,
  tdsRateLabel,
} from '@qademy/shared';
import { pdfText } from '../scripts/pdf-text.mjs';
import { tc } from '../scripts/tc.mjs';

const require = createRequire(import.meta.url);
const { statementCsv, statementPdf } = require('../../apps/api/dist/modules/commerce/statement.js');
const { payoutsAutoRun, razorpayxOutcome, sendPayout } = require('../../apps/api/dist/modules/instructors/payout-provider.js');

tc('UT-POUT-01', () => {
  assert.deepEqual(DEFAULT_PAYOUT_SETTINGS, { minimumMinor: 100000, tdsBasisPoints: 10, payoutDay: 15 }, '₹1,000, 0.1% and the 15th');
  // 0.1% of ₹1,650 is ₹1.65; of ₹1,000.50 it is ₹1.0005, to the paisa ₹1.
  assert.equal(tdsOf(165000, 10), 165);
  assert.equal(tdsOf(100050, 10), 100);
  assert.equal(tdsOf(100000, 1000), 10000, '10%');
  assert.equal(tdsOf(123456, 0), 0);
  for (const amount of [1, 99, 100000, 165000, 99999999]) {
    const tds = tdsOf(amount, 10);
    assert.ok(tds >= 0 && tds <= amount && Number.isInteger(tds), `${amount}: the TDS is whole paise within the payout`);
  }
  assert.equal(tdsRateLabel(10), '0.1%');
  assert.equal(tdsRateLabel(1000), '10%');
  assert.equal(tdsRateLabel(125), '1.25%');
  assert.deepEqual(['0.1', '10', '1.25', ' 2 ', '0'].map(basisPointsOf), [10, 1000, 125, 200, 0]);
  for (const bad of ['', '1.234', '-1', '100', 'abc', '0,1']) assert.ok(Number.isNaN(basisPointsOf(bad)), bad);
});

tc('UT-POUT-02', () => {
  const base = { payableMinor: 165000, minimumMinor: 100000, hasDetails: true, verified: true, held: false };
  assert.deepEqual(planPayout(base), { action: 'pay' });
  assert.deepEqual(planPayout({ ...base, payableMinor: 100000 }), { action: 'pay' }, 'the minimum itself is paid');
  assert.deepEqual(planPayout({ ...base, held: true }), { action: 'hold' });
  assert.deepEqual(planPayout({ ...base, payableMinor: 99999 }), { action: 'skip', why: 'BELOW_MINIMUM' });
  assert.deepEqual(planPayout({ ...base, verified: false }), { action: 'skip', why: 'NOT_VERIFIED' });
  assert.deepEqual(planPayout({ ...base, hasDetails: false, verified: false }), { action: 'skip', why: 'NO_DETAILS' }, 'payout details are asked for first');
  for (const payableMinor of [0, -500]) assert.deepEqual(planPayout({ ...base, payableMinor }), { action: 'skip', why: 'NOTHING_DUE' }, 'nothing owed, or a refund after a payout');
  assert.deepEqual(planPayout({ ...base, payableMinor: 99999, held: true }), { action: 'skip', why: 'BELOW_MINIMUM' }, 'a hold makes no payout below the minimum');
});

tc('UT-POUT-03', () => {
  assert.deepEqual(['2026-12', '2027-01', '2026-03'].map(previousMonth), ['2026-11', '2026-12', '2026-02']);
  assert.deepEqual(['2026-12', '2026-01'].map(nextMonth), ['2027-01', '2026-02']);
  // The November run pays up to midnight at the end of 30 November in India: 18:30 UTC.
  assert.equal(runCutoff('2026-11').toISOString(), '2026-11-30T18:30:00.000Z');
  assert.equal(runCutoff('2026-12').toISOString(), '2026-12-31T18:30:00.000Z');
  // The 15th starts at 18:30 UTC on the 14th.
  assert.equal(istDay(new Date('2026-12-14T18:29:59Z')), 14);
  assert.equal(istDay(new Date('2026-12-14T18:30:00Z')), 15);
  const none = () => false;
  assert.deepEqual(nextRun(new Date('2026-12-14T18:29:59Z'), 15, '2026-12', none), { month: '2026-11', on: '2026-12-15', due: false });
  assert.deepEqual(nextRun(new Date('2026-12-14T18:30:00Z'), 15, '2026-12', none), { month: '2026-11', on: '2026-12-15', due: true });
  assert.deepEqual(nextRun(new Date('2026-12-20T06:00:00Z'), 15, '2026-12', (m) => m === '2026-11'), { month: '2026-12', on: '2027-01-15', due: false }, 'after the run, next month’s');
  assert.deepEqual(nextRun(new Date('2027-01-02T06:00:00Z'), 1, '2027-01', none), { month: '2026-12', on: '2027-01-01', due: true }, 'over the new year');
});

tc('UT-POUT-04', () => {
  assert.deepEqual(payoutRulesProblems(DEFAULT_PAYOUT_SETTINGS), []);
  assert.deepEqual(payoutRulesProblems({ minimumMinor: 100, tdsBasisPoints: 0, payoutDay: 1 }), [], 'the lowest allowed');
  assert.deepEqual(payoutRulesProblems({ minimumMinor: 100_000_000, tdsBasisPoints: 3000, payoutDay: 28 }), [], 'the highest allowed');
  assert.equal(payoutRulesProblems({ minimumMinor: 99, tdsBasisPoints: 3001, payoutDay: 29 }).length, 3, 'each problem is listed');
  assert.equal(payoutRulesProblems({}).length, 3);
  assert.deepEqual(payoutRulesProblems({ minimumMinor: 1000.5, tdsBasisPoints: 10, payoutDay: 15 }), ['Give a minimum payout from ₹1 to ₹10,00,000.']);
  assert.deepEqual(payoutRulesProblems({ minimumMinor: 100000, tdsBasisPoints: '10', payoutDay: 0 }).length, 2);
  assert.equal(holdReasonProblem('Checking a chargeback'), null);
  for (const bad of ['', 'too short', ' '.repeat(20), 'x'.repeat(501), null, 42]) assert.ok(holdReasonProblem(bad), String(bad).slice(0, 20));
});

tc('UT-POUT-05', async () => {
  const payout = { id: 'p', createdAt: '2026-12-15T01:00:00.000Z', paidAt: '2026-12-15T01:00:00.000Z', periodStart: '2026-10-31T18:30:00.000Z', periodEnd: '2026-11-30T18:29:59.000Z', amountMinor: 165000, tdsMinor: 165, netMinor: 164835, status: 'PAID', destination: 'Bank account ••••6789 (HDFC0001234)' };
  const s = {
    month: '2026-12', open: false, issuedAt: '2027-01-02T06:00:00.000Z', currency: 'INR',
    payer: { name: 'Qademy Learning Private Limited', address: null, gstin: null },
    instructor: { name: 'Asha Rao', email: 'asha@example.com' },
    openingMinor: 165000, earnedMinor: 0, paidMinor: 165000, closingMinor: 0, sales: [], subscriptions: [], commissions: [], payouts: [payout], tdsMinor: 165,
  };
  const csv = statementCsv(s).replace(/^\uFEFF/, '').trimEnd().split('\r\n');
  assert.equal(csv.length, 4);
  assert.match(csv[2], /"Payout to Bank account ••••6789 \(HDFC0001234\): INR 1\.65 TDS withheld, INR 1,648\.35 sent"/);
  assert.match(csv[2], /,1650\.00,0\.00$/, 'the whole payout comes off the balance');
  const text = (await pdfText(await statementPdf(s))).replace(/\s+/g, ' ');
  assert.match(text, /INR 1\.65 TDS withheld, INR 1,648\.35 sent/);
  assert.match(text, /INR 1\.65 of them was withheld as TDS against your PAN/);
  const none = await pdfText(await statementPdf({ ...s, payouts: [{ ...payout, tdsMinor: 0, netMinor: 165000 }], tdsMinor: 0 }));
  assert.match(none, /no tax has been deducted in it/);
  assert.doesNotMatch(none, /TDS withheld/);
});

tc('UT-POUT-06', async () => {
  assert.deepEqual(razorpayxOutcome('processed'), { outcome: 'PAID' });
  for (const s of ['queued', 'pending', 'processing', 'scheduled']) assert.deepEqual(razorpayxOutcome(s), { outcome: 'SENT' }, s);
  for (const s of ['failed', 'reversed', 'rejected', 'cancelled']) assert.equal(razorpayxOutcome(s).outcome, 'FAILED', s);
  assert.equal(razorpayxOutcome('reversed', 'Beneficiary bank is down').failureReason, 'Beneficiary bank is down');
  assert.match(razorpayxOutcome('rejected').failureReason, /rejected/);
  // The automatic run: on in production, off elsewhere, unless PAYOUTS_AUTO_RUN says.
  assert.equal(payoutsAutoRun({ NODE_ENV: 'production' }), true);
  assert.equal(payoutsAutoRun({ NODE_ENV: 'development' }), false);
  assert.equal(payoutsAutoRun({ NODE_ENV: 'development', PAYOUTS_AUTO_RUN: 'on' }), true);
  assert.equal(payoutsAutoRun({ NODE_ENV: 'production', PAYOUTS_AUTO_RUN: 'off' }), false);
  // The sandbox pays at once; an account with "fail" in its token refuses.
  const ok = await sendPayout('sandbox:fa_1234', 'BANK', 'p1', 164835, 'Qademy payout 2026-11');
  assert.equal(ok.outcome, 'PAID');
  assert.match(ok.ref, /^sandbox:pout_[0-9a-f]{14}$/);
  const refused = await sendPayout('sandbox:fa_fail01', 'UPI', 'p2', 100, 'x');
  assert.equal(refused.outcome, 'FAILED');
  assert.match(refused.failureReason, /refused/);
  await assert.rejects(sendPayout('unknown:fa_1', 'BANK', 'p3', 100, 'x'), /not with a known provider/);
  assert.equal(monthOf(new Date(runCutoff('2026-11').getTime() - 1000)), '2026-11', 'the period ends in the month paid');
});
