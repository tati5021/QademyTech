/** Invoice rules and PDFs (FR-PAY-004, FR-DSH-003): suite UT-INV. */
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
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
    assert.ok(rtext.includes('प्रिया') && rtext.includes('Sharma') && !rtext.includes('?'), 'a name in another script is printed as it is written');
  } finally {
    for (const k of keys) if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

/** A one-course order, paid at `paidAt`, for issuing invoices without a database. */
const orderPaidAt = (paidAt, priceMinor = 49900) => ({
  id: 'cmorder0000000000000002',
  totalMinor: priceMinor,
  currency: 'INR',
  invoiceNumber: 'QAD-20270331-00000002',
  paymentDetail: 'Card (Visa •••• 4242)',
  paidAt: new Date(paidAt),
  user: { name: 'Grace Hopper', email: 'grace@example.com' },
  items: [{ priceMinor, course: { title: 'C essentials' } }],
});
/** Counters kept per financial year, like the InvoiceCounter table. */
const counterTx = () => {
  const last = new Map();
  return { invoiceCounter: { upsert: async (q) => (last.set(q.where.financialYear, (last.get(q.where.financialYear) ?? 0) + 1), { last: last.get(q.where.financialYear) }) } };
};
const SELLER_KEYS = ['SELLER_LEGAL_NAME', 'SELLER_ADDRESS', 'SELLER_STATE_NAME', 'SELLER_GSTIN', 'GST_RATE_PCT', 'INVOICE_SAC'];
async function withSeller(env, fn) {
  const saved = Object.fromEntries(SELLER_KEYS.map((k) => [k, process.env[k]]));
  try {
    for (const k of SELLER_KEYS) delete process.env[k];
    Object.assign(process.env, env);
    return await fn();
  } finally {
    for (const k of SELLER_KEYS) if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
}

tc('UT-INV-03', async () => {
  const { issueInvoice, sellerSettings } = await import('../../apps/api/dist/modules/commerce/invoice.js');
  const { invoicePdf } = await import('../../apps/api/dist/modules/commerce/invoice-pdf.js');
  const seller = { SELLER_LEGAL_NAME: 'Qademy Learning Private Limited', SELLER_ADDRESS: '12 MG Road|Bengaluru 560001', SELLER_STATE_NAME: 'Karnataka', SELLER_GSTIN: '29AABCU9603R1ZM' };

  // The rate and SAC come from the settings; a rate that is missing, blank, not a number or out of range falls back to 18%.
  await withSeller({ ...seller, GST_RATE_PCT: '5', INVOICE_SAC: '998431' }, async () => {
    const inv = await issueInvoice(counterTx(), orderPaidAt('2026-12-13T06:00:00Z'));
    assert.equal(inv.ratePct, 5);
    assert.equal(inv.lines[0].sac, '998431');
    assert.deepEqual(inv.totals, { amountMinor: 49900, taxableMinor: 47524, cgstMinor: 1188, sgstMinor: 1188 }, '5% inside ₹499');
    const text = pdfText(await invoicePdf(inv));
    for (const want of ['CGST 2.5%', 'SGST 2.5%', '998431', '475.24', '11.88']) assert.ok(text.includes(want), `a 5% invoice shows "${want}"`);
  });
  for (const rate of [undefined, '', '  ', 'eighteen', '-1', '29', 'NaN']) {
    await withSeller(rate === undefined ? seller : { ...seller, GST_RATE_PCT: rate }, async () => assert.equal(sellerSettings().ratePct, 18, `GST_RATE_PCT=${JSON.stringify(rate)} means 18%`));
  }
  await withSeller({ ...seller, GST_RATE_PCT: '0' }, async () => assert.equal(sellerSettings().ratePct, 0, 'an explicit 0 is kept'));
  await withSeller({ ...seller, INVOICE_SAC: ' ' }, async () => assert.equal(sellerSettings().sac, '999293', 'a blank SAC means 999293'));
  // The GSTIN is read with spaces trimmed and in any case; without a legal name the seller is "Qademy".
  await withSeller({ SELLER_GSTIN: ' 29aabcu9603r1zm ' }, async () => {
    const s = sellerSettings();
    assert.equal(s.gstin, '29AABCU9603R1ZM');
    assert.equal(s.legalName, 'Qademy');
  });

  // Tax invoice numbers run per financial year, which turns at midnight on 1 April, India time.
  await withSeller(seller, async () => {
    const tx = counterTx();
    const numbers = [];
    for (const paidAt of ['2027-03-31T18:29:00Z', '2027-03-31T18:29:59Z', '2027-03-31T18:30:00Z', '2027-04-01T09:00:00Z', '2027-03-15T09:00:00Z']) {
      numbers.push((await issueInvoice(tx, orderPaidAt(paidAt))).number);
    }
    assert.deepEqual(numbers, ['QA/26-27/00001', 'QA/26-27/00002', 'QA/27-28/00001', 'QA/27-28/00002', 'QA/26-27/00003']);
    const late = await issueInvoice(tx, orderPaidAt('2027-03-31T18:29:00Z'));
    assert.equal(late.issuedAt, '2027-03-31T18:29:00.000Z', 'dated when it was paid, not when it was issued');
  });

  // An invoice is a snapshot: changing the seller's settings later does not change an invoice already issued.
  const issued = await withSeller(seller, () => issueInvoice(counterTx(), orderPaidAt('2026-12-13T06:00:00Z')));
  const before = Buffer.from(await invoicePdf(issued));
  const after = await withSeller({ SELLER_LEGAL_NAME: 'Someone Else Ltd', SELLER_GSTIN: '07AABCU9603R1ZP', GST_RATE_PCT: '12' }, async () => Buffer.from(await invoicePdf(issued)));
  assert.ok(before.equals(after), 'the same PDF after the settings change');
  for (const want of ['Qademy Learning Private Limited', '29AABCU9603R1ZM', 'CGST 9%']) assert.ok(pdfText(after).includes(want), `it still shows "${want}"`);
  assert.ok(!pdfText(after).includes('Someone Else Ltd'));
});

/** The inflated content streams of a PDF, joined. */
function pdfStreams(bytes) {
  const buf = Buffer.from(bytes);
  const out = [];
  for (let at = 0; ; ) {
    const s = buf.indexOf('stream', at);
    if (s < 0) break;
    const start = buf[s + 6] === 0x0d ? s + 8 : s + 7;
    const end = buf.indexOf('endstream', start);
    if (end < 0) break;
    try {
      out.push(inflateSync(buf.subarray(start, end)).toString('latin1'));
    } catch {
      out.push(buf.subarray(start, end).toString('latin1'));
    }
    at = end + 9;
  }
  return out.join('\n');
}

tc('UT-INV-04', async () => {
  const { issueInvoice } = await import('../../apps/api/dist/modules/commerce/invoice.js');
  const { invoicePdf } = await import('../../apps/api/dist/modules/commerce/invoice-pdf.js');
  const { invoicePayment } = await import('@qademy/shared');
  const { PDFDocument, PDFName } = await import('pdf-lib');
  const order = orderPaidAt('2026-12-13T06:00:00Z');
  const inv = await withSeller({ SELLER_GSTIN: '29AABCU9603R1ZM', SELLER_STATE_NAME: 'Karnataka' }, () => issueInvoice(counterTx(), order));
  const payment = invoicePayment({ ...order, status: 'PAID', gateway: 'RAZORPAY', gatewayOrderRef: 'order_A1', gatewayPaymentRef: 'pay_B2', paymentMethod: 'card' });

  // The same invoice always gives the same file, dated and titled from the invoice, on one A4 page.
  const a = Buffer.from(await invoicePdf(inv, payment));
  const b = Buffer.from(await invoicePdf(inv, payment));
  assert.ok(a.equals(b), 'byte for byte the same');
  assert.ok(a.length < 50_000, `small enough to email (${a.length} bytes)`);
  const pdf = await PDFDocument.load(a, { updateMetadata: false });
  assert.equal(pdf.getPageCount(), 1);
  assert.deepEqual(pdf.getPage(0).getSize(), { width: 595.28, height: 841.89 }, 'A4 portrait');
  assert.equal(pdf.getTitle(), 'Tax invoice QA/26-27/00001');
  assert.equal(pdf.getCreationDate()?.toISOString(), '2026-12-13T06:00:00.000Z');
  assert.equal(pdf.getModificationDate()?.toISOString(), '2026-12-13T06:00:00.000Z');

  // The watermark: qademy.tech, faint, at 35 degrees, repeated over the whole page, drawn on top of everything else.
  const page = pdf.getPage(0);
  const states = page.node.Resources().lookup(PDFName.of('ExtGState'));
  const alphas = states.entries().map(([, v]) => pdf.context.lookup(v).get(PDFName.of('ca'))?.asNumber());
  assert.ok(alphas.includes(0.075), `a 7.5% opacity state (${alphas.join(', ')})`);
  const content = pdfStreams(a);
  const SITE = Buffer.from('qademy.tech').toString('hex').toUpperCase();
  const drawn = [...content.matchAll(new RegExp(`(-?[\\d.]+) (-?[\\d.]+) (-?[\\d.]+) (-?[\\d.]+) (-?[\\d.]+) (-?[\\d.]+) Tm\\n<${SITE}> Tj`, 'g'))];
  // The header and footer print the address level; the watermark's copies are the turned ones.
  const marks = drawn.filter((m) => Number(m[2]) !== 0);
  assert.ok(drawn.length - marks.length >= 1, 'the address is also printed level, in the header or footer');
  assert.ok(marks.length >= 40 && marks.length <= 100, `${marks.length} copies`);
  for (const m of marks) {
    const [ca, sa, nsa, ca2] = m.slice(1, 5).map(Number);
    assert.ok(Math.abs(Math.atan2(sa, ca) * (180 / Math.PI) - 35) < 1e-6 && nsa === -sa && ca2 === ca, 'every copy is turned 35 degrees');
  }
  const at = marks.map((m) => ({ x: Number(m[5]), y: Number(m[6]) }));
  const W = 595.28;
  const H = 841.89;
  for (const [name, inside] of [
    ['bottom left', (p) => p.x < W / 2 && p.y < H / 2],
    ['bottom right', (p) => p.x >= W / 2 && p.y < H / 2],
    ['top left', (p) => p.x < W / 2 && p.y >= H / 2],
    ['top right', (p) => p.x >= W / 2 && p.y >= H / 2],
  ]) {
    assert.ok(at.filter(inside).length >= 5, `copies in the ${name} of the page`);
  }
  const lastOther = content.lastIndexOf(`<${Buffer.from('Thank you for learning with Qademy!').toString('hex').toUpperCase()}> Tj`);
  assert.ok(lastOther > 0 && marks.every((m) => m.index > lastOther), 'the watermark is drawn last, over the boxes');
  // A receipt has the same watermark.
  const receipt = await withSeller({}, () => issueInvoice(counterTx(), order));
  assert.equal(receipt.kind, 'receipt');
  const r = pdfStreams(await invoicePdf(receipt, payment));
  const turned = [...r.matchAll(new RegExp(`(-?[\\d.]+) (-?[\\d.]+) -?[\\d.]+ -?[\\d.]+ -?[\\d.]+ -?[\\d.]+ Tm\\n<${SITE}> Tj`, 'g'))].filter((m) => Number(m[2]) !== 0);
  assert.equal(turned.length, marks.length, 'the receipt has as many copies');
});

tc('UT-INV-05', async () => {
  const { issueInvoice } = await import('../../apps/api/dist/modules/commerce/invoice.js');
  const { invoicePdf } = await import('../../apps/api/dist/modules/commerce/invoice-pdf.js');
  const { invoicePayment } = await import('@qademy/shared');
  const { PDFDocument } = await import('pdf-lib');
  const base = orderPaidAt('2026-12-13T06:00:00Z');
  const draw = async (n, seller) => {
    const items = Array.from({ length: n }, (_, i) => ({ priceMinor: 10000 + i, course: { title: `Course number ${i + 1} with a title long enough to need a second line on the invoice` } }));
    const order = { ...base, items, totalMinor: items.reduce((t, i) => t + i.priceMinor, 0) };
    const inv = await withSeller(seller, () => issueInvoice(counterTx(), order));
    const payment = invoicePayment({ ...order, status: 'PAID', gateway: 'RAZORPAY', gatewayOrderRef: 'order_A1', gatewayPaymentRef: 'pay_B2', paymentMethod: 'card' });
    const bytes = Buffer.from(await invoicePdf(inv, payment));
    return { inv, text: pdfText(bytes), pages: (await PDFDocument.load(bytes)).getPageCount() };
  };
  const TAX = { SELLER_GSTIN: '29AABCU9603R1ZM', SELLER_STATE_NAME: 'Karnataka', SELLER_ADDRESS: '12 MG Road|Bengaluru 560001' };
  for (const seller of [TAX, {}]) {
    assert.equal((await draw(1, seller)).pages, 1);
    for (const n of [2, 3, 4, 5, 6, 8, 12, 20]) {
      const { inv, text, pages } = await draw(n, seller);
      for (let i = 1; i <= n; i++) assert.ok(text.includes(`Course number ${i} with`), `${n} courses: line ${i}`);
      const total = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2 }).format(inv.totals.amountMinor / 100);
      assert.ok(text.includes(total) && text.includes('pay_B2') && text.includes('computer-generated'), `${n} courses: total, payment and notes`);
      if (pages > 1) for (let p = 1; p <= pages; p++) assert.ok(text.includes(`Page ${p} of ${pages}`), `${n} courses: page ${p}`);
    }
    const twenty = await draw(20, seller);
    assert.ok(twenty.pages >= 2 && twenty.pages <= 3, `${twenty.pages} pages`);
    assert.ok(twenty.text.includes(`${twenty.inv.number}, continued`));
  }
});
