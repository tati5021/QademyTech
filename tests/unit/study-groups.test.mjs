/** Study groups (FR-COM-004): what a group and a message may hold, and the plan (UT-SGR-01, UT-SGR-02). */
import assert from 'node:assert/strict';
import { checkGroupMessage, checkModeration, cleanStudyGroup, plannedPct, REPORT_TARGETS, studyGroupProblem, topicOfNotificationType } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

const group = (more = {}) => ({ name: 'Evening learners', about: '', size: 10, startsOn: null, endsOn: null, ...more });

tc('UT-SGR-01', () => {
  assert.deepEqual(cleanStudyGroup({ name: '  Evening \n learners ', about: 'One.\r\n\r\n\r\n\r\nTwo. ', size: '10', startsOn: '', endsOn: undefined }), group({ about: 'One.\n\nTwo.' }));
  assert.equal(studyGroupProblem(cleanStudyGroup(null)) !== null, true);
  assert.equal(studyGroupProblem(group()), null);
  assert.equal(studyGroupProblem(group({ startsOn: '2027-01-01', endsOn: '2027-03-31' })), null);
  for (const [more, says] of [
    [{ name: 'ab' }, /at least 3/],
    [{ name: 'x'.repeat(61) }, /60/],
    [{ about: 'x'.repeat(501) }, /500/],
    [{ size: 7 }, /how many/],
    [{ size: NaN }, /how many/],
    [{ startsOn: '2027-01-01' }, /both/],
    [{ startsOn: '2027-02-30', endsOn: '2027-03-31' }, /as dates/],
    [{ startsOn: '2027-01-01', endsOn: '2027-01-01' }, /after the start/],
    [{ startsOn: '2027-01-01', endsOn: '2028-02-01' }, /a year/],
  ]) assert.match(studyGroupProblem(group(more)) ?? '', says, JSON.stringify(more));
  assert.match(studyGroupProblem(group({ size: 5 }), 6), /already has 6/);

  assert.deepEqual(checkGroupMessage({ body: ' Hello\r\nall ' }), { ok: true, body: 'Hello\nall' });
  for (const bad of [null, {}, { body: '  ' }, { body: 5 }, { body: 'x'.repeat(2001) }]) assert.equal(checkGroupMessage(bad).ok, false);
});

tc('UT-SGR-02', () => {
  const plan = (today) => plannedPct('2027-01-01', '2027-01-11', today);
  assert.deepEqual(['2026-12-31', '2027-01-01', '2027-01-06', '2027-01-11', '2027-02-01'].map(plan), [null, 0, 50, 100, 100]);
  assert.equal(plannedPct(null, null, '2027-01-01'), null);
  // Groups and their messages can be reported, and their notifications turned off.
  assert.deepEqual(REPORT_TARGETS.slice(-2), ['group', 'message']);
  assert.equal(checkModeration({ action: 'hide', reason: 'spam' }).ok, true);
  assert.equal(topicOfNotificationType('group.message'), 'study-groups');
});
