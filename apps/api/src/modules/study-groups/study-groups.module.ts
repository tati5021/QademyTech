import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CommunityModule } from '../community/community.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CourseStudyGroupsController, StudyGroupsController } from './study-groups.controller';
import { StudyGroupsService } from './study-groups.service';

/** Study groups for a course (FR-COM-004); reports of them go to the community module's moderation. */
@Module({
  imports: [AuthModule, CommunityModule, NotificationsModule],
  controllers: [CourseStudyGroupsController, StudyGroupsController],
  providers: [StudyGroupsService],
})
export class StudyGroupsModule {}
