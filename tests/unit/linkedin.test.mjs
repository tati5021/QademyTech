/** Sharing a certificate on LinkedIn (FR-CRT-003): suite UT-LNK. */
import assert from 'node:assert/strict';
import { certificateUrl, linkedInLinks } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-LNK-01', () => {
  // Issued at 20:00 UTC on 31 January: 1 February in India, which is what LinkedIn gets.
  const links = linkedInLinks({ code: 'ABCD-EFGH-JKMN', courseTitle: 'Python & Data: 101', issuedAt: '2026-01-31T20:00:00Z' }, 'https://qademy.tech/');
  const profile = new URL(links.addToProfile);
  assert.equal(profile.origin + profile.pathname, 'https://www.linkedin.com/profile/add');
  assert.deepEqual(Object.fromEntries(profile.searchParams), {
    startTask: 'CERTIFICATION_NAME',
    name: 'Python & Data: 101',
    organizationName: 'Qademy',
    issueYear: '2026',
    issueMonth: '2',
    certUrl: 'https://qademy.tech/certificates/ABCD-EFGH-JKMN',
    certId: 'ABCD-EFGH-JKMN',
  });
  const share = new URL(links.share);
  assert.equal(share.origin + share.pathname, 'https://www.linkedin.com/sharing/share-offsite/');
  assert.deepEqual(Object.fromEntries(share.searchParams), { url: 'https://qademy.tech/certificates/ABCD-EFGH-JKMN' });
  // A Date works too, and December stays 12.
  assert.equal(new URL(linkedInLinks({ code: 'X', courseTitle: 'T', issuedAt: new Date('2026-12-21T05:00:00Z') }, 'http://localhost:3000').addToProfile).searchParams.get('issueMonth'), '12');
  assert.equal(certificateUrl('http://localhost:3000', 'ABCD-EFGH-JKMN'), 'http://localhost:3000/certificates/ABCD-EFGH-JKMN');
});
