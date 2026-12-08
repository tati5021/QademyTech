import assert from 'node:assert/strict';
import {
  failedPasswordRules,
  PASSWORD_HISTORY_DEPTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_SPECIAL_CHARACTERS,
  passwordRules,
} from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-PWD-01', () => {
  assert.deepEqual(failedPasswordRules('Abcdef1!'), [], '8 characters');
  assert.deepEqual(failedPasswordRules('Abcdefgh12#&'), [], '12 characters');
  for (const special of PASSWORD_SPECIAL_CHARACTERS) assert.deepEqual(failedPasswordRules(`Learning${special}1`), [], `with ${special}`);
});

tc('UT-PWD-02', () => {
  assert.deepEqual(failedPasswordRules('Abcde1!'), ['length'], '7 characters');
  assert.deepEqual(failedPasswordRules('Abcdefghij1!@'), ['length'], '13 characters');
});

tc('UT-PWD-03', () => {
  assert.deepEqual(failedPasswordRules('ABCDEFG1!'), ['lowercase']);
  assert.deepEqual(failedPasswordRules('abcdefg1!'), ['uppercase']);
});

tc('UT-PWD-04', () => {
  assert.deepEqual(failedPasswordRules('Abcdefg12'), ['special']);
});

tc('UT-PWD-05', () => {
  for (const bad of ['Abcdef1!$', 'Abcdef1!%', 'Abc def1!', 'Abcdéf1!']) {
    assert.ok(failedPasswordRules(bad).includes('allowed'), `"${bad}" should fail "allowed"`);
  }
  // A disallowed symbol does not count as the required special character.
  assert.deepEqual(failedPasswordRules('Abcdefg1$').sort(), ['allowed', 'special']);
});

tc('UT-PWD-06', () => {
  assert.deepEqual(failedPasswordRules('').sort(), ['allowed', 'length', 'lowercase', 'special', 'uppercase']);
});

tc('UT-PWD-07', () => {
  assert.deepEqual(passwordRules.map((r) => r.id), ['length', 'lowercase', 'uppercase', 'special', 'allowed', 'history']);
  assert.equal(PASSWORD_MIN_LENGTH, 8);
  assert.equal(PASSWORD_MAX_LENGTH, 12);
  assert.equal(PASSWORD_SPECIAL_CHARACTERS, '!@#&');
  assert.equal(PASSWORD_HISTORY_DEPTH, 3);
  const history = passwordRules.find((r) => r.id === 'history');
  assert.equal(history.test, undefined, 'the history rule can only be checked by the server');
  assert.match(history.label, /last 3 passwords/);
  for (const r of passwordRules) assert.ok(r.label.length > 5, `rule ${r.id} has a label to show in the checklist`);
});
