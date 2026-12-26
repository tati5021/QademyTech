import { Logger } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { allowsStatistics } from './modules/system/request-log';

/**
 * What people do on Qademy, for product statistics in PostHog (NFR-015): only for those who allow Statistics in Cookie
 * settings (NFR-005), only when POSTHOG_KEY is set, and sent by the server, so nothing is loaded or kept on a device.
 * A person is a code made from their id with our secret: PostHog can count people, and can't tell who they are.
 *
 * What isn't part of a visit, such as a payment only Razorpay tells us about, isn't counted: nobody can be asked then.
 */
export type ProductEvent = 'signed_up' | 'enrolled' | 'lecture_completed' | 'course_completed' | 'purchased';

interface Entry {
  event: ProductEvent;
  distinct_id: string;
  timestamp: string;
  properties: Record<string, string | number | boolean>;
}
const SEND_MS = 5000;
const AT_ONCE = 100;
/** Kept while PostHog can't be reached; the oldest go first. */
const KEEP = 2000;
const waiting: Entry[] = [];
const logger = new Logger('ProductEvents');
let timer: NodeJS.Timeout | undefined;
let told = false;

export const personCode = (userId: string, env: NodeJS.ProcessEnv = process.env) =>
  createHmac('sha256', env.AUTH_SECRET ?? env.JWT_ACCESS_SECRET ?? 'development').update(`statistics:${userId}`).digest('hex').slice(0, 32);

export function track(event: ProductEvent, userId: string, properties: Entry['properties'] = {}): void {
  if (!process.env.POSTHOG_KEY || !allowsStatistics()) return;
  waiting.push({
    event,
    distinct_id: personCode(userId),
    timestamp: new Date().toISOString(),
    // No profile of the person, and no place worked out from an address.
    properties: { ...properties, $process_person_profile: false, $geoip_disable: true, $lib: 'qademy-api' },
  });
  if (waiting.length > KEEP) waiting.splice(0, waiting.length - KEEP);
  timer ??= setTimeout(() => void send(), SEND_MS).unref();
}

async function send(): Promise<void> {
  const batch = waiting.splice(0, AT_ONCE);
  try {
    const host = (process.env.POSTHOG_HOST || 'https://eu.i.posthog.com').replace(/\/+$/, '');
    const res = await fetch(`${host}/batch/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ api_key: process.env.POSTHOG_KEY, batch }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`it answered ${res.status}`);
    told = false;
  } catch (err) {
    waiting.unshift(...batch);
    if (!told) logger.warn(`Product events wait: ${(err as Error).message}`);
    told = true;
  }
  timer = waiting.length ? setTimeout(() => void send(), told ? 60_000 : 100).unref() : undefined;
}
