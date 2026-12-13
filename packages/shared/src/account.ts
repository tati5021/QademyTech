/** Your data and deleting your account (FR-ACC-008). */
import type { OAuthProviderId } from './auth';

/** GET /api/account: what the Account page shows. */
export interface AccountSummary {
  name: string;
  email: string;
  createdAt: string;
  /** The account has a password (email log-in). Without one, deleting is confirmed by typing the email. */
  hasPassword: boolean;
  /** Google, LinkedIn or GitHub accounts linked for signing in. */
  providers: OAuthProviderId[];
  /** Why the account cannot be deleted here, or null if it can. */
  deleteBlockedReason: string | null;
  /** The public profile (FR-ACC-005). */
  profile: Profile;
  /** Interests to offer: the catalog's subjects. Others can be typed. */
  interestSuggestions: string[];
}

// ------------------------------------------------------------------------------------------------ profile (FR-ACC-005)

/** What others see: on course pages for instructors, and in the header for the person. */
export interface Profile {
  name: string;
  headline: string | null;
  bio: string | null;
  /** /media/avatars/<file>.webp, or null for initials. */
  avatarUrl: string | null;
  interests: string[];
}

/** PATCH /api/account/profile */
export interface ProfileUpdate {
  name: string;
  headline: string;
  bio: string;
  interests: string[];
}

export const PROFILE_LIMITS = {
  name: 120,
  headline: 60,
  bio: 1000,
  interests: 10,
  interest: 40,
  /** Photo upload size, in bytes. */
  photoBytes: 5 * 1024 * 1024,
  /** Photos are stored square at this size. */
  photoPixels: 400,
} as const;

/** Photo types accepted for upload (the file itself is checked, not only its type). */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

/** Collapse spaces; drop control characters. */
export const cleanLine = (s: string) => s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();

/** Keep line breaks (at most one blank line in a row); drop other control characters and trailing spaces. */
export const cleanText = (s: string) =>
  s
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ')
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

/** Trim, drop empty and repeated (ignoring case) interests, keep the first spelling and the order. */
export function normalizeInterests(list: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const v = cleanLine(raw);
    const key = v.toLowerCase();
    if (!v || seen.has(key)) continue;
    seen.add(key);
    out.push(v);
  }
  return out;
}

/** Problems with a profile update, by field; empty when it can be saved. */
export function profileErrors(p: ProfileUpdate): Partial<Record<keyof ProfileUpdate, string>> {
  const e: Partial<Record<keyof ProfileUpdate, string>> = {};
  const name = cleanLine(p.name);
  if (!name) e.name = 'Enter your name.';
  else if (name.length > PROFILE_LIMITS.name) e.name = `Use at most ${PROFILE_LIMITS.name} characters.`;
  if (cleanLine(p.headline).length > PROFILE_LIMITS.headline) e.headline = `Use at most ${PROFILE_LIMITS.headline} characters.`;
  if (cleanText(p.bio).length > PROFILE_LIMITS.bio) e.bio = `Use at most ${PROFILE_LIMITS.bio} characters.`;
  const interests = normalizeInterests(p.interests);
  if (interests.length > PROFILE_LIMITS.interests) e.interests = `Choose at most ${PROFILE_LIMITS.interests} interests.`;
  else if (interests.some((i) => i.length > PROFILE_LIMITS.interest)) e.interests = `Keep each interest to ${PROFILE_LIMITS.interest} characters.`;
  return e;
}

/** POST /api/account/delete */
export interface DeleteAccountRequest {
  /** Accounts with a password confirm with it. */
  password?: string;
  /** Accounts without a password confirm by typing their email. */
  confirmEmail?: string;
}

/** Machine-readable `code` values in account error replies. */
export const AccountErrorCode = {
  PASSWORD_INCORRECT: 'PASSWORD_INCORRECT',
  EMAIL_MISMATCH: 'EMAIL_MISMATCH',
  DELETE_BLOCKED: 'ACCOUNT_DELETE_BLOCKED',
} as const;
