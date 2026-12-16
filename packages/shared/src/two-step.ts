/**
 * Two-step sign-in (FR-ACC-006): after the password (or Google, LinkedIn or GitHub), a 6-digit code emailed to the
 * account's address. Backup codes get people in when the email can't be reached. Optional for learners and
 * instructors; staff must turn it on before using the admin screens.
 */
import type { AdminRole, UserRole } from './roles';

export const TWO_STEP = {
  codeLength: 6,
  /** Minutes a code works. */
  codeMinutes: 10,
  /** Wrong tries before a code stops working. */
  maxAttempts: 5,
  /** Seconds between new codes. */
  resendSeconds: 60,
  /** Codes one sign-in can send. */
  maxSends: 5,
  /** Minutes the sign-in step (the cookie) lasts. */
  signInMinutes: 15,
  backupCodes: 10,
} as const;

/** The signed cookie that carries a sign-in between the password and the code. */
export const TWO_STEP_COOKIE = 'qademy_two_step';

/** Staff must use two-step sign-in: they see accounts, PANs and the audit log. */
export const twoStepRequired = (roles: readonly UserRole[], adminRole: AdminRole | null) =>
  roles.includes('ADMIN') || adminRole !== null;

/** "123 456" or "123456" → "123456"; null unless it is six digits. */
export function readTwoStepCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const code = value.replace(/[\s-]/g, '');
  return /^\d{6}$/.test(code) ? code : null;
}

/** Letters and digits that can't be mistaken for one another (no 0/o, 1/l/i). */
export const BACKUP_CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/** "K7Q2M-X9PAB", "k7q2mx9pab" → "k7q2mx9pab"; null unless it is ten characters from the alphabet. */
export function readBackupCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const code = value.replace(/[\s-]/g, '').toLowerCase();
  return code.length === 10 && [...code].every((c) => BACKUP_CODE_ALPHABET.includes(c)) ? code : null;
}

/** "k7q2mx9pab" → "k7q2m-x9pab", as backup codes are shown. */
export const formatBackupCode = (code: string) => `${code.slice(0, 5)}-${code.slice(5)}`;

/** What a code is for, as the email says it. */
export type TwoStepPurpose = 'SIGN_IN' | 'TURN_ON' | 'TURN_OFF' | 'NEW_BACKUP_CODES';
export const TWO_STEP_PURPOSE_TEXT: Record<TwoStepPurpose, string> = {
  SIGN_IN: 'finish signing in',
  TURN_ON: 'turn on two-step sign-in',
  TURN_OFF: 'turn off two-step sign-in',
  NEW_BACKUP_CODES: 'make new backup codes',
};

/** GET /account/two-step. */
export interface TwoStepStatus {
  enabled: boolean;
  enabledAt: string | null;
  /** Staff can't turn it off. */
  required: boolean;
  backupCodesLeft: number;
  /** Where codes are sent, masked (maskEmail). */
  email: string;
}

/** The answer to a password (or social) sign-in when a code is needed: no session yet. */
export interface TwoStepPending {
  twoStep: true;
  email: string;
  expiresInMinutes: number;
}

/** GET /auth/two-step: the sign-in waiting for its code. */
export interface TwoStepSignIn {
  email: string;
  /** Seconds before another code can be sent (0: now). */
  resendInSeconds: number;
}

/** Turning on, or new backup codes: the codes, shown once. */
export interface BackupCodesIssued {
  backupCodes: string[];
}

export const TwoStepErrorCode = {
  /** The sign-in step has expired, or was never started: log in again. */
  EXPIRED: 'TWO_STEP_EXPIRED',
  WRONG_CODE: 'TWO_STEP_WRONG_CODE',
  /** Too many wrong codes, or too many sent. */
  TOO_MANY: 'TWO_STEP_TOO_MANY',
  /** Staff without two-step sign-in, on an admin screen. */
  REQUIRED: 'TWO_STEP_REQUIRED',
  /** Staff can't turn it off. */
  CANT_TURN_OFF: 'TWO_STEP_CANT_TURN_OFF',
  ALREADY_ON: 'TWO_STEP_ALREADY_ON',
  NOT_ON: 'TWO_STEP_NOT_ON',
} as const;
