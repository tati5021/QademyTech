import { cookies } from 'next/headers';
import { SESSION_COOKIE, type SessionUser } from '@qademy/shared';

const API_URL = (process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api').replace(/\/$/, '');

/** The signed-in user for this request (asks the API, passing the session cookie along), or null. */
export async function getSessionUser(): Promise<SessionUser | null> {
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
}
