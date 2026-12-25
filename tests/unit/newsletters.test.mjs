/** Newsletters (FR-NOT-005): what one may hold, and its audience in words (UT-NWS-01). */
import assert from 'node:assert/strict';
import { audienceText, cleanNewsletter, newsletterProblem } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

const letter = (more = {}) => ({ subject: 'New courses', body: 'Three new courses.', buttonLabel: '', link: '', audience: { group: 'everyone', category: null, countries: [] }, ...more });

tc('UT-NWS-01', () => {
  const clean = cleanNewsletter(letter({ subject: ' New \n courses ', body: '\r\nOne.\r\n\r\nTwo. ', link: ' /courses ', audience: { group: 'new', category: '', countries: ['IN', 'AE', 'IN'] } }));
  assert.deepEqual([clean.subject, clean.body, clean.link, clean.audience], ['New courses', 'One.\n\nTwo.', '/courses', { group: 'new', category: null, countries: ['AE', 'IN'] }]);

  assert.equal(newsletterProblem(letter()), null);
  assert.equal(newsletterProblem(letter({ buttonLabel: 'See them', link: '/courses?sort=new' })), null);
  assert.match(newsletterProblem(letter({ subject: '' })), /subject/);
  assert.match(newsletterProblem(letter({ subject: 'x'.repeat(121) })), /at most 120/);
  assert.match(newsletterProblem(letter({ body: '' })), /Write the text/);
  assert.match(newsletterProblem(letter({ body: 'x'.repeat(10_001) })), /10,000/);
  for (const half of [{ buttonLabel: 'Go' }, { link: '/courses' }]) assert.match(newsletterProblem(letter(half)), /both/);
  for (const link of ['https://example.com', '//example.com', 'javascript:alert(1)', '/\\example.com']) assert.match(newsletterProblem(letter({ buttonLabel: 'Go', link })), /page on Qademy/, link);

  const country = (c) => ({ IN: 'India', AE: 'United Arab Emirates' })[c];
  assert.equal(audienceText(letter().audience, null, country), 'Everyone');
  assert.equal(audienceText({ group: 'instructors', category: 'x', countries: ['IN', 'AE'] }, 'Python', country), 'Instructors; learning or interested in Python; in India, United Arab Emirates');
  assert.match(audienceText({ group: 'everyone', category: 'x', countries: [] }, null, country), /no longer here/);
});
