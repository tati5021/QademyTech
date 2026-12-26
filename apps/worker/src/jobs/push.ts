import { prisma } from '@qademy/db';
import type { PushJob } from '@qademy/shared';

/**
 * Push notifications to the mobile app (FR-NOT-006), through Expo's push service, which passes them to Apple's and
 * Google's. EXPO_ACCESS_TOKEN is needed only when the Expo project asks for one. What was sent is looked up a quarter of
 * an hour later, as Expo advises: a phone the app was removed from is forgotten.
 */
const service = () => (process.env.EXPO_PUSH_URL || 'https://exp.host/--/api/v2/push').replace(/\/$/, '');
const RECEIPTS_AFTER_MS = 15 * 60_000;

interface Ticket {
  status: 'ok' | 'error';
  id?: string;
  message?: string;
  details?: { error?: string };
}

async function ask<T>(path: string, body: unknown): Promise<T> {
  const token = process.env.EXPO_ACCESS_TOKEN;
  const res = await fetch(`${service()}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`the push service answered ${res.status}`);
  return ((await res.json()) as { data: T }).data;
}

async function settle(results: [string, Ticket | undefined][]): Promise<void> {
  const gone = results.filter(([, r]) => r?.details?.error === 'DeviceNotRegistered').map(([token]) => token);
  if (gone.length) await prisma.pushDevice.deleteMany({ where: { token: { in: gone } } });
  for (const [, r] of results) if (r?.status === 'error' && r.details?.error !== 'DeviceNotRegistered') console.error(`[push] not delivered: ${r.details?.error ?? r.message}`);
}

export async function sendPush(job: PushJob, later: (job: PushJob, delay: number) => Promise<unknown>): Promise<void> {
  if ('receipts' in job) {
    const answers = await ask<Record<string, Ticket>>('/getReceipts', { ids: Object.keys(job.receipts) });
    return settle(Object.entries(job.receipts).map(([id, token]) => [token, answers[id]]));
  }
  const tickets = await ask<Ticket[]>('/send', job.messages.map((m) => ({ ...m, sound: 'default', channelId: 'default' })));
  await settle(job.messages.map((m, i) => [m.to, tickets[i]]));
  const receipts = Object.fromEntries(tickets.flatMap((t, i) => (t.status === 'ok' && t.id ? [[t.id, job.messages[i].to]] : [])));
  if (Object.keys(receipts).length) await later({ receipts }, RECEIPTS_AFTER_MS);
}
