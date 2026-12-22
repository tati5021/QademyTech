import { cookies } from 'next/headers';
import { SESSION_COOKIE, type AccountSummary, type NotificationSettings } from '@qademy/shared';
import { apiFetch } from './api-server';

/** The signed-in person's account summary (FR-ACC-008), or null. */
export async function getAccountSummary(): Promise<AccountSummary | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const res = await apiFetch('/account', { cookie: `${SESSION_COOKIE}=${encodeURIComponent(token)}` });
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
    const res = await apiFetch('/account/notifications', { cookie: `${SESSION_COOKIE}=${encodeURIComponent(token)}` });
    return res.ok ? ((await res.json()) as NotificationSettings) : null;
  } catch {
    return null;
  }
}
