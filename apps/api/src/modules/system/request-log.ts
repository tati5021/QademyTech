import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { CONSENT_COOKIE, readConsent, scrubPath } from '@qademy/shared';
import type { RequestMetrics } from './request-metrics';

/** The number of the request being answered, which its log lines and error reports carry (NFR-016). */
const current = new AsyncLocalStorage<{ number: string; cookies: string }>();
export const requestNumber = () => current.getStore()?.number;
/** Whether the person asking allows Statistics in Cookie settings; never outside a request. */
export const allowsStatistics = () => !!readConsent(new RegExp(`(?:^|; )${CONSENT_COOKIE}=([^;]*)`).exec(current.getStore()?.cookies ?? '')?.[1])?.statistics;

interface Req {
  method: string;
  path: string;
  headers: { cookie?: string };
  route?: { path?: unknown };
}
interface Res {
  statusCode: number;
  setHeader(name: string, value: string): unknown;
  getHeader(name: string): unknown;
  on(event: 'finish', listener: () => void): unknown;
}
export interface Answered {
  route: string;
  status: number;
  ms: number;
}

/** Gives every request a number, which its answer carries as X-Request-Id, counts it, and hands it to `log` once answered. */
export function requestLog(metrics: RequestMetrics, log: (answered: Answered, number: string) => void) {
  return (req: Req, res: Res, next: () => void) => {
    const number = randomUUID();
    const started = performance.now();
    const { method, path } = req; // Express changes path on the way
    res.setHeader('X-Request-Id', number);
    res.on('finish', () => {
      if (path.startsWith('/api/health')) return;
      const ms = Math.round(performance.now() - started);
      metrics.count(res.statusCode, /^application\/json\b/.test(String(res.getHeader('content-type') ?? '')) ? ms : null);
      const route = typeof req.route?.path === 'string' ? req.route.path : scrubPath(path);
      log({ route: `${method} ${route}`, status: res.statusCode, ms }, number);
    });
    current.run({ number, cookies: req.headers.cookie ?? '' }, next);
  };
}
