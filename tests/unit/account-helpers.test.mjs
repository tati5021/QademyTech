import assert from 'node:assert/strict';
import { AuthErrorCode, initialsOf, PasswordErrorCode, SESSION_COOKIE, SIGNUP_CODE_LENGTH } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-USR-01', () => {
  assert.equal(initialsOf('Ada Lovelace'), 'AL');
  assert.equal(initialsOf('ada king lovelace'), 'AL', 'first and last names');
  assert.equal(initialsOf('  ada  '), 'A');
  assert.equal(initialsOf('', 'zoe@example.com'), 'Z');
  assert.equal(initialsOf('', ''), '?');
});

tc('UT-USR-02', () => {
  assert.equal(SESSION_COOKIE, 'qademy_session');
  assert.equal(SIGNUP_CODE_LENGTH, 6);
  assert.deepEqual(AuthErrorCode, {
    INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
    TOO_MANY_ATTEMPTS: 'TOO_MANY_ATTEMPTS',
    CODE_INVALID: 'SIGNUP_CODE_INVALID',
    CODE_EXPIRED: 'SIGNUP_CODE_EXPIRED',
    VERIFICATION_REQUIRED: 'EMAIL_VERIFICATION_REQUIRED',
    EMAIL_TAKEN: 'EMAIL_TAKEN',
    ACCOUNT_SUSPENDED: 'ACCOUNT_SUSPENDED', // FR-ADM-001: the right password for a suspended account
  });
  assert.deepEqual(PasswordErrorCode, { RULES: 'PASSWORD_RULES', REUSED: 'PASSWORD_REUSED', TOKEN_INVALID: 'RESET_TOKEN_INVALID' });
});
