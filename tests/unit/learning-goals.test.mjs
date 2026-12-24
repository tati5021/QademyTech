/** Weekly learning goals (FR-DSH-004): suite UT-GOAL. */
import assert from 'node:assert/strict';
import { goalMessage, goalProgress, goalReminderDue, goalReminderText, weekDays, weekStartOf } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

// Monday 28 December 2026 to Sunday 3 January 2027: a week across two years.
const WEEK = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];

tc('UT-GOAL-01', () => {
  for (const day of WEEK) assert.equal(weekStartOf(day), WEEK[0], day);
  assert.equal(weekStartOf('2027-01-04'), '2027-01-04');
  assert.equal(weekStartOf('2026-12-27'), '2026-12-21');
  assert.deepEqual(weekDays(WEEK[0]), WEEK);

  // Days of other weeks don't count, nor does the same day twice.
  assert.deepEqual(goalProgress(3, ['2026-12-27', WEEK[0], WEEK[0], WEEK[2]], WEEK[2]), { done: 2, needed: 1, learnedToday: true, daysLeft: 4 });
  assert.deepEqual(goalProgress(3, [WEEK[0]], WEEK[2]), { done: 1, needed: 2, learnedToday: false, daysLeft: 5 });
  assert.deepEqual(goalProgress(1, [WEEK[0], WEEK[1]], WEEK[6]), { done: 2, needed: 0, learnedToday: false, daysLeft: 1 });
});

tc('UT-GOAL-02', () => {
  /** The days (0 is Monday) a reminder is due on for a goal, having learned on the first `done` days. */
  const dueOn = (goal, done = 0) => WEEK.map((_, i) => i).filter((i) => i >= done && goalReminderDue(goalProgress(goal, WEEK.slice(0, done), WEEK[i])));
  // With one day to spare, then with none, and never once it is out of reach.
  assert.deepEqual(dueOn(1), [5, 6]);
  assert.deepEqual(dueOn(3), [3, 4]);
  assert.deepEqual(dueOn(6), [0, 1]);
  assert.deepEqual(dueOn(7), [0]);
  assert.deepEqual(dueOn(3, 2), [5, 6]);
  assert.deepEqual(dueOn(7, 4), [4]);
  // Reached, or learned today: none.
  assert.deepEqual(dueOn(2, 2), []);
  assert.equal(goalReminderDue(goalProgress(7, WEEK.slice(0, 4), WEEK[3])), false);
});

tc('UT-GOAL-03', () => {
  const say = (goal, done, day) => goalMessage(goalProgress(goal, WEEK.slice(0, done), WEEK[day]));
  assert.match(say(2, 2, 4), /reached your goal this week/);
  assert.match(say(5, 0, 5), /out of reach now.*starts on Monday/);
  assert.equal(say(3, 2, 1), 'Today counts. Learn on 1 more day by Sunday to reach your goal.');
  assert.equal(say(3, 1, 2), 'Learn on 2 more days by Sunday to reach your goal.');
  assert.equal(say(3, 2, 6), 'Learn today to reach your goal.');
  assert.equal(say(2, 0, 5), 'Learn every day from today to Sunday to reach your goal.');

  const text = (goal, done, day, progressPct) => goalReminderText(goal, goalProgress(goal, WEEK.slice(0, done), WEEK[day]), { title: 'SQL', progressPct });
  const mid = text(3, 1, 4, 40.4);
  assert.equal(mid.title, '2 more days to reach your weekly goal');
  assert.equal(mid.body, 'Your goal is to learn on 3 days a week. You’ve learned on 1 day this week, and there are 3 days left, today included. Carry on with SQL, where you’re 40% of the way through.');
  assert.equal(mid.ctaLabel, 'Continue learning');
  const last = text(1, 0, 6, 0);
  assert.equal(last.title, 'One more day to reach your weekly goal');
  assert.match(last.body, /learn on 1 day a week\. You haven’t learned yet this week, and today is the last day\. SQL is ready for you to start\./);
  assert.equal(last.ctaLabel, 'Start the course');
});
