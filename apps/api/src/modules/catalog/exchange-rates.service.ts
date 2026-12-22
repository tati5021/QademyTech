import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { prisma } from '@qademy/db';
import { ECB_RATES_URL, MAX_RATE_AGE_DAYS, parseEcbRates, type CurrencyRates } from '@qademy/shared';

const HOUR_MS = 60 * 60 * 1000;
/** How often the API looks whether the rates need fetching, and how old they are when they do. */
const CHECK_EVERY_MS = HOUR_MS / 2;
const FETCH_AFTER_MS = 6 * HOUR_MS;

/** Where the rates come from: EXCHANGE_RATES_URL, the European Central Bank when empty, or null when it is "off". */
export function exchangeRatesUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  const v = (env.EXCHANGE_RATES_URL ?? '').trim();
  return v.toLowerCase() === 'off' ? null : v || ECB_RATES_URL;
}

/**
 * Exchange rates for the approximate local prices (FR-PAY-003). The European Central Bank sets them once each working
 * day; the API fetches its public feed every 6 hours and keeps the latest in the database, so prices still show while
 * the bank can't be reached. Nothing about Qademy or its learners is sent. Nothing is ever charged at these rates.
 */
@Injectable()
export class ExchangeRatesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ExchangeRatesService.name);
  private timer?: NodeJS.Timeout;

  onModuleInit() {
    const url = exchangeRatesUrl();
    if (!url) return;
    const tick = () => void this.refreshIfDue(url).catch((e: unknown) => this.logger.warn(`Exchange rates were not updated: ${(e as Error).message}`));
    this.timer = setInterval(tick, CHECK_EVERY_MS);
    this.timer.unref();
    setTimeout(tick, 2_000).unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /** The latest rates, leaving out any too old to show a price with. */
  async current(now = new Date()): Promise<CurrencyRates> {
    const rows = await prisma.exchangeRate.findMany({
      where: { asOf: { gte: new Date(now.getTime() - MAX_RATE_AGE_DAYS * 24 * HOUR_MS) } },
      orderBy: { currency: 'asc' },
    });
    // The oldest day among them, so the date shown never claims more than is true.
    const days = rows.map((r) => r.asOf.toISOString().slice(0, 10)).sort();
    return { asOf: days[0] ?? null, rates: Object.fromEntries(rows.map((r) => [r.currency, r.perRupee])) };
  }

  private async refreshIfDue(url: string): Promise<void> {
    const last = await prisma.exchangeRate.aggregate({ _max: { fetchedAt: true } });
    if (last._max.fetchedAt && Date.now() - last._max.fetchedAt.getTime() < FETCH_AFTER_MS) return;
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000), headers: { accept: 'application/xml' } });
    if (!res.ok) throw new Error(`the feed replied ${res.status}`);
    const feed = parseEcbRates(await res.text());
    if (!feed) throw new Error('the feed was not in the form expected');
    const asOf = new Date(`${feed.asOf}T00:00:00Z`);
    const fetchedAt = new Date();
    await prisma.$transaction(
      Object.entries(feed.rates).map(([currency, perRupee]) =>
        prisma.exchangeRate.upsert({ where: { currency }, create: { currency, perRupee, asOf, fetchedAt }, update: { perRupee, asOf, fetchedAt } }),
      ),
    );
    this.logger.log(`Exchange rates of ${feed.asOf} saved for ${Object.keys(feed.rates).length} currencies.`);
  }
}
