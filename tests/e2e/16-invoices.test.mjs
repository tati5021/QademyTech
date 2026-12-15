/**
 * Invoices for purchases (FR-DSH-003, FR-PAY-004): suite API-INV, and UI-26.
 *
 * Buys through the local test checkout, which the API uses when no Razorpay keys are set (otherwise the cases skip).
 * Whether the running API issues tax invoices or receipts depends on SELLER_GSTIN in .env; the tests expect whichever
 * it is. The GST lines and numbering themselves are covered by UT-INV-02.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before } from 'node:test';
import { isGstin } from '@qademy/shared';
import { pdfText } from '../scripts/pdf-text.mjs';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, inbox, prisma, removeLearning, waitForMail, WEB } from './helpers.mjs';

const PAID = 'python-essentials-1';
// A second paid course from the imported catalog, there after every reseed (not one published in the builder).
const OTHER = 'python-essentials-2';
const expectedKind = isGstin((process.env.SELLER_GSTIN ?? '').trim().toUpperCase()) ? 'tax-invoice' : 'receipt';
let sandbox = false;
const deletedIds = new Set();

before(async () => {
  await assertStackUp();
  sandbox = (await api('GET', '/payments/config')).body.gateway === 'SANDBOX';
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  const ids = [...deletedIds];
  if (ids.length) {
    await prisma.auditLog.deleteMany({ where: { actorId: { in: ids } } });
    await removeLearning({ id: { in: ids } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
  await cleanUp();
  await prisma.$disconnect();
});

const needsSandbox = (t) => {
  if (!sandbox) t.skip('Razorpay keys are set, so the test checkout is off');
  return !sandbox;
};
/** Buy a course in the test checkout; returns the order id. */
async function buy(acct, slug = PAID) {
  const order = await api('POST', '/payments/checkout', { session: acct.session, body: { slug } });
  assert.equal(order.status, 200, JSON.stringify(order.body));
  const paid = await api('POST', '/payments/sandbox/complete', { session: acct.session, body: { orderId: order.body.orderId, outcome: 'paid', method: 'upi', upiApp: 'phonepe' } });
  assert.equal(paid.status, 200, JSON.stringify(paid.body));
  return order.body.orderId;
}
const download = (orderId, session) =>
  fetch(`${WEB}/purchases/${orderId}/invoice`, { headers: session ? { cookie: `qademy_session=${encodeURIComponent(session)}` } : {} });

tc('API-INV-01', async (t) => {
  if (needsSandbox(t)) return;
  const acct = await createAccount('inv');
  const orderId = await buy(acct);

  // Issued when paid.
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  assert.ok(order.invoice, 'the order has its invoice');
  assert.equal(order.invoice.kind, expectedKind);
  assert.equal(order.invoice.receiptNumber, order.invoiceNumber);
  assert.equal(order.invoice.buyer.email, acct.email);
  assert.equal(order.invoice.totals.amountMinor, order.totalMinor);
  assert.equal(order.taxMinor, order.invoice.totals.cgstMinor + order.invoice.totals.sgstMinor);
  if (expectedKind === 'receipt') assert.equal(order.taxMinor, 0, 'no GST without a GSTIN');

  const list = await api('GET', '/payments/orders', { session: acct.session });
  const row = list.body.find((o) => o.id === orderId);
  assert.equal(row.invoiceKind, expectedKind);
  assert.equal(row.taxMinor, order.taxMinor);

  // Emailed as a PDF.
  const [mail] = await waitForMail(acct.email, { subject: 'receipt' });
  assert.equal(mail.attachments.length, 1, 'one attachment');
  assert.equal(mail.attachments[0].type, 'application/pdf');
  assert.match(mail.attachments[0].name, /^Qademy-(invoice|receipt)-.+\.pdf$/);
  const attached = Buffer.from(await (await fetch(mail.attachments[0].url)).arrayBuffer());
  assert.equal(attached.subarray(0, 5).toString(), '%PDF-');
  assert.match(mail.text, /attached as a PDF/);

  // Only the buyer can download it, and only for a paid order.
  assert.equal((await download(orderId)).status, 401, 'signed out');
  const other = await createAccount('inv-other');
  assert.equal((await download(orderId, other.session)).status, 404, 'another learner');
  const pending = await api('POST', '/payments/checkout', { session: acct.session, body: { slug: OTHER } });
  assert.equal((await download(pending.body.orderId, acct.session)).status, 404, 'an unpaid order');
  assert.equal((await download('no-such-order', acct.session)).status, 404);

  const first = await download(orderId, acct.session);
  assert.equal(first.status, 200);
  assert.equal(first.headers.get('content-type'), 'application/pdf');
  assert.match(first.headers.get('content-disposition') ?? '', new RegExp(`attachment; filename="${mail.attachments[0].name.replace(/\./g, '\\.')}"`));
  assert.match(first.headers.get('cache-control') ?? '', /no-store/);
  const a = Buffer.from(await first.arrayBuffer());
  assert.equal(a.subarray(0, 5).toString(), '%PDF-');
  // The payment details, from the order.
  const shown = pdfText(a);
  for (const want of ['Payment details', 'Paid', order.gatewayPaymentRef, order.gatewayOrderRef, 'UPI (PhonePe)', 'Qademy test checkout (no real payment)', 'IST']) {
    assert.ok(shown.includes(want), `the PDF shows "${want}"`);
  }
  assert.ok(pdfText(attached).includes(order.gatewayPaymentRef), 'the emailed PDF has them too');
  const again = await prisma.order.findUnique({ where: { id: orderId } });
  assert.deepEqual(again.invoice, order.invoice, 'downloading changes nothing');
});

tc('API-INV-02', async () => {
  const acct = await createAccount('inv-old');
  const course = await prisma.course.findFirstOrThrow({ where: { slug: PAID } });
  // Orders paid before invoices existed: no invoice stored.
  const mk = (n) =>
    prisma.order.create({
      data: {
        userId: acct.user.id,
        status: 'PAID',
        gateway: 'SANDBOX',
        subtotalMinor: course.priceMinor,
        totalMinor: course.priceMinor,
        currency: course.currency,
        invoiceNumber: `TB-OLD-${Date.now()}-${n}`,
        paidAt: new Date('2026-11-01T10:00:00Z'),
        paymentDetail: 'UPI',
        items: { create: [{ courseId: course.id, priceMinor: course.priceMinor, instructorShareMinor: 0, platformShareMinor: course.priceMinor }] },
      },
    });
  const [one, two] = [await mk(1), await mk(2)];

  assert.equal((await download(one.id, acct.session)).status, 200);
  const issued = await prisma.order.findUnique({ where: { id: one.id } });
  assert.ok(issued.invoice, 'issued on first download');
  assert.equal(issued.invoice.issuedAt, '2026-11-01T10:00:00.000Z', 'dated when it was paid');
  assert.equal((await download(one.id, acct.session)).status, 200);
  assert.deepEqual((await prisma.order.findUnique({ where: { id: one.id } })).invoice, issued.invoice, 'issued once');

  const both = await Promise.all([download(two.id, acct.session), download(two.id, acct.session)]);
  assert.deepEqual(both.map((r) => r.status), [200, 200], 'two downloads at once');
  const twice = await Promise.all(both.map(async (r) => Buffer.from(await r.arrayBuffer())));
  assert.ok(twice[0].equals(twice[1]), 'both downloads are the same invoice, byte for byte');
  const issuedTwo = await prisma.order.findUnique({ where: { id: two.id } });
  assert.ok(issuedTwo.invoice);

  // Deleting the account keeps the invoices, without the buyer.
  const del = await api('POST', '/account/delete', { session: acct.session, body: { password: acct.password } });
  assert.equal(del.status, 200);
  deletedIds.add(acct.user.id);
  for (const id of [one.id, two.id]) {
    const kept = await prisma.order.findUnique({ where: { id } });
    assert.deepEqual(kept.invoice.buyer, { name: 'Deleted user', email: null });
    assert.equal(kept.invoice.number, (id === one.id ? issued : issuedTwo).invoice.number, 'the number stays');
    assert.equal(kept.invoice.totals.amountMinor, course.priceMinor, 'the amounts stay');
  }
});

tc('API-INV-03', async () => {
  const { issueInvoice } = await import('../../apps/api/dist/modules/commerce/invoice.js');
  // Financial years no real order will have, so the test owns their counters.
  const YEARS = ['2099-00', '2100-01'];
  const saved = process.env.SELLER_GSTIN;
  process.env.SELLER_GSTIN = '29AABCU9603R1ZM';
  const order = (paidAt, n) => ({
    id: `tb-order-${n}`,
    totalMinor: 49900,
    currency: 'INR',
    invoiceNumber: `TB-FY-${n}`,
    paymentDetail: 'UPI',
    paidAt: new Date(paidAt),
    user: { name: 'Testbed Learner', email: 'tb@qademy.test' },
    items: [{ priceMinor: 49900, course: { title: 'C essentials' } }],
  });
  const issue = (paidAt, n) => prisma.$transaction((tx) => issueInvoice(tx, order(paidAt, n)));
  try {
    await prisma.invoiceCounter.deleteMany({ where: { financialYear: { in: YEARS } } });
    // Twelve payments confirmed at the same moment, the first of their year among them.
    const first = await Promise.all(Array.from({ length: 12 }, (_, n) => issue('2099-06-01T10:00:00Z', n)));
    const numbers = first.map((inv) => inv.number).sort();
    assert.deepEqual(numbers, Array.from({ length: 12 }, (_, n) => `QA/99-00/${String(n + 1).padStart(5, '0')}`), 'consecutive, no gaps or repeats');
    assert.ok(first.every((inv) => inv.kind === 'tax-invoice'));
    // The next financial year starts again at 1.
    const next = await Promise.all([0, 1, 2].map((n) => issue('2100-05-01T10:00:00Z', 100 + n)));
    assert.deepEqual(next.map((inv) => inv.number).sort(), ['QA/00-01/00001', 'QA/00-01/00002', 'QA/00-01/00003']);
    // A payment whose transaction fails takes no number.
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        await issueInvoice(tx, order('2099-06-01T10:00:00Z', 200));
        throw new Error('the payment could not be recorded');
      }),
      /could not be recorded/,
    );
    assert.equal((await issue('2099-06-01T10:00:00Z', 201)).number, 'QA/99-00/00013', 'the failed one left no gap');
    const counters = await prisma.invoiceCounter.findMany({ where: { financialYear: { in: YEARS } }, orderBy: { financialYear: 'asc' } });
    assert.deepEqual(counters.map((c) => [c.financialYear, c.last]), [['2099-00', 13], ['2100-01', 3]]);
  } finally {
    await prisma.invoiceCounter.deleteMany({ where: { financialYear: { in: YEARS } } });
    if (saved === undefined) delete process.env.SELLER_GSTIN;
    else process.env.SELLER_GSTIN = saved;
  }
});

tc('API-INV-04', async (t) => {
  if (needsSandbox(t)) return;
  const acct = await createAccount('inv-unpaid');
  const purchases = async () => (await api('GET', '/payments/orders', { session: acct.session })).body;

  // A payment that fails: no invoice, no tax, nothing to download, no receipt.
  const started = await api('POST', '/payments/checkout', { session: acct.session, body: { slug: OTHER } });
  assert.equal(started.status, 200, JSON.stringify(started.body));
  const failed = await api('POST', '/payments/sandbox/complete', { session: acct.session, body: { orderId: started.body.orderId, outcome: 'failed' } });
  assert.ok(failed.status < 300, JSON.stringify(failed.body));
  const order = await prisma.order.findUniqueOrThrow({ where: { id: started.body.orderId } });
  assert.equal(order.status, 'FAILED');
  assert.equal(order.invoice, null, 'no invoice');
  assert.equal(order.taxMinor, 0, 'no tax');
  assert.equal((await purchases()).find((o) => o.id === order.id).invoiceKind, null, 'Purchases offers no invoice');
  const res = await download(order.id, acct.session);
  assert.equal(res.status, 404);
  assert.equal((await res.json()).code, 'INVOICE_NOT_FOUND');
  assert.equal((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).invoice, null, 'asking for it issues nothing');

  // A paid order that is later partly refunded keeps its invoice; fully refunded, it has none to offer.
  const paidId = await buy(acct);
  await waitForMail(acct.email, { subject: 'receipt' });
  assert.equal((await inbox(acct.email, 'receipt')).length, 1, 'one receipt: for the paid order, none for the failed one');
  await prisma.order.update({ where: { id: paidId }, data: { status: 'PARTIALLY_REFUNDED' } });
  const partly = await download(paidId, acct.session);
  assert.equal(partly.status, 200);
  assert.ok(pdfText(Buffer.from(await partly.arrayBuffer())).includes('Paid (partly refunded)'));
  assert.ok((await purchases()).find((o) => o.id === paidId).invoiceKind, 'still offered on Purchases');
  await prisma.order.update({ where: { id: paidId }, data: { status: 'REFUNDED' } });
  assert.equal((await download(paidId, acct.session)).status, 404, 'fully refunded');
  assert.equal((await purchases()).find((o) => o.id === paidId).invoiceKind, null);
});

tc('UI-26', async (t) => {
  if (needsSandbox(t)) return;
  const acct = await createAccount('inv-ui');
  const orderId = await buy(acct);
  const { invoiceNumber } = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
  const j = await journey('UI-26');
  const { page } = j;
  try {
    await page.context().addCookies([{ name: 'qademy_session', value: encodeURIComponent(acct.session), url: WEB }]);
    await j.go('/purchases');
    const label = expectedKind === 'tax-invoice' ? 'Invoice (PDF)' : 'Receipt (PDF)';
    const link = page.getByRole('link', { name: new RegExp(`^Download (invoice|receipt) `) });
    assert.equal(await link.count(), 1);
    assert.equal((await link.textContent()).trim(), label);
    await j.step(`Open Purchases: the order with its receipt number and a ${label} link`);
    const [file] = await Promise.all([page.waitForEvent('download'), link.click()]);
    assert.match(file.suggestedFilename(), /^Qademy-(invoice|receipt)-.+\.pdf$/);
    const pdf = await readFile(await file.path());
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    if (expectedKind === 'receipt') assert.ok(file.suggestedFilename().includes(invoiceNumber), 'named after the receipt number');
    await j.step(`Download it: ${file.suggestedFilename()}`);
  } finally {
    await j.close();
  }
});
