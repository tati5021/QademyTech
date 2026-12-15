import { cookies } from 'next/headers';
import { SESSION_COOKIE, type AccountSummary, type NotificationSettings } from '@qademy/shared';

const API_URL = (process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api').replace(/\/$/, '');

/** The signed-in person's account summary (FR-ACC-008), or null. */
export async function getAccountSummary(): Promise<AccountSummary | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const res = await fetch(`${API_URL}/account`, { headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(token)}` }, cache: 'no-store' });
    return res.ok ? ((await res.json()) as AccountSummary) : null;
  } catch {
    return null;
  }
}

/** The signed-in person's notification choices (FR-NOT-007), or null. */
export async function getNotificationSettings(): Promise<NotificationSettings | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const res = await fetch(`${API_URL}/account/notifications`, { headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(token)}` }, cache: 'no-store' });
    return res.ok ? ((await res.json()) as NotificationSettings) : null;
  } catch {
    return null;
  }
}
