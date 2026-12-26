import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LearningModule } from '../learning/learning.module';
import { StudyController } from './study.controller';
import { StudyQueue } from './study-queue';
import { StudyService } from './study.service';
import { TutorService } from './tutor.service';

/** The AI tutor, lecture summaries and practice (FR-ADV-001 to 003). */
@Global()
@Module({
  imports: [AuthModule, LearningModule],
  controllers: [StudyController],
  providers: [StudyService, StudyQueue, TutorService],
  exports: [StudyQueue],
})
export class StudyModule {}
