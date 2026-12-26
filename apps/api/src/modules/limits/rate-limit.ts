import { isIP } from 'node:net';
import { Logger } from '@nestjs/common';
import type { AttemptStore } from './attempt-store';

const MINUTE_MS = 60_000;

/**
 * How many requests one address may make (NFR-003). They are set for many learners behind one address, as in a college
 * or on a mobile network, so they stop floods and not classes. Log-in has its own limits on failures (AuthService).
 */
export const RATE_LIMITS = {
  /** Asking for an email to be sent to an address typed in. */
  email: { max: 100, windowMs: 15 * MINUTE_MS },
  /** Everything else about signing up and logging in that sends something. */
  auth: { max: 120, windowMs: MINUTE_MS },
  /** Errors that browsers and the mobile app report (NFR-016). */
  report: { max: 60, windowMs: MINUTE_MS },
  /** Any other change. */
  write: { max: 600, windowMs: MINUTE_MS },
  read: { max: 3_000, windowMs: MINUTE_MS },
  /** The course player's files, pictures and pieces of videos: a page can need dozens. */
  file: { max: 6_000, windowMs: MINUTE_MS },
} as const;
export type RateLimitClass = keyof typeof RATE_LIMITS;

/** Which limit a request counts towards; null for those that are never limited. */
export function rateLimitClass(method: string, rawPath: string): RateLimitClass | null {
  // As the router matches: any letter case, and a slash at the end or not.
  const path = rawPath.toLowerCase().replace(/\/+$/, '');
  // Health checks; and payment providers' events, which are signed and must not be lost in a busy sale.
  if (path === '/api/health' || path.startsWith('/api/payments/webhooks/') || path.startsWith('/api/payouts/webhooks/')) return null;
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return path.startsWith('/api/media/') || path.startsWith('/api/learning/player/') || /^\/api\/studio\/drafts\/[^/]+\/preview(\/|$)/.test(path) ? 'file' : 'read';
  }
  if (path === '/api/auth/signup/code' || path === '/api/auth/password/forgot') return 'email';
  if (path === '/api/client-errors') return 'report';
  return path.startsWith('/api/auth/') && path !== '/api/auth/logout' ? 'auth' : 'write';
}

const PRIVATE_V4 = /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/;

/**
 * What a visitor is counted by: their IPv4 address, or the /64 network of an IPv6 one, since one home or phone has all
 * of it. Null for an address of our own network: the web server or a health check, never a visitor from outside.
 */
export function visitorKey(ip: string | undefined): string | null {
  const address = (ip ?? '').toLowerCase().replace(/^::ffff:(?=\d+\.)/, '').replace(/%.*$/, '');
  const version = isIP(address);
  if (version === 4) return PRIVATE_V4.test(address) ? null : address;
  if (version !== 6 || address === '::1' || /^f[cd]|^fe[89ab]/.test(address)) return null;
  const [head, tail] = address.split('::');
  const groups = head ? head.split(':') : [];
  if (tail !== undefined) {
    const end = tail ? tail.split(':') : [];
    // An IPv4 address written at the end takes two groups.
    const written = groups.length + end.length + (tail.includes('.') ? 1 : 0);
    groups.push(...Array<string>(Math.max(0, 8 - written)).fill('0'), ...end);
  }
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

/** RATE_LIMIT=off turns the limits by address off, such as for a load test. The log-in lockout by email stays on. */
export const rateLimitsOn = (env: NodeJS.ProcessEnv = process.env) => (env.RATE_LIMIT ?? '').trim().toLowerCase() !== 'off';

/**
 * Whose X-Forwarded-For header to believe (Express's "trust proxy"): by default only proxies on our own network, so a
 * visitor can't make up an address. TRUST_PROXY is a number of proxies, or a list of their addresses and networks.
 */
export function trustedProxies(env: NodeJS.ProcessEnv = process.env): number | string {
  const v = (env.TRUST_PROXY ?? '').trim();
  return /^\d+$/.test(v) ? Number(v) : v || 'loopback, linklocal, uniquelocal';
}

/** "1 minute", "5 minutes" */
export const waitText = (ms: number) => {
  const minutes = Math.max(1, Math.ceil(ms / MINUTE_MS));
  return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
};

interface Request {
  method: string;
  path: string;
  ip?: string;
}
interface Response {
  setHeader(name: string, value: string): void;
  status(code: number): { json(body: unknown): void };
}

/** Refuses requests over the limit with 429, before their body is read. */
export function rateLimit(store: AttemptStore) {
  const logger = new Logger('RateLimit');
  return async (req: Request, res: Response, next: () => void): Promise<void> => {
    const kind = rateLimitClass(req.method, req.path);
    const visitor = kind && rateLimitsOn() ? visitorKey(req.ip) : null;
    if (!kind || !visitor) return next();
    const { max, windowMs } = RATE_LIMITS[kind];
    const { count, resetMs } = await store.hit(`${kind}:${visitor}`, windowMs);
    if (count <= max) return next();
    if (count === max + 1) logger.warn(`${visitor} went over the ${kind} limit of ${max} requests.`);
    const retryAfterSeconds = Math.max(1, Math.ceil(resetMs / 1000));
    res.setHeader('Retry-After', String(retryAfterSeconds));
    res.status(429).json({ code: 'RATE_LIMITED', retryAfterSeconds, message: `Too many requests from your network. Try again in ${waitText(resetMs)}.` });
  };
}
