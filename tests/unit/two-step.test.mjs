/**
 * Two-step sign-in (FR-ACC-006): suite UT-TWO. Reading sign-in and backup codes as people type them, how backup codes
 * are shown, and who must use two-step sign-in.
 */
import assert from 'node:assert/strict';
import { tc } from '../scripts/tc.mjs';

tc('UT-TWO-01', async () => {
  const { readTwoStepCode, readBackupCode, formatBackupCode, twoStepRequired, BACKUP_CODE_ALPHABET, TWO_STEP } = await import('@qademy/shared');

  // Sign-in codes: six digits, spaces and a dash allowed.
  assert.equal(readTwoStepCode('123456'), '123456');
  assert.equal(readTwoStepCode(' 123 456 '), '123456');
  assert.equal(readTwoStepCode('123-456'), '123456');
  assert.equal(readTwoStepCode('012345'), '012345', 'leading zero kept');
  for (const bad of ['12345', '1234567', '12345a', '١٢٣٤٥٦', '', null, 123456, undefined]) assert.equal(readTwoStepCode(bad), null, String(bad));

  // Backup codes: ten characters from an alphabet without look-alikes, any case, with or without the dash.
  assert.equal(readBackupCode('k7q2m-x9pab'), 'k7q2mx9pab');
  assert.equal(readBackupCode('K7Q2M X9PAB'), 'k7q2mx9pab');
  for (const bad of ['k7q2m-x9pa', 'k7q2m-x9pab1', 'k7q2m-x9pa0', 'k7q2m-x9pal', 'k7q2m-x9pa1', '', null, 42]) assert.equal(readBackupCode(bad), null, String(bad));
  for (const c of '01ilo') assert.ok(!BACKUP_CODE_ALPHABET.includes(c), `${c} is left out`);
  assert.equal(formatBackupCode('k7q2mx9pab'), 'k7q2m-x9pab');

  // Staff (the ADMIN role, or any admin role) must use it; learners, instructors and business admins may.
  assert.equal(twoStepRequired(['LEARNER', 'ADMIN'], 'SUPPORT'), true);
  assert.equal(twoStepRequired(['LEARNER', 'ADMIN'], null), true, 'an admin with no admin role is a super admin');
  assert.equal(twoStepRequired(['LEARNER'], 'FINANCE'), true);
  assert.equal(twoStepRequired(['LEARNER', 'INSTRUCTOR'], null), false);
  assert.equal(twoStepRequired(['BUSINESS_ADMIN'], null), false);

  assert.deepEqual(
    [TWO_STEP.codeLength, TWO_STEP.codeMinutes, TWO_STEP.maxAttempts, TWO_STEP.resendSeconds, TWO_STEP.backupCodes],
    [6, 10, 5, 60, 10],
  );
});
