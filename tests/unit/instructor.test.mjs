/** Becoming an instructor (FR-INS-001): suite UT-TCH. The terms, the payout details rules and their masked label. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tc } from '../scripts/tc.mjs';

const bank = { method: 'BANK', holderName: 'Asha  Rao ', accountNumber: '1234 5678-9012', confirmAccountNumber: '123456789012', ifsc: 'hdfc0001234' };

tc('UT-TCH-01', async () => {
  const { applicationProblems, payoutProblems, payoutLabel, INSTRUCTOR_TERMS, INSTRUCTOR_TERMS_VERSION, PAYOUT_METHODS } = await import('@qademy/shared');
  assert.deepEqual([...PAYOUT_METHODS], ['BANK', 'UPI']);
  assert.match(INSTRUCTOR_TERMS_VERSION, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(INSTRUCTOR_TERMS.length >= 5 && INSTRUCTOR_TERMS.every((t) => t.heading && t.text.length > 40));

  // Good bank details are tidied: spaces and dashes go, the IFSC is upper-cased, the name's spaces are squeezed.
  const ok = payoutProblems(bank);
  assert.deepEqual(ok.details, { method: 'BANK', holderName: 'Asha Rao', accountNumber: '123456789012', ifsc: 'HDFC0001234' });
  assert.equal(payoutLabel(ok.details), 'Bank account ••••9012 (HDFC0001234)');
  assert.ok(!payoutLabel(ok.details).includes('12345678'), 'the label never shows the whole number');

  const upi = payoutProblems({ method: 'UPI', upiId: ' Asha.Rao@okhdfcbank ' });
  assert.deepEqual(upi.details, { method: 'UPI', upiId: 'asha.rao@okhdfcbank' });
  assert.equal(payoutLabel(upi.details), 'UPI ID as•••@okhdfcbank');

  // The terms are needed, in the current version, before the payout details.
  const accepted = { acceptTerms: true, termsVersion: INSTRUCTOR_TERMS_VERSION, ...bank };
  assert.deepEqual(applicationProblems(accepted), []);
  assert.deepEqual(applicationProblems({ ...accepted, acceptTerms: false }), ['Accept the Instructor Terms to continue.']);
  assert.match(applicationProblems({ ...accepted, termsVersion: '2020-01-01' })[0], /have changed/);

  // The seeded test instructor accepted the current version (the seed can't import it, so it repeats it).
  const seed = readFileSync(new URL('../../packages/db/src/seed.ts', import.meta.url), 'utf8');
  assert.ok(seed.includes(`termsVersion: '${INSTRUCTOR_TERMS_VERSION}'`), 'packages/db/src/seed.ts uses the current INSTRUCTOR_TERMS_VERSION');
});

tc('UT-TCH-02', async () => {
  const { payoutProblems, PAYOUT_LIMITS } = await import('@qademy/shared');
  const problems = (a) => payoutProblems(a).problems ?? [];
  assert.match(problems({})[0], /Choose how you want to be paid/);
  assert.match(problems({ method: 'CASH' })[0], /Choose how you want to be paid/);

  // Every problem is listed at once.
  assert.equal(problems({ method: 'BANK' }).length, 3, 'name, number and IFSC');
  assert.match(problems({ ...bank, holderName: 'A' })[0], /name on the bank account/);
  assert.match(problems({ ...bank, holderName: 'x'.repeat(PAYOUT_LIMITS.holderMax + 1) })[0], /name on the bank account/);
  for (const n of ['12345678', '1'.repeat(19), '12345678A', 'abcdefghi'])
    assert.match(problems({ ...bank, accountNumber: n, confirmAccountNumber: n })[0], /9 to 18 digits/, n);
  assert.match(problems({ ...bank, confirmAccountNumber: '123456789013' })[0], /don’t match/);
  for (const ifsc of ['HDFC1001234', 'HDF00001234', 'HDFC000123', 'HDFC00012345', ''])
    assert.match(problems({ ...bank, ifsc })[0], /IFSC/, `IFSC "${ifsc}"`);
  for (const upiId of ['asha', '@okhdfcbank', 'asha@', 'a@okhdfcbank', 'asha@1bank', 'asha rao@okhdfcbank', `${'a'.repeat(256)}@ok`])
    assert.match(problems({ method: 'UPI', upiId })[0], /UPI ID such as/, `UPI "${upiId}"`);
  // A bank account at the limits passes.
  for (const n of ['1'.repeat(9), '1'.repeat(18)]) assert.deepEqual(problems({ ...bank, accountNumber: n, confirmAccountNumber: n }), []);
});
