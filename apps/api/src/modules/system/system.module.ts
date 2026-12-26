import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ClientErrorsController } from '../../client-errors.controller';
import { RequestMetrics } from './request-metrics';
import { SystemController } from './system.controller';
import { SystemService } from './system.service';

/** How Qademy is doing, and what went wrong in browsers and the app (NFR-016). */
@Module({ imports: [AuthModule], controllers: [SystemController, ClientErrorsController], providers: [RequestMetrics, SystemService], exports: [RequestMetrics] })
export class SystemModule {}
