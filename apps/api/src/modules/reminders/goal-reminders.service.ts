import { Injectable, Logger } from '@nestjs/common';
import { prisma } from '@qademy/db';
import { goalProgress, goalReminderDue, goalReminderText, LEARNING_GOAL_RULES, parseNotificationPrefs, pickReminderCourse, wantsNotification, weekStartOf } from '@qademy/shared';
import { openNowSql } from '../learning/access';
import { NotificationsService } from '../notifications/notifications.service';
import { unfinishedCourses } from './unfinished-courses';

interface Candidate {
  userId: string;
  daysPerWeek: number;
  learnedDays: string[];
}

/**
 * Reminders of weekly learning goals (FR-DSH-004), part of the daily learning reminder run: at most one a week, while
 * the goal can still be reached (see LEARNING_GOAL_RULES in @qademy/shared). The week is recorded on the goal before
 * the reminder is sent, so runs that overlap or repeat never send one twice.
 */
@Injectable()
export class GoalRemindersService {
  private readonly logger = new Logger(GoalRemindersService.name);

  constructor(private readonly notifications: NotificationsService) {}

  /** Send the reminders due on `today` (India time); returns how many went out. */
  async run(today: string): Promise<number> {
    const weekStart = weekStartOf(today);
    let sent = 0;
    for (const c of await this.candidates(today, weekStart)) {
      try {
        if (await this.remind(c, today, weekStart)) sent++;
      } catch (e) {
        this.logger.warn(`No goal reminder for ${c.userId}: ${(e as Error).message}`);
      }
    }
    return sent;
  }

  /**
   * Learners with a goal, a verified, active account and an unfinished course, not yet reminded this week, neither of
   * the goal nor to pick up where they left off (FR-NOT-004), who learned or set the goal in the last four weeks.
   */
  private candidates(today: string, weekStart: string): Promise<Candidate[]> {
    return prisma.$queryRaw<Candidate[]>`
      SELECT g."userId", g."daysPerWeek", ARRAY(
        SELECT DISTINCT to_char(a."day", 'YYYY-MM-DD') FROM "LearnerActivity" a
        WHERE a."userId" = g."userId" AND a."day" BETWEEN ${weekStart}::date AND ${today}::date
      ) AS "learnedDays"
      FROM "LearningGoal" g
      JOIN "User" u ON u."id" = g."userId"
      WHERE u."deletedAt" IS NULL AND u."suspendedAt" IS NULL AND u."emailVerifiedAt" IS NOT NULL
        AND (g."remindedWeek" IS NULL OR g."remindedWeek" < ${weekStart}::date)
        AND EXISTS (
          SELECT 1 FROM "Enrollment" e JOIN "Course" c ON c."id" = e."courseId"
          WHERE e."userId" = g."userId" AND e."completedAt" IS NULL AND e."archivedAt" IS NULL AND c."status" = 'PUBLISHED' AND ${openNowSql}
        )
        AND NOT EXISTS (
          SELECT 1 FROM "LearningReminder" r
          WHERE r."userId" = g."userId" AND ((r."sentAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata')::date >= ${weekStart}::date
        )
        AND GREATEST(
          (SELECT MAX(a."day") FROM "LearnerActivity" a WHERE a."userId" = g."userId"),
          ((g."setAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata')::date
        ) > ${today}::date - ${LEARNING_GOAL_RULES.pauseAfterDays}::int
      ORDER BY g."userId"`;
  }

  private async remind(c: Candidate, today: string, weekStart: string): Promise<boolean> {
    const progress = goalProgress(c.daysPerWeek, c.learnedDays, today);
    if (!goalReminderDue(progress)) return false;
    // Someone who turned them off gets none, and none is recorded, so turning them on again works at once.
    const person = await prisma.user.findUniqueOrThrow({ where: { id: c.userId }, select: { marketingOptIn: true, notificationPrefs: true } });
    const prefs = parseNotificationPrefs(person.notificationPrefs);
    if (!(['email', 'inApp'] as const).some((channel) => wantsNotification(prefs, person.marketingOptIn, 'learning-goals', channel))) return false;
    const course = pickReminderCourse(await unfinishedCourses(c.userId));
    if (!course) return false;

    // Recorded first: if another run got here first, no row matches and this one stops.
    const week = new Date(`${weekStart}T00:00:00Z`);
    const { count } = await prisma.learningGoal.updateMany({
      where: { userId: c.userId, OR: [{ remindedWeek: null }, { remindedWeek: { lt: week } }] },
      data: { remindedWeek: week },
    });
    if (!count) return false;
    const text = goalReminderText(c.daysPerWeek, progress, course);
    await this.notifications.notify('learning-goals', 'goal.reminder', [
      { userId: c.userId, title: text.title, body: text.body, link: `/learn/${encodeURIComponent(course.slug)}`, ctaLabel: text.ctaLabel },
    ]);
    return true;
  }
}
