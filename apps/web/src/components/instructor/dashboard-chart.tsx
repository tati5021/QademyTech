'use client';

import { dated } from '@/lib/counts';
import { useState } from 'react';
import { bucketLabel, ratingLabel, type AdminBucket, type DashboardBucket } from '@qademy/shared';
import { money } from '@/lib/money';
import { useT } from '@/components/language';

/** The instructor dashboard's measures (FR-INS-017), and the admin dashboard's (FR-ADM-008). */
export type ChartMeasure = 'enrolments' | 'earnedMinor' | 'reviews' | 'newUsers' | 'activeLearners' | 'revenueMinor';
type Bucket = DashboardBucket | AdminBucket;

const count = (n: number, one: string) => `${n.toLocaleString('en-IN')} ${one}${n === 1 ? '' : 's'}`;
const field = (b: Bucket, k: string) => Number((b as unknown as Record<string, number | null>)[k] ?? 0);
const valueOf = (b: Bucket, m: ChartMeasure) => field(b, m);
const isMoney = (m: ChartMeasure) => m === 'earnedMinor' || m === 'revenueMinor';
/** What the tooltip says about one bucket. */
function describe(b: Bucket, m: ChartMeasure, currency: string): string {
  if (m === 'enrolments') return count(field(b, 'enrolments'), 'enrolment');
  if (m === 'newUsers') return count(field(b, 'newUsers'), 'new account');
  if (m === 'activeLearners') return count(field(b, 'activeLearners'), 'active learner');
  if (m === 'revenueMinor') return `${money(field(b, 'revenueMinor'), currency)} from ${count(field(b, 'orders'), 'paid order')}`;
  if (m === 'earnedMinor') return `${money(field(b, 'earnedMinor'), currency)} earned from ${count(field(b, 'sales'), 'sale')}`;
  const reviews = field(b, 'reviews');
  return reviews ? `${count(reviews, 'review')}, ${ratingLabel(field(b, 'ratingSum'), reviews)} stars on average` : 'No reviews';
}
const axisValue = (n: number, m: ChartMeasure, currency: string) => (isMoney(m) ? money(n, currency) : n.toLocaleString('en-IN'));

/**
 * One measure of the dashboard over the period, as bars anchored to the baseline (one chart per measure: they don't
 * share a scale). Hover or focus a bar, or use the arrow keys, to read it; the page's table view has every figure.
 */
export function DashboardChart({ title, measure, series, currency }: { title: string; measure: ChartMeasure; series: Bucket[]; currency: string }) {
  const t = useT();
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(0, ...series.map((b) => valueOf(b, measure)));
  const shown = active === null ? null : series[active];
  const id = `chart-${measure}`;

  const onKey = (e: React.KeyboardEvent) => {
    const last = series.length - 1;
    const next = e.key === 'ArrowRight' ? Math.min(last, (active ?? -1) + 1) : e.key === 'ArrowLeft' ? Math.max(0, (active ?? last + 1) - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? last : null;
    if (next === null) return;
    e.preventDefault();
    setActive(next);
  };

  return (
    <figure className="min-w-0 rounded-lg border border-border p-4">
      <figcaption id={`${id}-title`} className="text-label font-semibold">
        {title}
      </figcaption>
      {max === 0 ? (
        <p className="mt-6 mb-4 text-body-sm text-text-secondary">{t('Nothing in this period.')}</p>
      ) : (
        <>
          <p aria-live="polite" className="mt-1 min-h-10 text-body-sm text-text-secondary">
            {shown ? (
              <>
                <span className="font-semibold text-text">{dated(t, bucketLabel(shown.key))}</span>: {describe(shown, measure, currency)}
              </>
            ) : (
              t('Point at a bar, or focus the chart and use the arrow keys.')
            )}
          </p>
          <div className="mt-2 flex gap-2">
            <div className="flex h-32 flex-col justify-between text-right text-caption text-text-secondary tabular-nums" aria-hidden>
              <span>{axisValue(max, measure, currency)}</span>
              <span>0</span>
            </div>
            <div
              role="img"
              tabIndex={0}
              aria-labelledby={`${id}-title`}
              aria-describedby={`${id}-desc`}
              onKeyDown={onKey}
              onBlur={() => setActive(null)}
              onMouseLeave={() => setActive(null)}
              className="relative flex h-32 min-w-0 flex-1 items-end gap-[2px] border-b border-border-strong border-t border-t-border focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
            >
              {series.map((b, i) => {
                const v = valueOf(b, measure);
                return (
                  // The whole column is the target, so thin bars are easy to point at.
                  <div key={b.key} className="flex h-full min-w-0 flex-1 items-end" onMouseEnter={() => setActive(i)}>
                    <div
                      className={`w-full rounded-t-[4px] ${i === active ? 'bg-primary-hover' : 'bg-primary'}`}
                      style={{ height: v ? `max(2px, ${(v / max) * 100}%)` : 0 }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
          <div className="mt-1 flex justify-between pl-10 text-caption text-text-secondary" aria-hidden>
            <span>{dated(t, bucketLabel(series[0].key))}</span>
            {series.length > 1 && <span>{dated(t, bucketLabel(series[series.length - 1].key))}</span>}
          </div>
          <p id={`${id}-desc`} className="sr-only">
            {t(series[0].key.length > 7 ? '{title} from {from} to {to}; the most in one day is {most}. The table below the charts has every figure.' : '{title} from {from} to {to}; the most in one month is {most}. The table below the charts has every figure.', { title, from: dated(t, bucketLabel(series[0].key)), to: dated(t, bucketLabel(series[series.length - 1].key)), most: axisValue(max, measure, currency) })}
          </p>
        </>
      )}
    </figure>
  );
}
