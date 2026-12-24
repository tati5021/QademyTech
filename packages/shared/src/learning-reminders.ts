/**
 * Learning reminders (FR-NOT-004): an email to a learner who has an unfinished course and hasn't learned for a while.
 *
 * A learner's last learning day is the latest day they opened or completed a page, played a video, tried a quiz or
 * handed in work, in any course (LearnerActivity), or the day they enrolled, whichever is later. Days are in India
 * time, like LearnerActivity. After 7 days without learning they get a reminder that picks up where they left off;
 * after 30, one last re-engagement email; then nothing more until they learn again, which starts a new spell. Each
 * email is kept (LearningReminder) under the spell's last learning day, so the daily run can be repeated safely.
 * Someone away longer than 90 days (when reminders first start, say) isn't emailed at all.
 */

export type LearningReminderKind = 'REMINDER' | 'COMEBACK';

export const LEARNING_REMINDER_RULES = {
  /** Days without learning before the reminder. */
  reminderAfterDays: 7,
  /** Days without learning before the last, re-engagement email. */
  comebackAfterDays: 30,
  /** Away longer than this: no email at all. */
  giveUpAfterDays: 90,
  /** The hour (India time) from which the daily run sends. */
  sendFromHour: 10,
} as const;

const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);
/** Whole days from one YYYY-MM-DD day to another. */
export const daysFrom = (from: string, to: string) => Math.round((ms(to) - ms(from)) / 86_400_000);

/**
 * Which email, if any, is due for a learner whose last learning day was `lastDay`, given the kinds already sent for
 * that spell. A learner first found after 30 days gets only the re-engagement email.
 */
export function learningReminderDue(lastDay: string, today: string, sentThisSpell: readonly LearningReminderKind[]): LearningReminderKind | null {
  const away = daysFrom(lastDay, today);
  const r = LEARNING_REMINDER_RULES;
  if (away < r.reminderAfterDays || away > r.giveUpAfterDays) return null;
  if (sentThisSpell.includes('COMEBACK')) return null;
  if (away >= r.comebackAfterDays) return 'COMEBACK';
  return sentThisSpell.includes('REMINDER') ? null : 'REMINDER';
}

/** One of a learner's unfinished courses, as the reminder picks among them. */
export interface ReminderCourse {
  slug: string;
  title: string;
  progressPct: number;
  /** The last day they learned in it, or the day they enrolled; YYYY-MM-DD. */
  lastDay: string;
}

/** The course to remind about: the one learned in most recently, then the one furthest along, then by title. */
export function pickReminderCourse<T extends ReminderCourse>(courses: readonly T[]): T | null {
  return [...courses].sort((a, b) => b.lastDay.localeCompare(a.lastDay) || b.progressPct - a.progressPct || a.title.localeCompare(b.title))[0] ?? null;
}

/** What the email says. `others` is how many other unfinished courses they have. */
export function learningReminderText(kind: LearningReminderKind, course: Pick<ReminderCourse, 'title' | 'progressPct'>, others: number, away: number) {
  const pct = Math.round(course.progressPct);
  const where = pct > 0 ? `You're ${pct}% of the way through ${course.title}.` : `You haven't started ${course.title} yet.`;
  const more = others > 0 ? ` You have ${others} other course${others === 1 ? '' : 's'} waiting too, on My learning.` : '';
  if (kind === 'REMINDER') {
    return {
      title: `Pick up where you left off in ${course.title}`,
      body: `${where} It's been ${away} days since you last learned on Qademy. A few minutes today keeps it fresh, and the course opens at the page you were on.${more}`,
      ctaLabel: 'Continue learning',
    };
  }
  return {
    title: `Your course is waiting: ${course.title}`,
    body: `${where} It's been a while since you last learned on Qademy, and everything is where you left it. Come back whenever you're ready.${more}\n\nThis is the last reminder we'll send until you learn again.`,
    ctaLabel: pct > 0 ? 'Continue learning' : 'Start the course',
  };
}

/** What a run did: whom it looked at and what it sent. */
export interface LearningReminderRunSummary {
  today: string;
  learners: number;
  reminders: number;
  comebacks: number;
  /** Reminders of weekly goals (FR-DSH-004), sent in the same run. */
  goalReminders: number;
}
