import assert from 'node:assert/strict';
import { tc } from '../scripts/tc.mjs';

tc('UT-CRT-01', async () => {
  const { pdfSafe } = await import('../../apps/api/dist/modules/certificates/certificate-pdf.js');
  const { newCertificateCode } = await import('../../apps/api/dist/modules/certificates/certificates.service.js');
  const { CERTIFICATE_CODE } = await import('@qademy/shared');
  assert.equal(pdfSafe('Ada’s “C” course – part 1… Café'), 'Ada\'s "C" course - part 1... Café', 'typographic marks become plain, accents stay');
  assert.equal(pdfSafe('Python › Basics'), 'Python > Basics');
  assert.equal(pdfSafe('प्रिया Sharma'), '?????? Sharma', 'other scripts never break the PDF');
  const codes = new Set(Array.from({ length: 2000 }, () => newCertificateCode()));
  assert.equal(codes.size, 2000, 'no repeats in 2,000 codes');
  for (const c of codes) assert.match(c, CERTIFICATE_CODE);
  assert.ok(![...codes].some((c) => /[ILOU]/.test(c)), 'no letters that look like digits');
});
