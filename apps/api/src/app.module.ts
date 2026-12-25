import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { LimitsModule } from './modules/limits/limits.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { CoursesModule } from './modules/courses/courses.module';
import { AchievementsModule } from './modules/achievements/achievements.module';
import { StudyGroupsModule } from './modules/study-groups/study-groups.module';
import { NewslettersModule } from './modules/newsletters/newsletters.module';
import { LearningPathsModule } from './modules/learning-paths/learning-paths.module';
import { LearningModule } from './modules/learning/learning.module';
import { CommunityModule } from './modules/community/community.module';
import { AssignmentsModule } from './modules/assignments/assignments.module';
import { CertificatesModule } from './modules/certificates/certificates.module';
import { CommerceModule } from './modules/commerce/commerce.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { AdminModule } from './modules/admin/admin.module';
import { InstructorsModule } from './modules/instructors/instructors.module';
import { MediaModule } from './modules/media/media.module';
import { RemindersModule } from './modules/reminders/reminders.module';

@Module({
  imports: [
    LimitsModule,
    AuthModule,
    UsersModule,
    CatalogModule,
    CoursesModule,
    LearningModule,
    AchievementsModule,
    LearningPathsModule,
    NewslettersModule,
    StudyGroupsModule,
    CommunityModule,
    AssignmentsModule,
    CertificatesModule,
    CommerceModule,
    NotificationsModule,
    AnalyticsModule,
    RemindersModule,
    AdminModule,
    InstructorsModule,
    MediaModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
