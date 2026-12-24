/** Seats for teams (FR-PAY-012): suite UT-TEAM. */
import assert from 'node:assert/strict';
import { canTakeBack, companyDetails, companyProblems, gstTotal, parseInvitees, seatProblem } from '@qademy/shared';
import { pdfText } from '../scripts/pdf-text.mjs';
import { tc } from '../scripts/tc.mjs';

tc('UT-TEAM-01', () => {
  const good = { name: ' Acme  Tools ', gstin: '27 aabcu9603r1zm', address: '1 Hill Road\r\n\n Mumbai  400050 ' };
  assert.deepEqual(companyDetails(good), { name: 'Acme Tools', gstin: '27AABCU9603R1ZM', address: '1 Hill Road\nMumbai 400050' });
  const wrong = (more) => Object.keys(companyProblems(companyDetails({ ...good, ...more })));
  assert.deepEqual(wrong({}), []);
  assert.deepEqual(wrong({ gstin: '', address: '' }), []);
  for (const [more, field] of [[{ name: 'A' }, 'name'], [{ name: 'x'.repeat(81) }, 'name'], [{ name: 'Win at www.bad.example' }, 'name'], [{ gstin: '27AABCU9603R1Z' }, 'gstin'], [{ gstin: '28AABCU9603R1ZM' }, 'gstin'], [{ address: '' }, 'address'], [{ address: 'x'.repeat(301) }, 'address']])
    assert.deepEqual(wrong(more), [field], JSON.stringify(more));

  const { people, wrong: bad } = parseInvitees('Asha Rao <Asha@Acme.in>\nravi@acme.in, ravi@acme.in; nobody\n"Mina" <mina@acme>\r\n');
  assert.deepEqual(people, [{ email: 'asha@acme.in', name: 'Asha Rao' }, { email: 'ravi@acme.in', name: null }]);
  assert.deepEqual(bad, ['nobody', '"Mina" <mina@acme>']);

  assert.equal(seatProblem([{ slug: 'a', seats: 1 }, { slug: 'b', seats: 500 }]), null);
  for (const items of [[], [{ slug: 'a', seats: 0 }], [{ slug: 'a', seats: 501 }], [{ slug: 'a', seats: 1.5 }], [{ slug: 'a', seats: NaN }], [{ slug: 'a', seats: 1 }, { slug: 'a', seats: 2 }], Array.from({ length: 21 }, (_, i) => ({ slug: `c${i}`, seats: 1 }))])
    assert.ok(seatProblem(items), JSON.stringify(items));
  assert.deepEqual(['waiting', 'not-started', 'own', 'learning', 'completed'].map(canTakeBack), [true, true, true, false, false]);
});

tc('UT-TEAM-02', async () => {
  const { issueInvoice } = await import('../../apps/api/dist/modules/commerce/invoice.js');
  const { invoicePdf } = await import('../../apps/api/dist/modules/commerce/invoice-pdf.js');
  const keys = ['SELLER_LEGAL_NAME', 'SELLER_ADDRESS', 'SELLER_STATE_NAME', 'SELLER_GSTIN', 'GST_RATE_PCT', 'INVOICE_SAC'];
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  const tx = { invoiceCounter: { upsert: async (q) => ({ financialYear: q.where.financialYear, last: 7 }) } };
  const order = (gstin) => ({
    id: 'cmorder0000000000000002', totalMinor: 590000, currency: 'INR', invoiceNumber: 'QAD-20261224-00000002', paymentDetail: 'UPI', paidAt: new Date('2026-12-24T06:00:00Z'),
    user: { name: 'Ada Lovelace', email: 'ada@example.com' },
    company: { name: 'Acme Tools', address: '1 Hill Road\nMumbai 400050', gstin },
    items: [{ priceMinor: 590000, seats: 5, course: { title: 'C essentials' } }],
  });
  try {
    Object.assign(process.env, { SELLER_LEGAL_NAME: 'Qademy', SELLER_ADDRESS: 'Bengaluru', SELLER_STATE_NAME: 'Karnataka', SELLER_GSTIN: '29AABCU9603R1ZM', GST_RATE_PCT: '18' });
    // Registered in another state: IGST, and the place of supply is theirs.
    const away = await issueInvoice(tx, order('27AABCU9603R1ZM'));
    assert.deepEqual(away.totals, { amountMinor: 590000, taxableMinor: 500000, cgstMinor: 0, sgstMinor: 0, igstMinor: 90000 });
    assert.deepEqual(away.placeOfSupply, { stateName: 'Maharashtra', stateCode: '27' });
    assert.equal(gstTotal(away.lines[0]), 90000);
    const text = pdfText(await invoicePdf(away));
    for (const want of ['Acme Tools', '1 Hill Road', 'Mumbai 400050', 'GSTIN: 27AABCU9603R1ZM', 'State: Maharashtra, code 27', 'IGST 18%', 'IGST at 18%', '900.00', 'Maharashtra (27)']) assert.ok(text.includes(want), want);
    assert.ok(text.split('\n').join(' ').includes('C essentials, 5 seats at INR 1,180 each'));
    assert.ok(!text.includes('CGST') && !text.includes('Ada Lovelace'));
    // In the seller's state, or without a GSTIN: CGST and SGST as for anyone.
    for (const gstin of ['29AABCU9603R1ZM', null]) {
      const near = await issueInvoice(tx, order(gstin));
      assert.deepEqual([near.totals, near.placeOfSupply.stateCode, near.buyer.name], [{ amountMinor: 590000, taxableMinor: 500000, cgstMinor: 45000, sgstMinor: 45000 }, '29', 'Acme Tools']);
    }
    // Without the seller's GSTIN: a receipt, with no tax whatever the company's state.
    process.env.SELLER_GSTIN = '';
    const receipt = await issueInvoice(tx, order('27AABCU9603R1ZM'));
    assert.deepEqual([receipt.kind, receipt.totals.igstMinor, receipt.totals.taxableMinor], ['receipt', undefined, 590000]);
  } finally {
    for (const k of keys) if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
  }
});
