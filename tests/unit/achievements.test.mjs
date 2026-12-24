/** Streaks, badges, points and the leaderboard (FR-COM-005): the rules (UT-ACH-01 to UT-ACH-03). */
import assert from 'node:assert/strict';
import { BADGES, badgesReached, badgeText, pointsFor, rankLeaderboard, streakMessage, streakOf } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-ACH-01', () => {
  const today = '2027-01-02';
  const streak = (...days) => streakOf(days, today);
  assert.deepEqual(streak(), { current: 0, longest: 0, learnedToday: false });
  assert.deepEqual(streak('2027-01-02'), { current: 1, longest: 1, learnedToday: true });
  // Over a year's end, in any order, a day in two courses counting once.
  assert.deepEqual(streak('2027-01-01', '2026-12-31', '2027-01-02', '2027-01-01'), { current: 3, longest: 3, learnedToday: true });
  // Still alive the day after; lost the day after that.
  assert.deepEqual(streak('2026-12-31', '2027-01-01'), { current: 2, longest: 2, learnedToday: false });
  assert.deepEqual(streak('2026-12-30', '2026-12-31'), { current: 0, longest: 2, learnedToday: false });
  // The longest may be an earlier one; days still to come don't count.
  assert.deepEqual(streak('2026-12-01', '2026-12-02', '2026-12-03', '2027-01-02', '2027-01-03'), { current: 1, longest: 3, learnedToday: true });
  assert.equal(streakMessage(streak()), 'Learn today to start your first streak.');
  assert.equal(streakMessage(streak('2026-12-20')), 'Learn today to start a new streak.');
  assert.equal(streakMessage(streak('2027-01-01')), 'Learn today to keep it going.');
  assert.equal(streakMessage(streak(today)), 'Today counts. Come back tomorrow to keep it going.');
});

tc('UT-ACH-02', () => {
  assert.equal(new Set(BADGES.map((b) => b.key)).size, BADGES.length, 'keys are unique');
  assert.equal(new Set(BADGES.map((b) => b.name)).size, BADGES.length, 'names are unique');
  const none = { pages: 0, longestStreak: 0, tests: 0, perfect: 0, courses: 0, answers: 0 };
  const keys = (counts) => badgesReached({ ...none, ...counts }).map((b) => b.key);
  assert.deepEqual(keys({}), []);
  assert.deepEqual(keys({ pages: 99, longestStreak: 6, tests: 9, courses: 4 }), ['first-page', 'streak-3', 'course-1']);
  assert.deepEqual(keys({ pages: 100, longestStreak: 7, tests: 10, perfect: 1, courses: 5, answers: 1 }), ['first-page', 'pages-100', 'streak-3', 'streak-7', 'tests-10', 'full-marks', 'course-1', 'course-5', 'answer-1']);
  assert.deepEqual(badgeText([BADGES[0]]), { title: 'You earned a badge: First steps', body: 'Complete your first page: done. Well done!' });
  assert.deepEqual(badgeText(BADGES.slice(0, 2)), { title: 'You earned 2 badges', body: 'First steps, Page turner. Well done!' });
  assert.deepEqual(['days', 'pages', 'tests', 'courses', 'answers'].map((k) => pointsFor(k, 2)), [20, 10, 30, 200, 40]);
});

tc('UT-ACH-03', () => {
  const p = (id, points, name = id) => ({ id, name, points });
  const { rows, you } = rankLeaderboard([p('c', 10), p('a', 30), p('z', 0), p('b', 30), p('d', 5)], 'd', 3);
  assert.deepEqual(rows.map((r) => [r.rank, r.name, r.points, r.you]), [[1, 'a', 30, false], [1, 'b', 30, false], [3, 'c', 10, false]]);
  assert.deepEqual(you, { rank: 4, name: 'd', points: 5, you: true }, 'their own place, below the rows shown');
  const mine = rankLeaderboard([p('a', 30), p('b', 20)], 'b');
  assert.deepEqual([mine.rows[1].you, mine.you], [true, null], 'not listed twice');
  assert.deepEqual(rankLeaderboard([p('a', 0)], 'a'), { rows: [], you: null }, 'nobody without points');
});
