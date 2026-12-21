import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LearningModule } from '../learning/learning.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AssignmentsController, GradingController } from './assignments.controller';
import { AssignmentsService } from './assignments.service';

/** Assignments: handing in work (FR-LRN-008) and grading it (FR-INS-016). */
@Module({
  imports: [AuthModule, LearningModule, NotificationsModule],
  controllers: [AssignmentsController, GradingController],
  providers: [AssignmentsService],
})
export class AssignmentsModule {}
