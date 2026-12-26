import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { addTotals, countRequest, noRequests, type RequestTotals } from '@qademy/shared';
import IORedis from 'ioredis';

const PREFIX = 'qademy:requests:';
const FLUSH_MS = 10_000;
const KEEP_SECONDS = 2 * 60 * 60;
const minuteOf = (ms: number) => Math.floor(ms / 60_000);

/** Counts requests by the minute, in Redis, so the counts are those of every API process together (NFR-016). */
@Injectable()
export class RequestMetrics implements OnModuleDestroy {
  private readonly waiting = new Map<number, RequestTotals>();
  private connection?: IORedis;
  private readonly timer = setInterval(() => void this.flush(), FLUSH_MS).unref();

  /** For status checks: never waits long for Redis, and fails instead. */
  get redis(): IORedis {
    if (!this.connection) {
      this.connection = new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379', { maxRetriesPerRequest: 0, connectTimeout: 2000, commandTimeout: 2000 });
      this.connection.on('error', () => undefined); // the status check tells
    }
    return this.connection;
  }

  count(status: number, ms: number | null, now = Date.now()) {
    const minute = minuteOf(now);
    let t = this.waiting.get(minute);
    if (!t) this.waiting.set(minute, (t = noRequests()));
    countRequest(t, status, ms);
  }

  /** Adds this process's counts to everyone's. While Redis is away they are dropped: they are only of use now. */
  async flush(): Promise<void> {
    const mine = [...this.waiting];
    this.waiting.clear();
    if (!mine.length) return;
    const p = this.redis.pipeline();
    for (const [minute, t] of mine) {
      const key = PREFIX + minute;
      p.hincrby(key, 'requests', t.requests);
      if (t.faults) p.hincrby(key, 'faults', t.faults);
      t.times.forEach((n, i) => n && p.hincrby(key, `t${i}`, n));
      p.expire(key, KEEP_SECONDS);
    }
    await p.exec().catch(() => undefined);
  }

  /** The requests of the last `minutes`, this one included. */
  async last(minutes: number, now = Date.now()): Promise<RequestTotals> {
    await this.flush();
    const p = this.redis.pipeline();
    for (let i = 0; i < minutes; i++) p.hgetall(PREFIX + (minuteOf(now) - i));
    const rows = (await p.exec()) ?? [];
    return addTotals(
      rows.map(([, row]) => {
        const r = (row ?? {}) as Record<string, string>;
        return { requests: Number(r.requests ?? 0), faults: Number(r.faults ?? 0), times: noRequests().times.map((_, i) => Number(r[`t${i}`] ?? 0)) };
      }),
    );
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    if (!this.connection) return;
    await this.flush();
    this.connection.disconnect();
  }
}
