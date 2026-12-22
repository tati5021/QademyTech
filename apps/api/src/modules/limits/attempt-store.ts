import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import IORedis from 'ioredis';

/** Counts one more, starting the window with the first; replies with the count and how long the window has left. */
const HIT = `local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return { n, redis.call('PTTL', KEYS[1]) }`;
/** Takes one back, without bringing back a window that has ended. */
const UNDO = `if tonumber(redis.call('GET', KEYS[1]) or '0') > 0 then redis.call('DECR', KEYS[1]) end return 0`;

const PREFIX = 'qademy:limit:';
/** Entries kept in memory while Redis is down, before the ended ones are cleared out. */
const MEMORY_SWEEP_AT = 10_000;

export interface Count {
  count: number;
  /** Until the window ends and the count starts again. */
  resetMs: number;
}

/**
 * Counts attempts in fixed windows of time, for the rate limits and the log-in lockout (NFR-003). The counts are in
 * Redis, so every API process shares them and a restart doesn't clear them. While Redis can't be reached each process
 * counts in its own memory: the limits stay on, and no request waits for Redis or fails because of it.
 */
@Injectable()
export class AttemptStore implements OnModuleDestroy {
  private readonly logger = new Logger(AttemptStore.name);
  private readonly memory = new Map<string, { count: number; until: number }>();
  private redis?: IORedis;
  /** Settles when the first try to connect has ended, well or not; after that Redis reconnects by itself. */
  private connecting?: Promise<void>;
  private down = false;

  async hit(key: string, windowMs: number): Promise<Count> {
    const reply = await this.run((r) => r.eval(HIT, 1, PREFIX + key, windowMs) as Promise<[number, number]>);
    if (reply) return { count: reply[0], resetMs: Math.max(0, reply[1]) };
    const now = Date.now();
    if (this.memory.size > MEMORY_SWEEP_AT) for (const [k, v] of this.memory) if (v.until <= now) this.memory.delete(k);
    let entry = this.memory.get(key);
    if (!entry || entry.until <= now) this.memory.set(key, (entry = { count: 0, until: now + windowMs }));
    entry.count += 1;
    return { count: entry.count, resetMs: entry.until - now };
  }

  /** Take back one hit, for an attempt that turned out not to count. */
  async undo(key: string): Promise<void> {
    await this.run((r) => r.eval(UNDO, 1, PREFIX + key));
    const entry = this.memory.get(key);
    if (entry && entry.count > 0) entry.count -= 1;
  }

  async clear(key: string): Promise<void> {
    await this.run((r) => r.del(PREFIX + key));
    this.memory.delete(key);
  }

  onModuleDestroy() {
    this.redis?.disconnect();
  }

  /** Redis's reply, or null when it can't be reached. */
  private async run<T>(command: (redis: IORedis) => Promise<T>): Promise<T | null> {
    try {
      const redis = (this.redis ??= this.connect());
      await (this.connecting ??= redis.connect().catch(() => undefined));
      return await command(redis);
    } catch (err) {
      if (!this.down) this.logger.warn(`Rate limits are counted in this process only until Redis is back: ${(err as Error).message}`);
      this.down = true;
      return null;
    }
  }

  private connect(): IORedis {
    const redis = new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
      lazyConnect: true,
      // Fail at once instead of holding requests back while Redis is away; it keeps reconnecting by itself.
      enableOfflineQueue: false,
      maxRetriesPerRequest: 0,
      connectTimeout: 2_000,
      commandTimeout: 1_000,
    });
    redis.on('error', () => undefined); // told once, in run()
    redis.on('ready', () => {
      if (this.down) this.logger.log('Rate limits are counted in Redis again.');
      this.down = false;
    });
    return redis;
  }
}
