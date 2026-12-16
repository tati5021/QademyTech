import { cookies } from 'next/headers';
import { SESSION_COOKIE, TWO_STEP_COOKIE, type TwoStepSignIn, type TwoStepStatus } from '@qademy/shared';

const API_URL = (process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api').replace(/\/$/, '');

/** The sign-in waiting for its emailed code (FR-ACC-006), from the two-step cookie; null when there is none or it expired. */
export async function getPendingSignIn(): Promise<TwoStepSignIn | null> {
  const token = (await cookies()).get(TWO_STEP_COOKIE)?.value;
  if (!token) return null;
  try {
    const res = await fetch(`${API_URL}/auth/two-step`, { headers: { cookie: `${TWO_STEP_COOKIE}=${encodeURIComponent(token)}` }, cache: 'no-store' });
    return res.ok ? ((await res.json()) as TwoStepSignIn) : null;
  } catch {
    return null;
  }
}

/** The signed-in person's two-step sign-in settings (FR-ACC-006), or null. */
export async function getTwoStepStatus(): Promise<TwoStepStatus | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const res = await fetch(`${API_URL}/account/two-step`, { headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(token)}` }, cache: 'no-store' });
    return res.ok ? ((await res.json()) as TwoStepStatus) : null;
  } catch {
    return null;
  }
}
