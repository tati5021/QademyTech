import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CoursesModule } from '../courses/courses.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AuditService } from './audit.service';
import { ReviewController } from './review.controller';

@Module({
  imports: [AuthModule, CoursesModule, NotificationsModule],
  controllers: [AdminController, ReviewController],
  providers: [AdminService, AuditService],
  exports: [AdminService],
})
export class AdminModule {}
