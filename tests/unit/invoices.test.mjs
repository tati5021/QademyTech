/** Invoice rules and PDFs (FR-PAY-004, FR-DSH-003): suite UT-INV. */
import assert from 'node:assert/strict';
import { pdfText } from '../scripts/pdf-text.mjs';
import { tc } from '../scripts/tc.mjs';

tc('UT-INV-01', async () => {
  const { gstFromInclusive, financialYear, taxInvoiceNumber, isGstin, rupeesInWords, numberInWords } = await import('@qademy/shared');
  // 18% GST inside ₹499: taxable 422.88 + 38.06 + 38.06.
  assert.deepEqual(gstFromInclusive(49900, 18), { taxableMinor: 42288, cgstMinor: 3806, sgstMinor: 3806 });
  for (let amount = 1; amount <= 300000; amount += 37) {
    const g = gstFromInclusive(amount, 18);
    assert.equal(g.taxableMinor + g.cgstMinor + g.sgstMinor, amount, `parts add up for ${amount}`);
    assert.ok(Math.abs(g.cgstMinor - g.sgstMinor) <= 1, 'CGST and SGST differ by at most a paisa');
    assert.ok(Math.abs((g.cgstMinor + g.sgstMinor) - g.taxableMinor * 0.18) <= 1, `GST is 18% of the taxable value for ${amount}`);
  }
  assert.deepEqual(gstFromInclusive(49900, 0), { taxableMinor: 49900, cgstMinor: 0, sgstMinor: 0 });
  // The financial year turns at midnight on 1 April, India time.
  assert.equal(financialYear(new Date('2026-12-13T10:00:00Z')), '2026-27');
  assert.equal(financialYear(new Date('2027-03-31T18:29:00Z')), '2026-27');
  assert.equal(financialYear(new Date('2027-03-31T18:31:00Z')), '2027-28');
  assert.equal(taxInvoiceNumber('2026-27', 41), 'QA/26-27/00041');
  assert.ok(taxInvoiceNumber('2099-00', 99999).length <= 16, 'GST invoice numbers have at most 16 characters');
  assert.ok(isGstin('29AABCU9603R1ZM'));
  for (const bad of ['29AABCU9603R1Z', '29aabcu9603r1zm', '99AABCU9603R1ZM', '29AABCU9603R0ZM', '']) assert.ok(!isGstin(bad), bad);
  assert.equal(rupeesInWords(49900), 'Rupees Four Hundred Ninety-Nine Only');
  assert.equal(rupeesInWords(49950), 'Rupees Four Hundred Ninety-Nine and Fifty Paise Only');
  assert.equal(numberInWords(12345678), 'One Crore Twenty-Three Lakh Forty-Five Thousand Six Hundred Seventy-Eight');
});

tc('UT-INV-02', async () => {
  const { issueInvoice } = await import('../../apps/api/dist/modules/commerce/invoice.js');
  const { invoicePdf } = await import('../../apps/api/dist/modules/commerce/invoice-pdf.js');
  const { invoicePayment } = await import('@qademy/shared');
  const keys = ['SELLER_LEGAL_NAME', 'SELLER_ADDRESS', 'SELLER_STATE_NAME', 'SELLER_GSTIN', 'GST_RATE_PCT', 'INVOICE_SAC'];
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  let serial = 40;
  const tx = { invoiceCounter: { upsert: async (q) => ((serial += 1), { financialYear: q.where.financialYear, last: serial }) } };
  const order = {
    id: 'cmorder0000000000000001',
    totalMinor: 99800,
    currency: 'INR',
    invoiceNumber: 'QAD-20261213-00000001',
    paymentDetail: 'UPI (PhonePe)',
    paidAt: new Date('2026-12-13T06:00:00Z'),
    user: { name: 'Ada Lovelace', email: 'ada@example.com' },
    items: [
      { priceMinor: 49900, course: { title: 'Python for complete beginners: a very long course title that has to wrap onto a second line' } },
      { priceMinor: 49900, course: { title: 'C essentials' } },
    ],
  };
  try {
    // With a GSTIN: a numbered tax invoice with the GST taken out of the prices.
    Object.assign(process.env, { SELLER_LEGAL_NAME: 'Qademy Learning Private Limited', SELLER_ADDRESS: '12 MG Road|Bengaluru 560001', SELLER_STATE_NAME: 'Karnataka', SELLER_GSTIN: '29AABCU9603R1ZM' });
    delete process.env.GST_RATE_PCT;
    delete process.env.INVOICE_SAC;
    const inv = await issueInvoice(tx, order);
    assert.equal(inv.kind, 'tax-invoice');
    assert.equal(inv.number, 'QA/26-27/00041');
    assert.equal(inv.receiptNumber, order.invoiceNumber);
    assert.equal(inv.seller.stateCode, '29', 'the state code comes from the GSTIN');
    assert.deepEqual(inv.placeOfSupply, { stateName: 'Karnataka', stateCode: '29' });
    assert.equal(inv.ratePct, 18);
    assert.deepEqual(inv.totals, { amountMinor: 99800, taxableMinor: 84576, cgstMinor: 7612, sgstMinor: 7612 });
    assert.equal(inv.lines[0].sac, '999293');
    assert.equal((await issueInvoice(tx, order)).number, 'QA/26-27/00042', 'the next invoice takes the next number');

    const payment = invoicePayment({ ...order, status: 'PAID', gateway: 'RAZORPAY', gatewayOrderRef: 'order_NjX2bVq3k9Lm4P', gatewayPaymentRef: 'pay_NjX2fT8rQwE5yZ', paymentMethod: 'upi' });
    assert.deepEqual(payment, {
      status: 'Paid',
      paidAt: '2026-12-13T06:00:00.000Z',
      amountMinor: 99800,
      currency: 'INR',
      method: 'UPI (PhonePe)',
      paymentId: 'pay_NjX2fT8rQwE5yZ',
      gatewayOrderId: 'order_NjX2bVq3k9Lm4P',
      processedBy: 'Razorpay',
    });
    const text = pdfText(await invoicePdf(inv, payment));
    for (const want of ['TAX INVOICE', 'QA/26-27/00041', 'GSTIN: 29AABCU9603R1ZM', 'Karnataka (29)', 'Ada Lovelace', 'CGST 9%', '845.76', '76.12', '998.00', 'Rupees Nine Hundred Ninety-Eight Only', 'Prices include GST.',
      'Payment details', 'Paid on', '13 December 2026, 11:30 am IST', 'INR 998.00', 'UPI (PhonePe)', 'pay_NjX2fT8rQwE5yZ', 'order_NjX2bVq3k9Lm4P', 'Processed by', 'Razorpay', 'PAID', 'qademy.tech', 'Thank you for learning with Qademy!']) {
      assert.ok(text.includes(want), `the tax invoice shows "${want}"`);
    }
    assert.ok(text.split('\n').filter((l) => l === 'qademy.tech').length >= 30, 'qademy.tech is repeated across the page');
    const title = order.items[0].course.title;
    assert.ok(text.split('\n').join(' ').includes(title), 'the whole title is there');
    assert.ok(!text.split('\n').some((l) => l.includes(title)), 'long titles wrap onto more lines');

    // Without a GSTIN (or with a malformed one): a receipt, no GST, no invoice number taken.
    process.env.SELLER_GSTIN = 'not-a-gstin';
    const before = serial;
    const receipt = await issueInvoice(tx, order);
    assert.equal(receipt.kind, 'receipt');
    assert.equal(receipt.number, order.invoiceNumber);
    assert.equal(serial, before, 'receipts take no tax invoice number');
    assert.deepEqual(receipt.totals, { amountMinor: 99800, taxableMinor: 99800, cgstMinor: 0, sgstMinor: 0 });
    // Without a recorded method the method name is used; the test checkout says it was no real payment; long IDs are kept whole.
    const longId = `sandbox_pay_${'f'.repeat(40)}`;
    const sandboxPay = invoicePayment({ ...order, status: 'PARTIALLY_REFUNDED', gateway: 'SANDBOX', gatewayOrderRef: null, gatewayPaymentRef: longId, paymentMethod: 'netbanking', paymentDetail: null });
    assert.equal(sandboxPay.method, 'Net banking');
    assert.equal(sandboxPay.status, 'Paid (partly refunded)');
    const rtext = pdfText(await invoicePdf({ ...receipt, buyer: { name: 'प्रिया Sharma', email: null } }, sandboxPay));
    for (const want of ['Payment details', 'Paid (partly refunded)', 'Net banking', longId, 'Qademy test checkout (no real payment)']) assert.ok(rtext.includes(want), `the receipt shows "${want}"`);
    assert.ok(pdfText(await invoicePdf(receipt)).includes('Paid with: UPI (PhonePe)'), 'without payment details, the method alone');
    assert.ok(rtext.includes('RECEIPT') && rtext.includes('Not a tax invoice'));
    assert.ok(!rtext.includes('CGST'), 'no GST lines on a receipt');
    assert.ok(rtext.includes('?????? Sharma'), 'any name can go on the PDF');
  } finally {
    for (const k of keys) if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});
