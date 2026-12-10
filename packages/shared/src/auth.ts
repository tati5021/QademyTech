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
} as const;

/** The signed-in person, as the API returns it from /auth/me, /auth/login and /auth/signup. */
export interface SessionUser {
  id: string;
  name: string;
  email: string;
  initials: string;
  /** Builds courses in the course builder (/instructor). */
  canTeach: boolean;
  /** Reviews submitted courses (/admin/review): admins and content moderators. */
  canReview: boolean;
}

/** "Ada Lovelace" -> "AL"; "ada@x.com" -> "A". */
export function initialsOf(name: string, email = ''): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length >= 2 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0]?.[0] ?? email[0] ?? '?');
  return letters.toUpperCase();
}
