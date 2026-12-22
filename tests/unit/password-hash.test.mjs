import assert from 'node:assert/strict';
import { scryptSync } from 'node:crypto';
// Import the hashing module directly: the package entry point also creates a database client.
import { hashPassword, needsRehash, verifyPassword } from '@qademy/db/dist/password-hash.js';
import { tc } from '../scripts/tc.mjs';

// Throwaway values made up for these tests; they are not any account's password.
const SAMPLE = 'Sample#2026';

tc('UT-HSH-01', async () => {
  const stored = await hashPassword(SAMPLE);
  const [scheme, n, r, p, salt, hash, ...rest] = stored.split('$');
  assert.equal(scheme, 'scrypt');
  assert.deepEqual([n, r, p], ['16384', '8', '5']);
  assert.equal(Buffer.from(salt, 'base64url').length, 16, 'salt is 16 bytes');
  assert.equal(Buffer.from(hash, 'base64url').length, 64, 'hash is 64 bytes');
  assert.equal(rest.length, 0);
  assert.ok(!stored.includes(SAMPLE), 'the password itself is not in the stored value');
});

tc('UT-HSH-02', async () => {
  const [a, b] = await Promise.all([hashPassword(SAMPLE), hashPassword(SAMPLE)]);
  assert.notEqual(a, b);
  assert.equal(await verifyPassword(SAMPLE, a), true);
  assert.equal(await verifyPassword(SAMPLE, b), true);
});

tc('UT-HSH-03', async () => {
  const stored = await hashPassword(SAMPLE);
  assert.equal(await verifyPassword(SAMPLE, stored), true);
  assert.equal(await verifyPassword('Sample#2027', stored), false);
  assert.equal(await verifyPassword(SAMPLE.toLowerCase(), stored), false);
  assert.equal(await verifyPassword('', stored), false);
});

tc('UT-HSH-04', async () => {
  const stored = await hashPassword(SAMPLE);
  const parts = stored.split('$');
  const last = parts[5];
  parts[5] = (last[0] === 'A' ? 'B' : 'A') + last.slice(1);
  for (const bad of ['', 'plain-text', '$2b$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234', parts.join('$'), 'scrypt$16384$8$1$$']) {
    assert.equal(await verifyPassword(SAMPLE, bad), false, `"${bad.slice(0, 20)}…" must not verify`);
  }
});

tc('UT-HSH-05', async () => {
  const salt = Buffer.from('0123456789abcdef');
  const old = ['scrypt', 16384, 8, 1, salt.toString('base64url'), scryptSync(SAMPLE, salt, 64, { N: 16384, r: 8, p: 1 }).toString('base64url')].join('$');
  assert.equal(await verifyPassword(SAMPLE, old), true, 'the old hash still verifies');
  assert.equal(await verifyPassword('Sample#2027', old), false);
  assert.equal(needsRehash(old), true);
  assert.equal(needsRehash(await hashPassword(SAMPLE)), false);

  // A wrong password takes about as long on both: without the extra passes the old hash would take a fifth of the time.
  const current = await hashPassword(SAMPLE);
  const times = { old: [], current: [] };
  for (let i = 0; i < 5; i++) {
    for (const [name, stored] of [['old', old], ['current', current]]) {
      const from = performance.now();
      await verifyPassword('Sample#2027', stored);
      times[name].push(performance.now() - from);
    }
  }
  const ratio = Math.min(...times.old) / Math.min(...times.current);
  assert.ok(ratio > 0.6 && ratio < 1.7, `old ${Math.min(...times.old).toFixed(0)} ms, current ${Math.min(...times.current).toFixed(0)} ms`);
});
