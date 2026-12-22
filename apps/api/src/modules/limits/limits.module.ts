import { Global, Module } from '@nestjs/common';
import { AttemptStore } from './attempt-store';

/** The counts behind the rate limits and the log-in lockout (NFR-003), for every module. */
@Global()
@Module({ providers: [AttemptStore], exports: [AttemptStore] })
export class LimitsModule {}
