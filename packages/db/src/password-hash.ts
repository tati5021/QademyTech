import { randomBytes, scrypt as scryptCallback, timingSafeEqual, type ScryptOptions } from 'node:crypto';

/**
 * Password hashing with Node's built-in scrypt (memory-hard, no native add-ons).
 * Stored format: scrypt$N$r$p$<salt base64url>$<hash base64url>, so parameters can be raised later
 * while old hashes still verify. The cost is one of OWASP's minimums for scrypt (16 MiB, 5 passes). Hashes made with
 * one pass, before 23 December 2026, are replaced when their owner logs in (needsRehash).
 */

const N = 16384;
const R = 8;
const P = 5;
const KEY_LENGTH = 64;

function scrypt(password: string, salt: Buffer, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCallback(password.normalize('NFKC'), salt, KEY_LENGTH, { ...options, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, { N, r: R, p: P });
  return ['scrypt', N, R, P, salt.toString('base64url'), key.toString('base64url')].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, n, r, p, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64url');
  const saltBytes = Buffer.from(salt, 'base64url');
  const actual = await scrypt(password, saltBytes, { N: Number(n), r: Number(r), p: Number(p) });
  const ok = actual.length === expected.length && timingSafeEqual(actual, expected);
  // A wrong password takes as long on an older, cheaper hash as on a new one, so the time doesn't tell who is registered.
  if (!ok && Number(n) === N && Number(r) === R && Number(p) < P) await scrypt(password, saltBytes, { N, r: R, p: P - Number(p) });
  return ok;
}

/** Whether a stored hash was made with other settings than new ones, so it should be made again from the password. */
export function needsRehash(stored: string): boolean {
  return !stored.startsWith(`scrypt$${N}$${R}$${P}$`);
}
