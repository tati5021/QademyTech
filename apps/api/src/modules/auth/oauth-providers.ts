import { createHash } from 'node:crypto';
import { OAUTH_PROVIDER_NAMES, OAUTH_PROVIDERS, type OAuthProviderId, type OAuthProviderInfo } from '@qademy/shared';
import { readToken } from './signed-token';

/** What Qademy needs from a provider's account. */
export interface OAuthProfile {
  provider: OAuthProviderId;
  /** The provider's stable id for the account (Google/LinkedIn "sub", GitHub user id). */
  providerAccountId: string;
  /** Only an email the provider says is verified; null otherwise. */
  email: string | null;
  firstName: string;
  lastName: string;
}

interface ProviderConfig {
  authorizeUrl: string;
  tokenUrl: string;
  scope: string;
  /** Proof Key for Code Exchange: sent where the provider supports it for web apps. */
  pkce: boolean;
  profile: (accessToken: string) => Promise<Omit<OAuthProfile, 'provider'>>;
}

const env = (p: OAuthProviderId) => ({
  id: process.env[`${p.toUpperCase()}_CLIENT_ID`]?.trim() || null,
  secret: process.env[`${p.toUpperCase()}_CLIENT_SECRET`]?.trim() || null,
});

/** `live` with keys; `test` without keys outside production (unless OAUTH_TEST_PROVIDERS=off); otherwise not offered. */
export function providerMode(p: OAuthProviderId): 'live' | 'test' | null {
  const { id, secret } = env(p);
  if (id && secret) return 'live';
  if (process.env.NODE_ENV === 'production' || process.env.OAUTH_TEST_PROVIDERS === 'off') return null;
  return 'test';
}

export const availableProviders = (): OAuthProviderInfo[] =>
  OAUTH_PROVIDERS.flatMap((id) => {
    const mode = providerMode(id);
    return mode ? [{ id, name: OAUTH_PROVIDER_NAMES[id], mode }] : [];
  });

const splitName = (full: string | null | undefined, given?: string | null, family?: string | null) => {
  if (given || family) return { firstName: (given ?? '').trim(), lastName: (family ?? '').trim() };
  const parts = (full ?? '').trim().split(/\s+/).filter(Boolean);
  return { firstName: parts[0] ?? '', lastName: parts.slice(1).join(' ') };
};

async function getJson<T>(url: string, accessToken: string, extra: Record<string, string> = {}): Promise<T> {
  const res = await fetch(url, { headers: { authorization: `Bearer ${accessToken}`, accept: 'application/json', 'user-agent': 'Qademy', ...extra } });
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return (await res.json()) as T;
}

/** OpenID Connect userinfo (Google and LinkedIn give the same claims). */
async function oidcProfile(url: string, accessToken: string) {
  const u = await getJson<{ sub: string; email?: string; email_verified?: boolean | string; name?: string; given_name?: string; family_name?: string }>(url, accessToken);
  const verified = u.email_verified === true || u.email_verified === 'true';
  return { providerAccountId: String(u.sub), email: verified && u.email ? u.email.toLowerCase() : null, ...splitName(u.name, u.given_name, u.family_name) };
}

const CONFIG: Record<OAuthProviderId, ProviderConfig> = {
  google: {
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scope: 'openid email profile',
    pkce: true,
    profile: (t) => oidcProfile('https://openidconnect.googleapis.com/v1/userinfo', t),
  },
  linkedin: {
    authorizeUrl: 'https://www.linkedin.com/oauth/v2/authorization',
    tokenUrl: 'https://www.linkedin.com/oauth/v2/accessToken',
    scope: 'openid profile email',
    pkce: false,
    profile: (t) => oidcProfile('https://api.linkedin.com/v2/userinfo', t),
  },
  github: {
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    scope: 'read:user user:email',
    pkce: false,
    profile: async (t) => {
      const user = await getJson<{ id: number; name: string | null; login: string }>('https://api.github.com/user', t);
      // The profile's public email may be missing or unverified: take the primary verified one from the email list.
      const emails = await getJson<{ email: string; primary: boolean; verified: boolean }[]>('https://api.github.com/user/emails', t);
      const email = emails.find((e) => e.primary && e.verified) ?? emails.find((e) => e.verified);
      return { providerAccountId: String(user.id), email: email ? email.email.toLowerCase() : null, ...splitName(user.name ?? user.login) };
    },
  },
};

/** The provider's sign-in page for this attempt. */
export function authorizeUrl(p: OAuthProviderId, redirectUri: string, state: string, codeChallenge: string): string {
  const c = CONFIG[p];
  const q = new URLSearchParams({ client_id: env(p).id!, redirect_uri: redirectUri, response_type: 'code', scope: c.scope, state });
  if (c.pkce) {
    q.set('code_challenge', codeChallenge);
    q.set('code_challenge_method', 'S256');
  }
  if (p === 'google') q.set('prompt', 'select_account');
  return `${c.authorizeUrl}?${q}`;
}

export const pkceChallenge = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');

/** Swap the code from the callback for the account's profile. */
export async function exchangeCode(p: OAuthProviderId, code: string, redirectUri: string, verifier: string): Promise<OAuthProfile> {
  if (providerMode(p) === 'test') {
    // The local test page signs what was typed into it (see OAuthController.testAuthorize).
    const t = readToken<Omit<OAuthProfile, 'provider'> & { provider: string }>('oauth-test-code', code);
    if (!t || t.provider !== p) throw new Error('invalid test code');
    return { provider: p, providerAccountId: t.providerAccountId, email: t.email, firstName: t.firstName, lastName: t.lastName };
  }
  const c = CONFIG[p];
  const { id, secret } = env(p);
  const form = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, client_id: id!, client_secret: secret! });
  if (c.pkce) form.set('code_verifier', verifier);
  const res = await fetch(c.tokenUrl, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, body: form });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; error?: string };
  if (!res.ok || !body.access_token) throw new Error(`token exchange failed (${res.status} ${body.error ?? ''})`);
  return { provider: p, ...(await c.profile(body.access_token)) };
}
