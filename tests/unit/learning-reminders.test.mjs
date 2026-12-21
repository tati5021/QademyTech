/** Learning reminders (FR-NOT-004): suite UT-REM. */
import assert from 'node:assert/strict';
import { daysFrom, learningReminderDue, learningReminderText, pickReminderCourse } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

const LAST = '2026-11-01';
const after = (n) => new Date(Date.parse(`${LAST}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

tc('UT-REM-01', () => {
  assert.equal(daysFrom(LAST, after(7)), 7);
  const due = (n, sent = []) => learningReminderDue(LAST, after(n), sent);
  assert.deepEqual([6, 7, 29, 30, 90, 91].map((n) => due(n)), [null, 'REMINDER', 'REMINDER', 'COMEBACK', 'COMEBACK', null]);
  // Once the reminder is sent, nothing until 30 days; then the last email, also when no reminder went.
  assert.deepEqual([7, 29, 30, 90].map((n) => due(n, ['REMINDER'])), [null, null, 'COMEBACK', 'COMEBACK']);
  // After the last email, nothing more in this spell.
  assert.deepEqual([7, 30, 60].map((n) => due(n, ['COMEBACK'])), [null, null, null]);
  assert.deepEqual([30, 60].map((n) => due(n, ['REMINDER', 'COMEBACK'])), [null, null]);
});

tc('UT-REM-02', () => {
  const c = (title, lastDay, progressPct) => ({ slug: title.toLowerCase(), title, lastDay, progressPct });
  assert.equal(pickReminderCourse([c('A', '2026-10-01', 90), c('B', '2026-11-01', 10), c('C', '2026-10-20', 50)]).title, 'B');
  assert.equal(pickReminderCourse([c('A', '2026-11-01', 10), c('B', '2026-11-01', 60)]).title, 'B');
  assert.equal(pickReminderCourse([c('B', '2026-11-01', 0), c('A', '2026-11-01', 0)]).title, 'A');
  assert.equal(pickReminderCourse([]), null);

  const reminder = learningReminderText('REMINDER', { title: 'Python Basics', progressPct: 40.4 }, 2, 8);
  assert.equal(reminder.title, 'Pick up where you left off in Python Basics');
  assert.match(reminder.body, /You're 40% of the way through Python Basics\./);
  assert.match(reminder.body, /8 days/);
  assert.match(reminder.body, /2 other courses waiting/);
  assert.equal(reminder.ctaLabel, 'Continue learning');

  const last = learningReminderText('COMEBACK', { title: 'SQL', progressPct: 0 }, 0, 31);
  assert.equal(last.title, 'Your course is waiting: SQL');
  assert.match(last.body, /You haven't started SQL yet\./);
  assert.match(last.body, /last reminder we'll send until you learn again/);
  assert.doesNotMatch(last.body, /other course/);
  assert.equal(last.ctaLabel, 'Start the course');
  assert.match(learningReminderText('REMINDER', { title: 'SQL', progressPct: 5 }, 1, 9).body, /1 other course waiting/);
});
