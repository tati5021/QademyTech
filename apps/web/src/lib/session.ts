import { cache } from 'react';
import { cookies } from 'next/headers';
import { DEFAULT_TIME_ZONE, SESSION_COOKIE, type SessionUser } from '@qademy/shared';

const API_URL = (process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api').replace(/\/$/, '');

/**
 * The signed-in user for this request (asks the API, passing the session cookie along), or null. Asked once per
 * request: the layout, header and page share the answer.
 */
export const getSessionUser = cache(async function getSessionUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const res = await fetch(`${API_URL}/auth/me`, {
      headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(token)}` },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return ((await res.json()) as { user: SessionUser | null }).user;
  } catch {
    // If the API is down, show the signed-out header rather than failing the whole page.
    return null;
  }
});

/** The time zone to show this request's dates and times in (FR-ACC-007): the person's, or India time for guests. */
export async function getTimeZone(): Promise<string> {
  return (await getSessionUser())?.timeZone ?? DEFAULT_TIME_ZONE;
}
