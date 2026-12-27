/** The Terms of Use agree with what the code does: suite UT-TRM. */
import assert from 'node:assert/strict';
import { EXAM_LIMITS, GIFT_LIMITS, policyBlanks, RENEWAL_REMINDER_DAYS, TERMS, TERMS_DRAFT, TERMS_VERSION } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

tc('UT-TRM-01', () => {
  assert.match(TERMS_VERSION, /^\d{4}-\d{2}-\d{2}$/);
  if (!TERMS_DRAFT) assert.deepEqual(policyBlanks(TERMS), [], 'published terms still have blanks');
  assert.equal(new Set(TERMS.map((s) => s.id)).size, TERMS.length);
  const says = (id, text) => assert.ok(JSON.stringify(TERMS.find((s) => s.id === id)).includes(text), text);
  says('subscriptions', `${RENEWAL_REMINDER_DAYS.MONTHLY} days before a month ends and ${RENEWAL_REMINDER_DAYS.ANNUAL} days before a year ends`);
  says('refunds', 'Payments are not refunded.');
  says('gifts-and-teams', `${WORDS[GIFT_LIMITS.sends]} times in all`);
  says('exams', `leaving the exam ${WORDS[EXAM_LIMITS.leaves]} times hands it in`);
});
