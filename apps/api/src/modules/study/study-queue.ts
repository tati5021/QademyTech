import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { aiModel, type AiModel } from '@qademy/ai';
import { QueueName, type AiAvailable, type StudyAidsJob } from '@qademy/shared';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';

/** The model of this server, and the worker's queue for what it writes. */
@Injectable()
export class StudyQueue implements OnModuleDestroy {
  private readonly logger = new Logger(StudyQueue.name);
  readonly model: AiModel | null = aiModel();
  private connection?: IORedis;
  private queue?: Queue<StudyAidsJob>;

  get available(): AiAvailable {
    return { on: !!this.model, standIn: !!this.model?.standIn };
  }

  async onModuleDestroy() {
    await this.queue?.close();
    await this.connection?.quit();
  }

  async add(job: StudyAidsJob): Promise<void> {
    this.connection ??= new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379', { maxRetriesPerRequest: null });
    this.queue ??= new Queue<StudyAidsJob>(QueueName.STUDY_AIDS, { connection: this.connection });
    // The same page is written once however often it is asked for meanwhile.
    const once = 'pageId' in job ? { jobId: `${job.courseId}-${job.pageId}-${job.what}`, attempts: 3, backoff: { type: 'exponential', delay: 30_000 } } : {};
    await this.queue.add('write', job, { ...once, removeOnComplete: true, removeOnFail: true });
  }

  /** A course was published: its lectures get their summaries. Publishing never fails because of it. */
  published(courseId: string): void {
    if (this.model) this.add({ courseId }).catch((err: Error) => this.logger.error(`Summaries of ${courseId} could not be queued: ${err.message}`));
  }
}
