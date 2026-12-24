/** Shared between the API and the web app for sign-up, log-in and sessions. */

/** The httpOnly cookie that carries the session token. */
export const SESSION_COOKIE = 'qademy_session';

export const SIGNUP_CODE_LENGTH = 6;

/** Machine-readable `code` values in auth error replies. */
export const AuthErrorCode = {
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  TOO_MANY_ATTEMPTS: 'TOO_MANY_ATTEMPTS',
  CODE_INVALID: 'SIGNUP_CODE_INVALID',
  CODE_EXPIRED: 'SIGNUP_CODE_EXPIRED',
  VERIFICATION_REQUIRED: 'EMAIL_VERIFICATION_REQUIRED',
  EMAIL_TAKEN: 'EMAIL_TAKEN',
  ACCOUNT_SUSPENDED: 'ACCOUNT_SUSPENDED',
} as const;

/** The signed-in person, as the API returns it from /auth/me, /auth/login and /auth/signup. */
export interface SessionUser {
  id: string;
  name: string;
  email: string;
  initials: string;
  /** Profile photo (FR-ACC-005), or null to show the initials. */
  avatarUrl: string | null;
  /** Builds courses in the course builder (/instructor). */
  canTeach: boolean;
  /** Reviews submitted courses (/admin/review): admins and content moderators. */
  canReview: boolean;
  /** Manages accounts (/admin/users): super admins and support admins (FR-ADM-001). */
  canManageUsers: boolean;
  /** Sees the whole audit log (/admin/audit): super admins (FR-ADM-012). */
  canViewAudit: boolean;
  /** Checks instructors' identity and tax details (/admin/verifications): finance and super admins (FR-ADM-009). */
  canVerifyInstructors: boolean;
  /** FR-ACC-007: the time zone dates and times are shown in (IANA, such as "Asia/Kolkata"). */
  timeZone: string;
  /** FR-ACC-007: the languages the person learns in; the catalog and search start filtered to them. */
  courseLanguages: string[];
  /** FR-PAY-003: the currency chosen to show beside rupee prices, or null for that of their country. */
  currency: string | null;
  /** The currency of the country they signed up with; the rupee when we don't cover it. */
  homeCurrency: string;
  /** FR-PAY-013: the country whose regional prices they get, if it has any; null for the usual prices. */
  priceCountry: string | null;
  /** FR-ACC-006: two-step sign-in is on. */
  twoStep: boolean;
  /** FR-ACC-006: staff who haven't turned on two-step sign-in, which they need before the admin screens. */
  mustTurnOnTwoStep: boolean;
}

/** "Ada Lovelace" -> "AL"; "ada@x.com" -> "A". */
export function initialsOf(name: string, email = ''): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length >= 2 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0]?.[0] ?? email[0] ?? '?');
  return letters.toUpperCase();
}

// ------------------------------------------------------------------------------------------ social sign-in (FR-ACC-002)

export const OAUTH_PROVIDERS = ['google', 'linkedin', 'github'] as const;
export type OAuthProviderId = (typeof OAUTH_PROVIDERS)[number];
export const OAUTH_PROVIDER_NAMES: Record<OAuthProviderId, string> = { google: 'Google', linkedin: 'LinkedIn', github: 'GitHub' };
export const isOAuthProvider = (value: unknown): value is OAuthProviderId => typeof value === 'string' && (OAUTH_PROVIDERS as readonly string[]).includes(value);

/**
 * A provider offered on the log-in and sign-up pages. `live`: the real provider (its app keys are set). `test`: a local
 * stand-in page for development without keys (never in production).
 */
export interface OAuthProviderInfo {
  id: OAuthProviderId;
  name: string;
  mode: 'live' | 'test';
}

/** Someone new who signed in with a provider and still has to finish creating their account. GET /auth/oauth/pending */
export interface SocialSignupPending {
  provider: OAuthProviderId;
  providerName: string;
  email: string;
  firstName: string;
  lastName: string;
}

/** Why a social sign-in did not work: `?oauth_error=` on the log-in and sign-up pages. */
export const OAUTH_ERROR_MESSAGES = {
  CANCELLED: 'Sign-in was cancelled. You can try again, or use your email.',
  EXPIRED: 'That sign-in took too long or was started in another window. Please try again.',
  FAILED: 'We could not sign you in with that account just now. Please try again, or use your email.',
  NO_VERIFIED_EMAIL: 'That account has no verified email address, which Qademy needs. Verify your email with the provider, or sign up with your email.',
  ACCOUNT_UNAVAILABLE: 'This Qademy account cannot be used. Contact support if you think this is a mistake.',
  NOT_AVAILABLE: 'Signing in with that provider is not available.',
} as const;
export type OAuthErrorCode = keyof typeof OAUTH_ERROR_MESSAGES;
export const oauthErrorMessage = (code: unknown): string | null =>
  typeof code === 'string' && code in OAUTH_ERROR_MESSAGES ? OAUTH_ERROR_MESSAGES[code as OAuthErrorCode] : null;

/** Countries offered at sign-up (ISO 3166-1 alpha-2). */
export const COUNTRY_CODES = ['IN', 'US', 'GB', 'CA', 'AU', 'NZ', 'IE', 'SG', 'MY', 'AE', 'SA', 'QA', 'DE', 'FR', 'NL', 'ES', 'IT', 'SE', 'CH', 'ZA', 'NG', 'KE', 'BD', 'LK', 'NP', 'PK', 'PH', 'ID', 'JP', 'KR', 'BR', 'MX'] as const;
