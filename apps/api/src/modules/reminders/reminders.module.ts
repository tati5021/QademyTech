import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { LearningRemindersController } from './learning-reminders.controller';
import { LearningRemindersService } from './learning-reminders.service';

@Module({
  imports: [AuthModule, NotificationsModule],
  controllers: [LearningRemindersController],
  providers: [LearningRemindersService],
})
export class RemindersModule {}
