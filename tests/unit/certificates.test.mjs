import assert from 'node:assert/strict';
import { pdfText } from '../scripts/pdf-text.mjs';
import { tc } from '../scripts/tc.mjs';

tc('UT-CRT-01', async () => {
  const { pdfPlain } = await import('../../apps/api/dist/modules/certificates/pdf-fonts.js');
  const { certificatePdf } = await import('../../apps/api/dist/modules/certificates/certificate-pdf.js');
  const { newCertificateCode } = await import('../../apps/api/dist/modules/certificates/certificates.service.js');
  const { CERTIFICATE_CODE } = await import('@qademy/shared');
  assert.equal(pdfPlain('Ada’s “C” course – part 1… Café'), 'Ada\'s "C" course - part 1... Café', 'typographic marks become plain, accents stay');
  assert.equal(pdfPlain('Python › Basics'), 'Python > Basics');
  const shown = pdfText(await certificatePdf({ code: '7K3M-9P2X-WT4R', learnerName: 'प्रिया Sharma', courseTitle: 'தமிழில் Python', courseSlug: null, instructorName: 'فاطمہ خان', issuedAt: '2026-12-13T06:00:00Z' }, 'https://qademy.tech/certificates/7K3M-9P2X-WT4R'));
  for (const want of ['प्रिया', 'Sharma', 'தமிழில்', 'Python', 'فاطمہ خان']) assert.ok(shown.includes(want), want);
  assert.ok(!shown.includes('?'), 'names and titles in other scripts are printed as they are written');
  const codes = new Set(Array.from({ length: 2000 }, () => newCertificateCode()));
  assert.equal(codes.size, 2000, 'no repeats in 2,000 codes');
  for (const c of codes) assert.match(c, CERTIFICATE_CODE);
  assert.ok(![...codes].some((c) => /[ILOU]/.test(c)), 'no letters that look like digits');
});
