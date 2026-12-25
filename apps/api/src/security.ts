import { ForbiddenException } from '@nestjs/common';

/**
 * Site-wide security (NFR-004): the headers every answer carries, the check that a change comes from Qademy's own pages,
 * and the settings a live site can't start without. Used by main.ts before anything else sees a request.
 */
interface Req {
  method: string;
  headers: Record<string, string | string[] | undefined>;
}
interface Res {
  setHeader(name: string, value: string): void;
}
type Next = (err?: unknown) => void;

const inProduction = (env: NodeJS.ProcessEnv) => env.NODE_ENV === 'production';

/**
 * Headers on every answer of the API. The course player is served from here too and is framed by the site's own pages, so
 * framing is allowed for the same origin only. A route with stricter needs (a PAN card) sets its own policy over this.
 */
export function securityHeaders(env: NodeJS.ProcessEnv = process.env) {
  return (_req: Req, res: Res, next: Next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Content-Security-Policy', "frame-ancestors 'self'; base-uri 'self'; object-src 'none'");
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (inProduction(env)) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  };
}

const originOf = (address: string | undefined) => {
  try {
    return address ? new URL(address).origin : null;
  } catch {
    return null;
  }
};

/** The sites whose pages may change things: Qademy's own (APP_URL and CORS_ORIGIN). */
export function ownOrigins(env: NodeJS.ProcessEnv = process.env): Set<string> {
  const own = [originOf(env.CORS_ORIGIN ?? 'http://localhost:3000'), originOf(env.APP_URL)];
  return new Set(own.filter((o): o is string => !!o && o !== 'null'));
}

/**
 * Whether a request may go on. Browsers name the page a change comes from in the Origin header, and a page can't alter
 * it, so a change from another site (or from a sealed frame, whose origin is "null") is refused. Requests without the
 * header don't come from a page: the web server, payment providers' signed events, a mail app's one-click unsubscribe.
 */
export function fromOwnSite(method: string, origin: string | undefined, own: Set<string>): boolean {
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  return origin === undefined || own.has(origin);
}

export function sameSiteOnly(env: NodeJS.ProcessEnv = process.env) {
  const own = ownOrigins(env);
  return (req: Req, _res: Res, next: Next) => {
    const { origin } = req.headers;
    if (fromOwnSite(req.method, Array.isArray(origin) ? origin[0] : origin, own)) return next();
    next(new ForbiddenException({ code: 'OTHER_SITE', message: 'This request came from another site. Open Qademy and try again.' }));
  };
}

/** Values in .env.example and infra/docker-compose.yml: public, so never a secret on a live site. */
const EXAMPLE_VALUES: Record<string, RegExp> = {
  DATABASE_URL: /\/\/qademy:qademy@/,
  MEILI_MASTER_KEY: /^qademy-dev-master-key$/,
  S3_SECRET_KEY: /^qademy-secret$/,
};

/** What is wrong with the secrets of a live site; nothing outside production. */
export function secretProblems(env: NodeJS.ProcessEnv = process.env): string[] {
  if (!inProduction(env)) return [];
  const problems: string[] = [];
  const name = env.AUTH_SECRET === undefined ? 'JWT_ACCESS_SECRET' : 'AUTH_SECRET';
  const secret = (env[name] ?? '').trim();
  if (!secret) problems.push('AUTH_SECRET is not set');
  else if (secret.length < 32) problems.push(`${name} is too short or an example value: use a random value of 32 characters or more`);
  for (const [key, example] of Object.entries(EXAMPLE_VALUES)) {
    if (example.test((env[key] ?? '').trim())) problems.push(`${key} still has its example value`);
  }
  return problems;
}
