import { Injectable } from '@nestjs/common';
import { prisma } from '@qademy/db';
import { ACTIVITY_TIME_ZONE, todayIn, weekStartOf, type LearningGoalView, type SessionUser } from '@qademy/shared';

/** A learner's weekly learning goal and the days they learned this week (FR-DSH-004). */
@Injectable()
export class GoalsService {
  async view(user: SessionUser): Promise<LearningGoalView> {
    const today = todayIn(ACTIVITY_TIME_ZONE);
    const weekStart = weekStartOf(today);
    const [goal, days] = await Promise.all([
      prisma.learningGoal.findUnique({ where: { userId: user.id }, select: { daysPerWeek: true } }),
      prisma.learnerActivity.findMany({
        where: { userId: user.id, day: { gte: new Date(`${weekStart}T00:00:00Z`), lte: new Date(`${today}T00:00:00Z`) } },
        distinct: ['day'],
        orderBy: { day: 'asc' },
        select: { day: true },
      }),
    ]);
    return { daysPerWeek: goal?.daysPerWeek ?? null, today, weekStart, learnedDays: days.map((d) => d.day.toISOString().slice(0, 10)) };
  }

  /** Set or change the goal. A change keeps the week's reminder, so nobody gets two in a week. */
  async set(user: SessionUser, daysPerWeek: number): Promise<LearningGoalView> {
    await prisma.learningGoal.upsert({ where: { userId: user.id }, create: { userId: user.id, daysPerWeek }, update: { daysPerWeek, setAt: new Date() } });
    return this.view(user);
  }

  async remove(user: SessionUser): Promise<LearningGoalView> {
    await prisma.learningGoal.deleteMany({ where: { userId: user.id } });
    return this.view(user);
  }
}
