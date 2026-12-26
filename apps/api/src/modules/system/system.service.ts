import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { prisma } from '@qademy/db';
import { noRequests, QueueName, systemProblems, traffic, WORKER_SEEN_KEY, WORKER_SEEN_MS, type PartName, type PartState, type QueueState, type RequestTotals, type SystemStatus } from '@qademy/shared';
import { Queue } from 'bullmq';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { RequestMetrics } from './request-metrics';

const WAIT_MS = 3000;
/** However many ask, the parts are tried once in this time. */
const CACHE_MS = 5000;

const within = <T>(work: Promise<T>): Promise<T> => {
  let timer: NodeJS.Timeout;
  return Promise.race([work, new Promise<never>((_, no) => (timer = setTimeout(() => no(new Error('no answer')), WAIT_MS)))]).finally(() => clearTimeout(timer));
};

/** Whether every part of Qademy works, tried for real (NFR-016). */
@Injectable()
export class SystemService implements OnModuleDestroy {
  private queues?: Queue[];
  private latest?: { at: number; status: Promise<SystemStatus> };

  constructor(private readonly metrics: RequestMetrics) {}

  status(): Promise<SystemStatus> {
    if (!this.latest || Date.now() - this.latest.at > CACHE_MS) this.latest = { at: Date.now(), status: this.check() };
    return this.latest.status;
  }

  private async check(): Promise<SystemStatus> {
    const none = noRequests();
    const redis = this.metrics.redis;
    const [database, cache, search, worker, queues, five, hour] = await Promise.all([
      this.part('database', () => prisma.$queryRaw`select 1`),
      this.part('redis', () => redis.ping()),
      this.search(),
      this.part('worker', async () => {
        const seen = Number(await redis.get(WORKER_SEEN_KEY));
        if (!(Date.now() - seen < 3 * WORKER_SEEN_MS)) throw new Error('silent');
      }),
      within(this.queueStates()).catch((): QueueState[] => []),
      within(this.metrics.last(5)).catch((): RequestTotals => none),
      within(this.metrics.last(60)).catch((): RequestTotals => none),
    ]);
    // Without Redis nobody can tell how the worker is.
    if (cache.state === 'down') worker.state = 'off';
    const found = { checkedAt: new Date().toISOString(), parts: [database, cache, search, worker].map((p) => (p.name === 'worker' ? { ...p, ms: null } : p)), queues, lastFive: traffic(five), lastHour: traffic(hour), backup: this.backup() };
    return { ...found, problems: systemProblems(found) };
  }

  private async part(name: PartName, attempt: () => Promise<unknown>): Promise<{ name: PartName; state: PartState; ms: number | null }> {
    const started = performance.now();
    try {
      await within(attempt());
      return { name, state: 'up', ms: Math.round(performance.now() - started) };
    } catch {
      return { name, state: 'down', ms: null };
    }
  }

  private async search() {
    const host = process.env.MEILI_HOST?.trim().replace(/\/$/, '');
    if (!host) return { name: 'search' as const, state: 'off' as const, ms: null };
    return this.part('search', async () => {
      const res = await fetch(`${host}/health`, { signal: AbortSignal.timeout(WAIT_MS) });
      if (!res.ok) throw new Error(String(res.status));
    });
  }

  private queueStates(): Promise<QueueState[]> {
    this.queues ??= Object.values(QueueName).map((name) => {
      const queue = new Queue(name, { connection: this.metrics.redis });
      queue.on('error', () => undefined);
      return queue;
    });
    return Promise.all(
      this.queues.map(async (q) => {
        const [n, [oldest]] = await Promise.all([q.getJobCounts('waiting', 'prioritized', 'active', 'delayed', 'failed'), q.getJobs(['waiting'], 0, 0, true)]);
        return {
          name: q.name,
          waiting: n.waiting + (n.prioritized ?? 0),
          active: n.active,
          delayed: n.delayed,
          failed: n.failed,
          // A job that was put off, or is tried again, waits from the time it became due.
          waitedMs: oldest ? Math.max(0, Date.now() - Math.max(oldest.timestamp + (oldest.opts?.delay ?? 0), oldest.finishedOn ?? 0, oldest.processedOn ?? 0)) : 0,
        };
      }),
    );
  }

  /** The newest finished backup of npm run backup; watched on a live site, or when BACKUP_DIR says where they are. */
  private backup(): SystemStatus['backup'] {
    const dir = process.env.BACKUP_DIR?.trim();
    const watched = !!dir || process.env.NODE_ENV === 'production';
    const folder = resolve(__dirname, '../../../../..', dir || 'backups');
    try {
      for (const name of readdirSync(folder).filter((n) => /^qademy-\d{8}-\d{6}$/.test(n)).sort().reverse()) {
        try {
          return { watched, madeAt: String(JSON.parse(readFileSync(join(folder, name, 'manifest.json'), 'utf8')).madeAt) };
        } catch {
          // Not a finished one: the one before it counts.
        }
      }
    } catch {
      // No folder: no backup.
    }
    return { watched, madeAt: null };
  }

  async onModuleDestroy() {
    await Promise.all((this.queues ?? []).map((q) => q.close().catch(() => undefined)));
  }
}
