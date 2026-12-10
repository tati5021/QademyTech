import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CoursesModule } from '../courses/courses.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { ReviewController } from './review.controller';

@Module({
  imports: [AuthModule, CoursesModule],
  controllers: [AdminController, ReviewController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
