import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Logger } from '@nestjs/common';

let warned = false;
const fallback = randomBytes(32).toString('hex');
function secret(): string {
  const s = process.env.AUTH_SECRET ?? process.env.JWT_ACCESS_SECRET;
  if (!s && !warned) {
    warned = true;
    new Logger('SignedToken').warn('AUTH_SECRET is not set; social sign-ins in progress and the addresses of videos being watched stop working when the API restarts.');
  }
  return s ?? fallback;
}
/** The HMAC of `body` for one purpose. */
export const signature = (purpose: string, body: string) => createHmac('sha256', secret()).update(`${purpose}.${body}`).digest('base64url');

/**
 * A small signed value (for cookies and the test provider's codes): base64url JSON plus an HMAC of it, with an expiry.
 * `purpose` keeps a value made for one use from being accepted for another.
 */
export function signToken(purpose: string, value: object, ttlSeconds: number): string {
  const body = Buffer.from(JSON.stringify({ ...value, exp: Date.now() + ttlSeconds * 1000 })).toString('base64url');
  return `${body}.${signature(purpose, body)}`;
}

/** The value if the token is genuine, made for this purpose and not expired; otherwise null. */
export function readToken<T>(purpose: string, token: string | undefined | null): T | null {
  if (!token) return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1));
  const expected = Buffer.from(signature(purpose, body));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const value = JSON.parse(Buffer.from(body, 'base64url').toString()) as T & { exp?: number };
    return typeof value.exp === 'number' && value.exp > Date.now() ? value : null;
  } catch {
    return null;
  }
}
