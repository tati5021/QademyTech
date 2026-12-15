import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { InstructorsController } from './instructors.controller';
import { InstructorsService } from './instructors.service';
import { InstructorVerificationController, VerificationAdminController } from './verification.controller';
import { VerificationService } from './verification.service';

@Module({
  imports: [AuthModule, NotificationsModule],
  controllers: [InstructorsController, InstructorVerificationController, VerificationAdminController],
  providers: [InstructorsService, VerificationService],
})
export class InstructorsModule {}
