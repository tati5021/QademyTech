import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { QueueName, type EmailJob } from '@qademy/shared';

/**
 * Email, in-app and push notifications and preferences.
 * Requirements: FR-NOT-001..007 (see docs/ and the FRD).
 * Emails are queued here and sent by the worker (apps/worker), so requests never wait on SMTP.
 */
@Injectable()
export class NotificationsService implements OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  private connection?: IORedis;
  private emailQueue?: Queue<EmailJob>;

  private queue(): Queue<EmailJob> {
    if (!this.emailQueue) {
      this.connection = new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379', { maxRetriesPerRequest: null });
      this.emailQueue = new Queue<EmailJob>(QueueName.EMAIL, { connection: this.connection });
    }
    return this.emailQueue;
  }

  async sendEmail(job: EmailJob): Promise<void> {
    await this.queue().add(job.template, job, { attempts: 3, backoff: { type: 'exponential', delay: 5000 }, removeOnComplete: 1000 });
    this.logger.log(`Queued "${job.template}" email`);
  }

  async onModuleDestroy() {
    await this.emailQueue?.close();
    await this.connection?.quit();
  }
}
