import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LearningController } from './learning.controller';
import { LearningService } from './learning.service';
import { PlayerService } from './player.service';

@Module({
  imports: [AuthModule],
  controllers: [LearningController],
  providers: [LearningService, PlayerService],
  exports: [LearningService, PlayerService],
})
export class LearningModule {}
