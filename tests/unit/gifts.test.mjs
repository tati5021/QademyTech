/** Courses bought as a gift (FR-PAY-010): suite UT-GIFT. */
import assert from 'node:assert/strict';
import { GIFT_LIMITS, giftProblems, giftTo } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-GIFT-01', () => {
  assert.deepEqual(giftTo({ email: '  Asha@Example.COM ', name: ' Asha \n Rao ', message: '  Well done!\r\n\r\n\r\n\r\nLove, Dev ' }), { email: 'asha@example.com', name: 'Asha Rao', message: 'Well done!\n\nLove, Dev' });
  assert.deepEqual(giftTo({ email: 5, name: '  ', message: null }), { email: '', name: null, message: null });

  const problems = (input) => Object.keys(giftProblems(giftTo({ email: 'asha@example.com', ...input }), 'Dev@example.com'));
  assert.deepEqual(problems({}), []);
  for (const email of ['', 'asha', 'asha@example', 'a b@example.com', 'a@b.com,c@d.com', '<a@b.com>', 'a@b..com', `${'a'.repeat(250)}@example.com`, 'DEV@example.com']) assert.deepEqual(problems({ email }), ['email'], email);
  assert.deepEqual(problems({ name: 'a'.repeat(GIFT_LIMITS.name), message: 'a'.repeat(GIFT_LIMITS.message) }), []);
  assert.deepEqual(problems({ name: 'a'.repeat(GIFT_LIMITS.name + 1), message: 'a'.repeat(GIFT_LIMITS.message + 1) }), ['name', 'message']);
  for (const message of ['See https://example.com', 'www.example.com']) assert.deepEqual(problems({ message }), ['message'], message);
});
