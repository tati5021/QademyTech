import { Module } from '@nestjs/common';
import { AchievementsModule } from '../achievements/achievements.module';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CourseAnnouncementsController, StudioAnnouncementsController } from './announcements.controller';
import { AnnouncementsService } from './announcements.service';
import { CommunityController, StudioReviewsController } from './community.controller';
import { CommunityService } from './community.service';
import { ModerationController } from './moderation.controller';
import { ModerationService } from './moderation.service';
import { QaController, QaInboxController } from './qa.controller';
import { QaService } from './qa.service';

@Module({
  imports: [AchievementsModule, AuthModule, NotificationsModule],
  controllers: [CommunityController, QaController, QaInboxController, ModerationController, StudioAnnouncementsController, CourseAnnouncementsController, StudioReviewsController],
  providers: [CommunityService, QaService, ModerationService, AnnouncementsService],
  exports: [CommunityService, ModerationService],
})
export class CommunityModule {}
