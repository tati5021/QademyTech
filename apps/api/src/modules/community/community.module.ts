import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CommunityController } from './community.controller';
import { CommunityService } from './community.service';
import { QaController } from './qa.controller';
import { QaService } from './qa.service';

@Module({
  imports: [AuthModule, NotificationsModule],
  controllers: [CommunityController, QaController],
  providers: [CommunityService, QaService],
  exports: [CommunityService],
})
export class CommunityModule {}
