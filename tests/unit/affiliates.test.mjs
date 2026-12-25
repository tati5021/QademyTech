/** The affiliate program (FR-PAY-011): commission, links and statements (UT-AFF-01 to UT-AFF-03). */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { AFFILIATE_TERMS, affiliateLink, affiliateProgramProblems, affiliateTarget, commissionOf, commissionPart, DEFAULT_AFFILIATE_PROGRAM, pastedPath, suspendReasonProblem } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { pdfText } from '../scripts/pdf-text.mjs';

const { statementCsv, statementPdf } = createRequire(import.meta.url)('../../apps/api/dist/modules/commerce/statement.js');

tc('UT-AFF-01', () => {
  assert.deepEqual(DEFAULT_AFFILIATE_PROGRAM, { commissionPct: 10, windowDays: 30, tdsBasisPoints: 200 }, '10%, 30 days and 2% TDS');
  assert.equal(commissionOf(118000, 18000, 10), 10000, 'of the price without GST');
  assert.equal(commissionOf(99, 0, 10), 10, 'rounded to the paisa');
  assert.equal(commissionOf(0, 0, 10), 0);
  assert.equal(commissionOf(50000, 0, 0), 0);
  // A payout of ₹1,000 when ₹600 commission was earned: ₹600 of it is commission; once paid, none of the next one.
  assert.equal(commissionPart(100000, 60000, 0), 60000);
  assert.equal(commissionPart(100000, 60000, 60000), 0);
  assert.equal(commissionPart(20000, 60000, 0), 20000, 'never more than the payout');
  assert.equal(commissionPart(20000, 60000, 90000), 0, 'nor less than nothing');
  assert.deepEqual(affiliateProgramProblems({ commissionPct: 0, windowDays: 1, tdsBasisPoints: 0 }), []);
  assert.deepEqual(affiliateProgramProblems({ commissionPct: 50, windowDays: 90, tdsBasisPoints: 3000 }), []);
  assert.equal(affiliateProgramProblems({ commissionPct: 51, windowDays: 0, tdsBasisPoints: 3001 }).length, 3);
  assert.equal(affiliateProgramProblems({ commissionPct: 10.5, windowDays: '30' }).length, 3);
  assert.equal(suspendReasonProblem('Sends spam emails'), null);
  for (const bad of ['', ' short   ', 'x'.repeat(501), undefined]) assert.match(suspendReasonProblem(bad), /10 to 500/);
});

tc('UT-AFF-02', () => {
  const site = 'https://qademy.example';
  assert.equal(affiliateLink(`${site}/`, 'abcd2345'), `${site}/r/abcd2345`);
  assert.equal(affiliateLink(site, 'abcd2345', '/courses/c-essentials-1'), `${site}/r/abcd2345/courses/c-essentials-1`);
  for (const same of ['/courses', '/courses/c-essentials-1']) assert.equal(affiliateTarget(same), same);
  assert.equal(affiliateTarget('/courses/c-1/?utm=x#top'), '/courses/c-1');
  for (const other of ['', '//evil.example', '/courses//evil.example', '/courses/../admin', '/admin', '/courses/A', 'https://evil.example/courses/x', '/courses/x/gift']) assert.equal(affiliateTarget(other), '/', other);
  assert.equal(pastedPath(site, ` ${site}/courses/c-1?coupon=X `), '/courses/c-1');
  assert.equal(pastedPath(site, '/courses/c-1'), '/courses/c-1');
  assert.equal(pastedPath(site, site), '/');
  for (const bad of ['', 'https://evil.example/courses/c-1', `${site}/admin`, 'http://', '//evil.example/courses/c-1']) assert.equal(pastedPath(site, bad), null, bad);
  assert.ok(AFFILIATE_TERMS.length >= 5 && AFFILIATE_TERMS.every((t) => t.heading && t.text.length > 50));
});

tc('UT-AFF-03', async () => {
  const s = {
    month: '2026-11', open: false, issuedAt: '2026-12-20T06:00:00.000Z', currency: 'INR',
    payer: { name: 'Qademy Learning Private Limited', address: null, gstin: null },
    instructor: { name: 'Asha Rao', email: 'asha@example.com' }, affiliateOnly: true,
    openingMinor: 5000, earnedMinor: 10000, paidMinor: 5000, closingMinor: 10000, sales: [], subscriptions: [], tdsMinor: 100,
    commissions: [{ id: 'c', paidAt: '2026-11-03T06:00:00.000Z', course: 'C essentials', priceMinor: 118000, taxMinor: 18000, pct: 10, earnedMinor: 10000 }],
    payouts: [{ id: 'p', createdAt: '2026-11-15T06:00:00.000Z', paidAt: '2026-11-15T06:00:00.000Z', periodStart: '2026-09-30T18:30:00.000Z', periodEnd: '2026-10-31T18:29:59.000Z', amountMinor: 5000, tdsMinor: 100, netMinor: 4900, status: 'PAID', destination: null }],
  };
  const lines = statementCsv(s).slice(1).split('\r\n');
  assert.equal(lines[2], '"3 Nov 2026","Commission","C essentials (sale from your link)","",10,1180.00,180.00,100.00,,150.00');
  assert.ok(lines[4].endsWith(',100.00'), 'the closing balance');
  const pdf = pdfText(await statementPdf(s));
  for (const want of ['Affiliate', 'sale from your link', '10%', '1,180.00', 'Thank you for sharing Qademy!', 'Commission is a percentage']) assert.ok(pdf.includes(want), want);
  assert.ok(!pdf.includes('teaching'));
});
