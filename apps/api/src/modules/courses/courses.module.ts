import { NotificationsModule } from '../notifications/notifications.module';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LearningModule } from '../learning/learning.module';
import { CoursesController } from './courses.controller';
import { CategoriesService } from './categories.service';
import { CoursesService } from './courses.service';
import { DraftsService } from './drafts.service';
import { ReviewService } from './review.service';
import { StudioController } from './studio.controller';
import { VersionsService } from './versions.service';

/** The course builder (FR-INS): drafts, preview, and publishing approved courses into the course folders. */
@Module({
  imports: [AuthModule, LearningModule, NotificationsModule],
  controllers: [CoursesController, StudioController],
  providers: [CategoriesService, CoursesService, DraftsService, ReviewService, VersionsService],
  exports: [CategoriesService, CoursesService, DraftsService, ReviewService],
})
export class CoursesModule {}
