import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CertificatesModule } from '../certificates/certificates.module';
import { AdminLearningPathsController, LearningPathsController } from './learning-paths.controller';
import { LearningPathsService } from './learning-paths.service';

/** Learning paths (FR-CRT-004); their certificates are issued by CertificatesService. */
@Module({
  imports: [AuthModule, CertificatesModule],
  controllers: [LearningPathsController, AdminLearningPathsController],
  providers: [LearningPathsService],
  exports: [LearningPathsService],
})
export class LearningPathsModule {}
