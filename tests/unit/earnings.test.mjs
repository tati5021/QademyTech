/** Instructor earnings and statements (FR-INS-019): suite UT-ERN. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { isMonth, monthLabel, monthOf, monthRange, withBalances } from '@qademy/shared';
import { pdfText } from '../scripts/pdf-text.mjs';
import { tc } from '../scripts/tc.mjs';

const { statementCsv, statementPdf } = createRequire(import.meta.url)('../../apps/api/dist/modules/commerce/statement.js');

const sale = (extra = {}) => ({ id: 's', paidAt: '2026-11-03T06:00:00.000Z', course: 'C essentials', kind: 'STANDARD', sharePct: 33, priceMinor: 118000, taxMinor: 18000, earnedMinor: 33000, ...extra });
const payout = (extra = {}) => ({
  id: 'p', createdAt: '2026-11-05T06:00:00.000Z', paidAt: '2026-11-05T06:00:00.000Z', periodStart: '2026-09-30T18:30:00.000Z', periodEnd: '2026-10-31T18:29:59.000Z',
  amountMinor: 20000, status: 'PAID', destination: 'Bank account ••••6789 (HDFC0001234)', ...extra,
});
const statement = (extra = {}) => ({
  month: '2026-11', open: false, issuedAt: '2026-12-20T06:00:00.000Z', currency: 'INR',
  payer: { name: 'Qademy Learning Private Limited', address: '12 MG Road|Bengaluru 560001', gstin: '29AABCU9603R1ZM' },
  instructor: { name: 'Asha Rao', email: 'asha@example.com' },
  openingMinor: 25000, earnedMinor: 103000, paidMinor: 20000, closingMinor: 108000,
  sales: [sale(), sale({ id: 's2', paidAt: '2026-11-09T06:00:00.000Z', course: '=SUM(A1), "quoted"', kind: 'INSTRUCTOR_COUPON', sharePct: 70, earnedMinor: 70000 })],
  subscriptions: [],
  commissions: [],
  payouts: [payout()],
  ...extra,
});

tc('UT-ERN-01', () => {
  for (const good of ['2026-01', '2026-12', '2031-09']) assert.ok(isMonth(good), good);
  for (const bad of ['2026-00', '2026-13', '2026-1', '1999-01', '2026-12-01', '', null, 202612]) assert.ok(!isMonth(bad), String(bad));
  // Midnight in India is 18:30 UTC the day before.
  assert.equal(monthOf(new Date('2026-10-31T18:29:59.999Z')), '2026-10');
  assert.equal(monthOf(new Date('2026-10-31T18:30:00.000Z')), '2026-11');
  assert.equal(monthOf(new Date('2026-12-31T18:30:00.000Z')), '2027-01');
  for (const m of ['2026-02', '2026-12', '2028-02']) {
    const { start, end } = monthRange(m);
    assert.equal(monthOf(start), m, 'starts in the month');
    assert.equal(monthOf(new Date(end.getTime() - 1)), m, 'ends in the month');
    assert.notEqual(monthOf(end), m);
    assert.notEqual(monthOf(new Date(start.getTime() - 1)), m);
  }
  assert.equal(monthLabel('2026-12'), 'December 2026');
  assert.equal(monthLabel('2027-01'), 'January 2027');
});

tc('UT-ERN-02', () => {
  const months = withBalances([
    { month: '2026-09', sales: 2, earnedMinor: 50001, paidMinor: 0 },
    { month: '2026-10', sales: 0, earnedMinor: 0, paidMinor: 50001 },
    { month: '2026-12', sales: 1, earnedMinor: 300, paidMinor: 0 },
  ]);
  assert.deepEqual(months.map((m) => m.balanceMinor), [50001, 0, 300]);
  assert.deepEqual(withBalances([]), []);
});

tc('UT-ERN-03', async () => {
  const pdf = await statementPdf(statement());
  assert.equal(Buffer.from(pdf).subarray(0, 5).toString(), '%PDF-');
  const shown = pdfText(pdf);
  for (const want of [
    'EARNINGS STATEMENT', 'November 2026', 'Qademy Learning Private Limited', 'GSTIN: 29AABCU9603R1ZM', 'Asha Rao', 'asha@example.com',
    'Opening balance', 'INR 250.00', 'INR 1,030.00', 'INR 200.00', 'Closing balance', 'INR 1,080.00',
    'C essentials', '33%', '1,180.00', '180.00', '330.00', '70%', '700.00', '-200.00', '****6789',
  ]) assert.ok(shown.includes(want), `the PDF shows "${want}"`);
  assert.ok(!shown.includes('?'), 'every character can be shown');
  assert.ok(!shown.includes('so far'));
  assert.ok(shown.indexOf('C essentials') < shown.indexOf('-200.00') && shown.indexOf('-200.00') < shown.indexOf('700.00'), 'oldest first');

  const open = pdfText(await statementPdf(statement({ open: true, sales: [], payouts: [], earnedMinor: 0, paidMinor: 0, closingMinor: 25000 })));
  for (const want of ['November 2026, so far', 'Balance so far', 'No sales or payouts in this month.', 'can still change']) assert.ok(open.includes(want), want);

  // A busy month: every sale is there, over several pages.
  const many = Array.from({ length: 120 }, (_, i) => sale({ id: `s${i}`, course: `Course number ${i} with a rather long title that needs a second line in the table`, paidAt: new Date(Date.UTC(2026, 10, 2, 0, i)).toISOString() }));
  const long = pdfText(await statementPdf(statement({ sales: many })));
  for (let i = 0; i < 120; i++) assert.ok(long.includes(`Course number ${i} `), `sale ${i}`);
  assert.match(long, /Page 2 of \d/);
  assert.ok(long.includes('Earnings statement, November 2026, continued'));
});

tc('UT-ERN-04', () => {
  const csv = statementCsv(statement());
  assert.equal(csv.charCodeAt(0), 0xfeff, 'starts with a byte order mark, so Excel reads it as UTF-8');
  const lines = csv.slice(1).trimEnd().split('\r\n');
  assert.equal(lines.length, 6, 'headings, opening, three entries, closing');
  assert.ok(lines[0].startsWith('"Date (India)","Type","Description"'));
  assert.equal(lines[1], '"","Opening balance","November 2026","",,,,,,250.00');
  assert.equal(lines[2], '"3 Nov 2026","Sale","C essentials","Standard sale",33,1180.00,180.00,330.00,,580.00');
  assert.equal(lines[3], '"5 Nov 2026","Payout","Payout to Bank account ••••6789 (HDFC0001234)","",,,,,200.00,380.00');
  assert.ok(lines[4].includes('"\'=SUM(A1), ""quoted"""'), 'a title that looks like a formula is not run');
  assert.ok(lines[4].endsWith('70,1180.00,180.00,700.00,,1080.00'));
  assert.equal(lines[5], '"","Closing balance","November 2026","",,,,,,1080.00');
});

tc('UT-ERN-05', async () => {
  // Courses are taught in Indian languages too: the CSV keeps their titles as they are.
  const indian = statement({ sales: [sale({ course: 'हिन्दी में Python' }), sale({ id: 's2', course: 'தமிழ், "அடிப்படை"' })], payouts: [], openingMinor: 0, earnedMinor: 66000, paidMinor: 0, closingMinor: 66000 });
  const lines = statementCsv(indian).split('\r\n');
  assert.ok(lines[2].includes('"हिन्दी में Python"'));
  assert.ok(lines[3].includes('"தமிழ், ""அடிப்படை"""'));
  // So does the PDF.
  const shown = pdfText(await statementPdf(indian));
  for (const want of ['हिन्दी में', 'Python', 'தமிழ்', 'அடிப்படை', '330.00', 'INR 660.00']) assert.ok(shown.includes(want), want);
  assert.ok(!shown.includes('?'), 'no letter is missing');

  // From one paisa to crores, written out in full.
  const big = statementCsv(statement({ sales: [sale({ earnedMinor: 1 })], payouts: [], openingMinor: 1234567890, earnedMinor: 1, paidMinor: 0, closingMinor: 1234567891 })).trimEnd().split('\r\n');
  assert.ok(big[1].endsWith(',12345678.90') && big[2].endsWith(',0.01,,12345678.91') && big[3].endsWith(',12345678.91'));
});
