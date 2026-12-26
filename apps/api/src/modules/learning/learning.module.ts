import { Module } from '@nestjs/common';
import { AchievementsModule } from '../achievements/achievements.module';
import { AuthModule } from '../auth/auth.module';
import { CertificatesModule } from '../certificates/certificates.module';
import { GoalsController } from './goals.controller';
import { GoalsService } from './goals.service';
import { LearningController } from './learning.controller';
import { LearningService } from './learning.service';
import { NotesController } from './notes.controller';
import { NotesService } from './notes.service';
import { LabsController } from './labs.controller';
import { LabsService } from './labs.service';
import { PlayerService } from './player.service';

@Module({
  imports: [AchievementsModule, AuthModule, CertificatesModule],
  controllers: [LearningController, NotesController, GoalsController, LabsController],
  providers: [LearningService, PlayerService, NotesService, GoalsService, LabsService],
  exports: [LearningService, PlayerService],
})
export class LearningModule {}
