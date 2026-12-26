/** Cookie consent (NFR-005): what the cookie says, and the list of everything kept on a device (UT-CKC-01, UT-CKC-02). */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CONSENT_COOKIE, OPTIONAL_COOKIES, readConsent, STORED_ON_DEVICE, writeConsent } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-CKC-01', () => {
  for (const partners of [true, false]) for (const videos of [true, false]) for (const statistics of [true, false]) assert.deepEqual(readConsent(writeConsent({ partners, videos, statistics })), { partners, videos, statistics });
  assert.equal(writeConsent({ partners: false, videos: false, statistics: false }), 'v2');
  for (const none of [undefined, null, '', 'v0.partners', 'v1.partners', 'partners', 'v2.everything', 'true']) assert.equal(readConsent(none), null, String(none));
});

tc('UT-CKC-02', () => {
  // Every cookie named in the code is on the Cookie settings page.
  const root = resolve(import.meta.dirname, '../..');
  const listed = STORED_ON_DEVICE.map((c) => c.name).join(' ');
  const names = new Set([CONSENT_COOKIE]);
  for (const dir of ['apps/api/src', 'apps/web/src', 'packages/shared/src']) {
    for (const f of readdirSync(join(root, dir), { recursive: true })) {
      if (!/\.tsx?$/.test(f)) continue;
      for (const m of readFileSync(join(root, dir, f), 'utf8').matchAll(/_COOKIE = ['"]([\w-]+)['"]/g)) names.add(m[1]);
    }
  }
  assert.ok(names.size >= 8, [...names].join());
  for (const n of names) assert.ok(listed.includes(n), `${n} is not in STORED_ON_DEVICE`);
  for (const k of OPTIONAL_COOKIES) assert.ok(STORED_ON_DEVICE.some((c) => c.kind === k));
});
