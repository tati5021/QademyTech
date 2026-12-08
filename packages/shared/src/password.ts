/**
 * Password policy, shared by the web forms (live checklist) and the API (enforcement).
 *  1. 8 to 12 characters.
 *  2. At least one lowercase and one uppercase letter.
 *  3. At least one special character; the only special characters allowed are ! @ # &.
 *  4. Not one of the account's last three passwords (checked by the API against its stored history).
 */

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 12;
export const PASSWORD_SPECIAL_CHARACTERS = '!@#&';
/** How many recent passwords (including the current one) a new password may not repeat. */
export const PASSWORD_HISTORY_DEPTH = 3;

export type PasswordRuleId = 'length' | 'lowercase' | 'uppercase' | 'special' | 'allowed' | 'history';

export interface PasswordRule {
  id: PasswordRuleId;
  label: string;
  /** Checks the rule in the browser and on the server. Absent for rules only the server can check. */
  test?: (password: string) => boolean;
}

export const passwordRules: readonly PasswordRule[] = [
  {
    id: 'length',
    label: `${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters`,
    test: (p) => p.length >= PASSWORD_MIN_LENGTH && p.length <= PASSWORD_MAX_LENGTH,
  },
  { id: 'lowercase', label: 'At least one lowercase letter (a–z)', test: (p) => /[a-z]/.test(p) },
  { id: 'uppercase', label: 'At least one uppercase letter (A–Z)', test: (p) => /[A-Z]/.test(p) },
  { id: 'special', label: 'At least one special character: ! @ # &', test: (p) => /[!@#&]/.test(p) },
  {
    id: 'allowed',
    label: 'Only letters, numbers and ! @ # & (no spaces or other symbols)',
    test: (p) => p.length > 0 && /^[A-Za-z0-9!@#&]+$/.test(p),
  },
  { id: 'history', label: `Not one of your last ${PASSWORD_HISTORY_DEPTH} passwords` },
];

/** IDs of the rules a password breaks, among those that can be checked without the account's history. */
export function failedPasswordRules(password: string): PasswordRuleId[] {
  return passwordRules.filter((r) => r.test && !r.test(password)).map((r) => r.id);
}

/** Error codes the API returns for password changes. */
export const PasswordErrorCode = {
  RULES: 'PASSWORD_RULES',
  REUSED: 'PASSWORD_REUSED',
  TOKEN_INVALID: 'RESET_TOKEN_INVALID',
} as const;
export type PasswordErrorCode = (typeof PasswordErrorCode)[keyof typeof PasswordErrorCode];
