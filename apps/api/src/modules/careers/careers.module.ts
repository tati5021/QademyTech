import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LearningPathsModule } from '../learning-paths/learning-paths.module';
import { AdminCareerTracksController, AdminSkillTestsController, CareerTracksController, SkillTestsController } from './careers.controller';
import { CareerTracksService } from './career-tracks.service';
import { SkillTestsService } from './skill-tests.service';

/** Skill and placement tests (FR-ADV-006), and career tracks (FR-ADV-007). */
@Module({
  imports: [AuthModule, LearningPathsModule],
  controllers: [SkillTestsController, AdminSkillTestsController, CareerTracksController, AdminCareerTracksController],
  providers: [SkillTestsService, CareerTracksService],
})
export class CareersModule {}
