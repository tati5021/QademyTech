import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MediaModule } from '../media/media.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { LiveClassesController } from './live-classes.controller';
import { LiveClassesService } from './live-classes.service';

/** Live classes and webinars (FR-ADV-004). */
@Module({
  imports: [AuthModule, MediaModule, NotificationsModule],
  controllers: [LiveClassesController],
  providers: [LiveClassesService],
})
export class LiveModule {}
