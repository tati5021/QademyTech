/**
 * Instructor verification (FR-ADM-009): suite UT-VER. The PAN and GSTIN rules, the masked PAN, the PAN card's file
 * type, who may verify, when a reviewer may approve; the encryption the PAN is kept under, and the sandbox PAN check.
 */
import assert from 'node:assert/strict';
import { tc } from '../scripts/tc.mjs';

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PDF = new TextEncoder().encode('%PDF-1.4\n');

/** Run fn with some environment variables changed, then put them back. */
async function withEnv(vars, fn) {
  const saved = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  for (const [k, v] of Object.entries(vars)) (v === undefined ? delete process.env[k] : (process.env[k] = v));
  try {
    return await fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) (v === undefined ? delete process.env[k] : (process.env[k] = v));
  }
}

tc('UT-VER-01', async () => {
  const { verificationProblems, maskPan, maskGstin, gstinCheckChar, isGstinValid, documentTypeOf, canVerifyInstructors } = await import('@qademy/shared');

  const ok = verificationProblems({ legalName: '  Asha   Rao ', pan: 'abcpe 1234f', gstin: '' });
  assert.deepEqual(ok.details, { legalName: 'Asha Rao', pan: 'ABCPE1234F', gstin: null });
  assert.equal(maskPan('ABCPE1234F'), 'ABCPE••••F');
  assert.ok(!maskPan('ABCPE1234F').includes('1234'), 'the digits are never shown');

  // A published sample GSTIN: its check character is worked out from the first 14.
  assert.equal(gstinCheckChar('27AAPFU0939F1Z'), 'V');
  assert.equal(isGstinValid('27AAPFU0939F1ZV'), true);
  const gst = `27ABCPE1234F1Z${gstinCheckChar('27ABCPE1234F1Z')}`;
  const withGst = verificationProblems({ legalName: 'Asha Rao', pan: 'ABCPE1234F', gstin: gst.toLowerCase() });
  assert.deepEqual(withGst.details, { legalName: 'Asha Rao', pan: 'ABCPE1234F', gstin: gst });
  assert.equal(maskGstin(gst), `27ABCPE••••F1Z${gst[14]}`, 'the GSTIN is masked like the PAN inside it');

  assert.equal(documentTypeOf(JPEG), 'image/jpeg');
  assert.equal(documentTypeOf(PNG), 'image/png');
  assert.equal(documentTypeOf(PDF), 'application/pdf');

  assert.equal(canVerifyInstructors(['LEARNER', 'ADMIN'], 'FINANCE'), true);
  assert.equal(canVerifyInstructors(['LEARNER', 'ADMIN'], 'SUPER_ADMIN'), true);
  assert.equal(canVerifyInstructors(['ADMIN'], null), true, 'a full admin');
  assert.equal(canVerifyInstructors(['LEARNER', 'ADMIN'], 'CONTENT_MODERATOR'), false);
  assert.equal(canVerifyInstructors(['LEARNER', 'ADMIN'], 'SUPPORT'), false);
  assert.equal(canVerifyInstructors(['LEARNER', 'INSTRUCTOR'], null), false);
  assert.equal(canVerifyInstructors(['LEARNER'], null), false);
  assert.equal(canVerifyInstructors(['LEARNER'], 'FINANCE'), false, 'an admin role without the ADMIN role');
});

tc('UT-VER-02', async () => {
  const { verificationProblems, gstinCheckChar, documentTypeOf, approvalProblem } = await import('@qademy/shared');
  const good = { legalName: 'Asha Rao', pan: 'ABCPE1234F' };

  const none = verificationProblems({});
  assert.equal(none.problems.length, 2, 'the name and the PAN');
  assert.match(none.problems[0], /name exactly as it is on your PAN card/);
  assert.match(none.problems[1], /10-character PAN/);

  for (const legalName of ['A', 'A'.repeat(121), '12345'])
    assert.equal(verificationProblems({ ...good, legalName }).problems?.length, 1, `name ${legalName.slice(0, 10)}`);
  // Too short, too long, digits first, lower-case digits position, a fourth letter that is no holder type (X, Z), spaces inside letters.
  for (const pan of ['ABCPE1234', 'ABCPE1234FF', '1BCPE1234F', 'ABCPEX234F', 'ABCXE1234F', 'ABCZE1234F', 'ABCPE12345'])
    assert.match(verificationProblems({ ...good, pan }).problems?.[0] ?? '', /10-character PAN/, pan);

  const first14 = '27ABCPE1234F1Z';
  const right = gstinCheckChar(first14);
  const wrong = right === 'A' ? 'B' : 'A';
  assert.match(verificationProblems({ ...good, gstin: '27ABCPE1234F1Z' }).problems[0], /15 characters/);
  assert.match(verificationProblems({ ...good, gstin: first14 + wrong }).problems[0], /last character doesn’t match/);
  const other = `27ABCPE9999F1Z`;
  assert.match(verificationProblems({ ...good, gstin: other + gstinCheckChar(other) }).problems[0], /belongs to another PAN/);

  assert.equal(documentTypeOf(new TextEncoder().encode('GIF89a')), null);
  assert.equal(documentTypeOf(Uint8Array.from([0x4d, 0x5a, 0x90, 0])), null, 'an .exe');
  assert.equal(documentTypeOf(new Uint8Array()), null);

  assert.match(approvalProblem('NOT_FOUND', 'Checked by phone with the instructor'), /can’t be approved/);
  assert.match(approvalProblem('MISMATCH', ''), /registered to another name/);
  assert.match(approvalProblem('MISMATCH', 'too short'), /registered to another name/, '9 characters is too short');
  assert.equal(approvalProblem('MISMATCH', 'Name on the card is the same person after marriage'), null);
  assert.match(approvalProblem('UNCHECKED', null), /could not be checked/);
  assert.equal(approvalProblem('UNCHECKED', 'Checked on the Income Tax portal by hand'), null);
  assert.equal(approvalProblem('MATCH', ''), null);
});

tc('UT-VER-03', async () => {
  const crypto = await import('../../apps/api/dist/modules/instructors/data-crypto.js');
  const { checkPan, panCheckProvider } = await import('../../apps/api/dist/modules/instructors/pan-check.js');
  const KEY_A = 'a'.repeat(64);
  const KEY_B = 'b'.repeat(64);

  await withEnv({ DATA_ENCRYPTION_KEY: KEY_A }, async () => {
    const one = crypto.encrypt('ABCPE1234F');
    const two = crypto.encrypt('ABCPE1234F');
    assert.notEqual(one, two, 'a new random IV each time');
    assert.ok(!one.includes('ABCPE1234F') && !one.includes('1234'));
    assert.equal(crypto.decrypt(one), 'ABCPE1234F');
    assert.equal(crypto.decrypt(two), 'ABCPE1234F');
    const tampered = one.slice(0, -2) + (one.at(-2) === 'A' ? 'B' : 'A') + one.at(-1);
    assert.equal(crypto.decrypt(tampered), null, 'a changed value is caught (GCM tag)');
    assert.equal(crypto.lookupHash('ABCPE1234F'), crypto.lookupHash('ABCPE1234F'));
    assert.ok(!crypto.lookupHash('ABCPE1234F').includes('1234'));
    await withEnv({ DATA_ENCRYPTION_KEY: KEY_B }, () => assert.equal(crypto.decrypt(one), null, 'another key reads nothing'));
  });
  await withEnv({ NODE_ENV: 'production', DATA_ENCRYPTION_KEY: undefined, AUTH_SECRET: 'x'.repeat(40) }, () => assert.equal(crypto.canEncrypt(), false));
  await withEnv({ NODE_ENV: 'production', DATA_ENCRYPTION_KEY: 'abcd' }, () => assert.equal(crypto.canEncrypt(), false, 'a short key'));
  await withEnv({ NODE_ENV: 'production', DATA_ENCRYPTION_KEY: KEY_A }, () => assert.equal(crypto.canEncrypt(), true));

  await withEnv({ NODE_ENV: 'development', PAN_CHECK_PROVIDER: '' }, async () => {
    assert.equal(panCheckProvider(), 'SANDBOX');
    const match = await checkPan('ABCPE1234F', 'Asha Rao');
    assert.deepEqual([match.result, match.registeredName, match.provider], ['MATCH', 'ASHA RAO', 'SANDBOX']);
    assert.ok(match.checkedAt instanceof Date);
    const mismatch = await checkPan('ABCPE9999F', 'Asha Rao');
    assert.deepEqual([mismatch.result, mismatch.registeredName], ['MISMATCH', 'REGISTERED NAME ON FILE']);
    assert.equal((await checkPan('ABCPE0000F', 'Asha Rao')).result, 'NOT_FOUND');
    const failed = await checkPan('ABCPE8888F', 'Asha Rao');
    assert.deepEqual([failed.result, failed.checkedAt], ['UNCHECKED', null]);
  });
  await withEnv({ NODE_ENV: 'development', PAN_CHECK_PROVIDER: 'off' }, async () => {
    assert.equal(panCheckProvider(), null);
    assert.deepEqual(await checkPan('ABCPE1234F', 'Asha Rao'), { result: 'UNCHECKED', registeredName: null, provider: null, checkedAt: null });
  });
  await withEnv({ NODE_ENV: 'production', PAN_CHECK_PROVIDER: 'sandbox' }, () => assert.equal(panCheckProvider(), null, 'never the sandbox in production'));
});
