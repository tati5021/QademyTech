import { daysFrom } from './learning-reminders';

/**
 * Weekly learning goals (FR-DSH-004): on how many days a week a learner wants to learn, from 1 to 7.
 *
 * A day counts once they open or complete a page, play a video, try a quiz or hand in work, in any course
 * (LearnerActivity). Weeks run from Monday to Sunday, and days are in India time, like LearnerActivity.
 *
 * At most once a week, a learner who hasn't learned yet today is reminded while the goal can still be reached with no
 * more than one day to spare. Someone who hasn't learned for four weeks, nor set the goal since, isn't reminded.
 */

export const LEARNING_GOAL_RULES = {
  minDays: 1,
  maxDays: 7,
  /** What the form suggests. */
  suggestedDays: 3,
  /** Remind once at most this many days could still be missed. */
  spareDays: 1,
  /** No reminders after this many days without learning or setting the goal. */
  pauseAfterDays: 28,
} as const;

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** The Monday of the week a YYYY-MM-DD day is in. */
export function weekStartOf(day: string): string {
  return addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
}

/** The seven days, Monday to Sunday, of the week that starts on `weekStart`. */
export const weekDays = (weekStart: string): string[] => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

/** GET /api/learning/goal: the goal (null when none is set) and the days learned this week. */
export interface LearningGoalView {
  daysPerWeek: number | null;
  today: string;
  weekStart: string;
  /** The days of this week they learned on, in order; YYYY-MM-DD. */
  learnedDays: string[];
}

export interface GoalProgress {
  done: number;
  /** Days still to learn on to reach the goal; 0 once reached. */
  needed: number;
  learnedToday: boolean;
  /** Days left this week that can still count: from today, or from tomorrow when today already counts. */
  daysLeft: number;
}

export function goalProgress(daysPerWeek: number, learnedDays: readonly string[], today: string): GoalProgress {
  const start = weekStartOf(today);
  const days = new Set(learnedDays.filter((d) => d >= start && d <= today));
  const learnedToday = days.has(today);
  return {
    done: days.size,
    needed: Math.max(0, daysPerWeek - days.size),
    learnedToday,
    daysLeft: 7 - daysFrom(start, today) - (learnedToday ? 1 : 0),
  };
}

/** Whether a reminder is due today, for a learner not yet reminded this week. */
export function goalReminderDue(p: GoalProgress): boolean {
  const spare = p.daysLeft - p.needed;
  return p.needed > 0 && !p.learnedToday && spare >= 0 && spare <= LEARNING_GOAL_RULES.spareDays;
}

const days = (n: number) => `${n} day${n === 1 ? '' : 's'}`;

/** How the week is going, in a sentence, for My learning. */
export function goalMessage(p: GoalProgress): string {
  if (p.needed === 0) return 'You’ve reached your goal this week. Well done!';
  if (p.needed > p.daysLeft) return 'This week’s goal is out of reach now, but every day you learn still helps. A new week starts on Monday.';
  if (p.learnedToday) return `Today counts. Learn on ${p.needed} more ${p.needed === 1 ? 'day' : 'days'} by Sunday to reach your goal.`;
  if (p.daysLeft === 1) return 'Learn today to reach your goal.';
  if (p.needed === p.daysLeft) return 'Learn every day from today to Sunday to reach your goal.';
  return `Learn on ${p.needed} more ${p.needed === 1 ? 'day' : 'days'} by Sunday to reach your goal.`;
}

/** What the reminder says, by email and on Qademy. */
export function goalReminderText(daysPerWeek: number, p: GoalProgress, course: { title: string; progressPct: number }) {
  const so = p.done === 0 ? 'You haven’t learned yet this week' : `You’ve learned on ${days(p.done)} this week`;
  const left = p.daysLeft === 1 ? 'today is the last day' : `there are ${p.daysLeft} days left, today included`;
  const pct = Math.round(course.progressPct);
  return {
    title: p.needed === 1 ? 'One more day to reach your weekly goal' : `${p.needed} more days to reach your weekly goal`,
    body: `Your goal is to learn on ${days(daysPerWeek)} a week. ${so}, and ${left}. ${pct > 0 ? `Carry on with ${course.title}, where you’re ${pct}% of the way through.` : `${course.title} is ready for you to start.`}`,
    ctaLabel: pct > 0 ? 'Continue learning' : 'Start the course',
  };
}
