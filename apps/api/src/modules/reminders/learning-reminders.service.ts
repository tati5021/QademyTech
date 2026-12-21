import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { prisma, Prisma } from '@qademy/db';
import {
  ACTIVITY_TIME_ZONE,
  daysFrom,
  LEARNING_REMINDER_RULES,
  learningReminderDue,
  learningReminderText,
  parseNotificationPrefs,
  pickReminderCourse,
  todayIn,
  type LearningReminderKind,
  type LearningReminderRunSummary,
  type SessionUser,
  wantsNotification,
} from '@qademy/shared';
import { NotificationsService } from '../notifications/notifications.service';

/** How often the API looks whether today's run is due. */
const CHECK_EVERY_MS = 30 * 60 * 1000;

/**
 * The daily run is on in production and off elsewhere, unless LEARNING_REMINDERS_AUTO_RUN says otherwise (on | off),
 * so a developer's database never emails its learners by itself.
 */
export function learningRemindersAutoRun(env: NodeJS.ProcessEnv = process.env): boolean {
  const v = (env.LEARNING_REMINDERS_AUTO_RUN ?? '').trim().toLowerCase();
  return v === 'on' ? true : v === 'off' ? false : env.NODE_ENV === 'production';
}

/** The hour of the day in India time. */
const hourInIndia = (now: Date) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: ACTIVITY_TIME_ZONE, hour: '2-digit', hourCycle: 'h23' }).format(now));

/** A timestamp column as its day in India time, like LearnerActivity's days. */
const indiaDay = (column: Prisma.Sql) => Prisma.sql`((${column} AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata')::date`;

interface Candidate {
  userId: string;
  lastDay: string;
}

/**
 * Learning reminders (FR-NOT-004). Once a day, from 10 am India time, each learner with an unfinished course who
 * hasn't learned for 7 days is emailed a reminder to pick up where they left off, and after 30 days one last
 * re-engagement email (see LEARNING_REMINDER_RULES in @qademy/shared). They go through notify(), so they follow the
 * learner's "Learning reminders" choice and carry the one-click unsubscribe link. Each email is recorded before it is
 * queued, under a unique key, so runs that overlap or repeat never send one twice.
 */
@Injectable()
export class LearningRemindersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LearningRemindersService.name);
  private timer?: NodeJS.Timeout;
  private lastRunDay = '';

  constructor(private readonly notifications: NotificationsService) {}

  onModuleInit() {
    if (!learningRemindersAutoRun()) return;
    this.logger.log(`Learning reminders are sent each day from ${LEARNING_REMINDER_RULES.sendFromHour}:00 India time (LEARNING_REMINDERS_AUTO_RUN).`);
    const tick = () => void this.runIfDue().catch((e: unknown) => this.logger.error(`The learning reminder run failed: ${(e as Error).message}`));
    this.timer = setInterval(tick, CHECK_EVERY_MS);
    this.timer.unref();
    setTimeout(tick, 90_000).unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /** Run once a day, from the sending hour on. */
  async runIfDue(now = new Date()): Promise<void> {
    const today = todayIn(ACTIVITY_TIME_ZONE, now);
    if (today === this.lastRunDay || hourInIndia(now) < LEARNING_REMINDER_RULES.sendFromHour) return;
    await this.run(null, now);
    this.lastRunDay = today;
  }

  /** Send today's reminders. `admin` is who started it by hand (audit-logged), or null for the schedule. */
  async run(admin: SessionUser | null, now = new Date()): Promise<LearningReminderRunSummary> {
    const today = todayIn(ACTIVITY_TIME_ZONE, now);
    const candidates = await this.candidates(today);
    const summary: LearningReminderRunSummary = { today, learners: candidates.length, reminders: 0, comebacks: 0 };
    for (const c of candidates) {
      try {
        const kind = await this.remind(c, today);
        if (kind === 'REMINDER') summary.reminders++;
        if (kind === 'COMEBACK') summary.comebacks++;
      } catch (e) {
        this.logger.warn(`No learning reminder for ${c.userId}: ${(e as Error).message}`);
      }
    }
    if (admin) {
      await prisma.auditLog.create({ data: { actorId: admin.id, action: 'learning-reminders.run', targetType: 'LearningReminder', targetId: today, after: { ...summary } } });
    }
    this.logger.log(`Learning reminders for ${today} (${admin ? `started by ${admin.id}` : 'the schedule'}): ${summary.reminders} reminders and ${summary.comebacks} last reminders to ${summary.learners} learners away`);
    return summary;
  }

  /**
   * Learners who may be due: a verified, active account with an unfinished, unarchived enrolment in a published
   * course, whose last learning day (in any course, or the day they last enrolled) was 7 to 90 days ago. Pages they
   * opened before LearnerActivity was kept count through LectureProgress.
   */
  private async candidates(today: string): Promise<Candidate[]> {
    const r = LEARNING_REMINDER_RULES;
    return prisma.$queryRaw<Candidate[]>`
      WITH learners AS (
        SELECT DISTINCT e."userId"
        FROM "Enrollment" e
        JOIN "Course" c ON c."id" = e."courseId"
        JOIN "User" u ON u."id" = e."userId"
        WHERE e."completedAt" IS NULL AND e."archivedAt" IS NULL AND c."status" = 'PUBLISHED'
          AND u."deletedAt" IS NULL AND u."suspendedAt" IS NULL AND u."emailVerifiedAt" IS NOT NULL
      ), last AS (
        SELECT l."userId", GREATEST(
          (SELECT MAX(a."day") FROM "LearnerActivity" a WHERE a."userId" = l."userId"),
          (SELECT MAX(${indiaDay(Prisma.sql`e."createdAt"`)}) FROM "Enrollment" e WHERE e."userId" = l."userId"),
          (SELECT MAX(${indiaDay(Prisma.sql`p."updatedAt"`)}) FROM "LectureProgress" p WHERE p."userId" = l."userId")
        ) AS "day"
        FROM learners l
      )
      SELECT "userId", to_char("day", 'YYYY-MM-DD') AS "lastDay"
      FROM last
      WHERE "day" <= ${today}::date - ${r.reminderAfterDays}::int AND "day" >= ${today}::date - ${r.giveUpAfterDays}::int
      ORDER BY "userId"`;
  }

  /** Send the email due to one learner, if any; returns its kind. */
  private async remind(c: Candidate, today: string): Promise<LearningReminderKind | null> {
    // Someone who turned reminders off gets none, and none is recorded, so turning them on again works at once.
    const person = await prisma.user.findUniqueOrThrow({ where: { id: c.userId }, select: { marketingOptIn: true, notificationPrefs: true } });
    if (!wantsNotification(parseNotificationPrefs(person.notificationPrefs), person.marketingOptIn, 'learning-reminders', 'email')) return null;
    const lastActiveDay = new Date(`${c.lastDay}T00:00:00Z`);
    const sent = await prisma.learningReminder.findMany({ where: { userId: c.userId, lastActiveDay }, select: { kind: true } });
    const kind = learningReminderDue(c.lastDay, today, sent.map((s) => s.kind));
    if (!kind) return null;

    const enrolments = await prisma.enrollment.findMany({
      where: { userId: c.userId, completedAt: null, archivedAt: null, course: { status: 'PUBLISHED' } },
      select: { courseId: true, progressPct: true, createdAt: true, course: { select: { slug: true, title: true } } },
    });
    if (!enrolments.length) return null;
    const days = await prisma.learnerActivity.groupBy({
      by: ['courseId'],
      where: { userId: c.userId, courseId: { in: enrolments.map((e) => e.courseId) } },
      _max: { day: true },
    });
    const lastIn = new Map(days.map((d) => [d.courseId, d._max.day?.toISOString().slice(0, 10) ?? '']));
    const courses = enrolments.map((e) => {
      const enrolled = todayIn(ACTIVITY_TIME_ZONE, e.createdAt);
      const learned = lastIn.get(e.courseId) ?? '';
      return { courseId: e.courseId, slug: e.course.slug, title: e.course.title, progressPct: e.progressPct, lastDay: learned > enrolled ? learned : enrolled };
    });
    const course = pickReminderCourse(courses)!;

    // Recorded first: if another run got here first, the unique key stops this one.
    try {
      await prisma.learningReminder.create({ data: { userId: c.userId, kind, lastActiveDay, courseId: course.courseId } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return null;
      throw e;
    }
    const text = learningReminderText(kind, course, courses.length - 1, daysFrom(c.lastDay, today));
    await this.notifications.notify('learning-reminders', kind === 'REMINDER' ? 'learning.reminder' : 'learning.comeback', [
      { userId: c.userId, title: text.title, body: text.body, link: `/learn/${encodeURIComponent(course.slug)}`, ctaLabel: text.ctaLabel },
    ]);
    return kind;
  }
}
