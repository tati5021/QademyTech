import { Module } from '@nestjs/common';
import { AchievementsModule } from '../achievements/achievements.module';
import { AuthModule } from '../auth/auth.module';
import { LearningModule } from '../learning/learning.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ExamsController, ExamReviewsController } from './exams.controller';
import { ExamsService } from './exams.service';

/** Proctored exams (FR-ADV-005): taking them, and the instructor's review. */
@Module({
  imports: [AchievementsModule, AuthModule, LearningModule, NotificationsModule],
  controllers: [ExamsController, ExamReviewsController],
  providers: [ExamsService],
})
export class ExamsModule {}
