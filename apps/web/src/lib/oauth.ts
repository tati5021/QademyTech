import { cookies } from 'next/headers';
import type { OAuthProviderInfo, SocialSignupPending } from '@qademy/shared';
import { apiFetch } from './api-server';

/** The social sign-in providers to offer (FR-ACC-002); none if the API cannot be reached. */
export async function getOAuthProviders(): Promise<OAuthProviderInfo[]> {
  try {
    const res = await apiFetch('/auth/oauth/providers');
    return res.ok ? ((await res.json()) as OAuthProviderInfo[]) : [];
  } catch {
    return [];
  }
}

/** The new person's details after a social sign-in, while they finish signing up; null if there is none or it expired. */
export async function getPendingSocialSignup(): Promise<SocialSignupPending | null> {
  const cookie = (await cookies()).get('qademy_oauth_signup')?.value;
  if (!cookie) return null;
  try {
    const res = await apiFetch('/auth/oauth/pending', { cookie: `qademy_oauth_signup=${encodeURIComponent(cookie)}` });
    return res.ok ? ((await res.json()) as SocialSignupPending) : null;
  } catch {
    return null;
  }
}
