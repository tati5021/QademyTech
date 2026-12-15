import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto';

/**
 * Encryption for personal data Qademy must keep but should not hold in the clear (FR-ADM-009: an instructor's PAN,
 * needed for TDS on payouts). AES-256-GCM, with a key from DATA_ENCRYPTION_KEY (32 bytes, as 64 hex characters or
 * base64). Outside production, without that setting, the key is derived from AUTH_SECRET or JWT_ACCESS_SECRET (or a
 * fixed development value), so values stay readable after a restart; in production the setting is required, and
 * nothing is encrypted without it.
 *
 * Changing the key makes the values kept so far unreadable: keep it with the database backups.
 */
function key(purpose: 'encrypt' | 'hash'): Buffer | null {
  const given = process.env.DATA_ENCRYPTION_KEY?.trim();
  let base: Buffer | null = null;
  if (given) {
    base = /^[0-9a-f]{64}$/i.test(given) ? Buffer.from(given, 'hex') : Buffer.from(given, 'base64');
    if (base.length < 32) return null;
  } else if (process.env.NODE_ENV !== 'production') {
    base = Buffer.from(process.env.AUTH_SECRET || process.env.JWT_ACCESS_SECRET || 'qademy-development-only');
  }
  if (!base) return null;
  return Buffer.from(hkdfSync('sha256', base, Buffer.alloc(0), `qademy-data-${purpose}`, 32));
}

/** Can personal data be encrypted here (the key is set)? */
export const canEncrypt = () => key('encrypt') !== null;

/** "v1." + base64url(iv | tag | ciphertext). Throws without a key. */
export function encrypt(plain: string): string {
  const k = key('encrypt');
  if (!k) throw new Error('DATA_ENCRYPTION_KEY is not set');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', k, iv);
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return `v1.${Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url')}`;
}

/** The value, or null if it can't be read (another key, or tampered with). */
export function decrypt(value: string): string | null {
  const k = key('encrypt');
  if (!k || !value.startsWith('v1.')) return null;
  try {
    const raw = Buffer.from(value.slice(3), 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', k, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

/** A keyed hash, to find the same value on two records without decrypting them. */
export function lookupHash(value: string): string {
  const k = key('hash');
  if (!k) throw new Error('DATA_ENCRYPTION_KEY is not set');
  return createHmac('sha256', k).update(value).digest('base64url');
}
