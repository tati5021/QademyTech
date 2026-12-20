'use client';

import { useState } from 'react';
import { bucketLabel, ratingLabel, type DashboardBucket } from '@qademy/shared';
import { money } from '@/lib/money';

export type ChartMeasure = 'enrolments' | 'earnedMinor' | 'reviews';

const count = (n: number, one: string) => `${n.toLocaleString('en-IN')} ${one}${n === 1 ? '' : 's'}`;
const valueOf = (b: DashboardBucket, m: ChartMeasure) => b[m];
/** What the tooltip says about one bucket. */
function describe(b: DashboardBucket, m: ChartMeasure, currency: string): string {
  if (m === 'enrolments') return count(b.enrolments, 'enrolment');
  if (m === 'earnedMinor') return `${money(b.earnedMinor, currency)} earned from ${count(b.sales, 'sale')}`;
  return b.reviews ? `${count(b.reviews, 'review')}, ${ratingLabel(b.ratingSum, b.reviews)} stars on average` : 'No reviews';
}
const axisValue = (n: number, m: ChartMeasure, currency: string) => (m === 'earnedMinor' ? money(n, currency) : n.toLocaleString('en-IN'));

/**
 * One measure of the dashboard over the period, as bars anchored to the baseline (one chart per measure: they don't
 * share a scale). Hover or focus a bar, or use the arrow keys, to read it; the page's table view has every figure.
 */
export function DashboardChart({ title, measure, series, currency }: { title: string; measure: ChartMeasure; series: DashboardBucket[]; currency: string }) {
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
        <p className="mt-6 mb-4 text-body-sm text-text-secondary">Nothing in this period.</p>
      ) : (
        <>
          <p aria-live="polite" className="mt-1 min-h-10 text-body-sm text-text-secondary">
            {shown ? (
              <>
                <span className="font-semibold text-text">{bucketLabel(shown.key)}</span>: {describe(shown, measure, currency)}
              </>
            ) : (
              'Point at a bar, or focus the chart and use the arrow keys.'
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
            <span>{bucketLabel(series[0].key)}</span>
            {series.length > 1 && <span>{bucketLabel(series[series.length - 1].key)}</span>}
          </div>
          <p id={`${id}-desc`} className="sr-only">
            {`${title} from ${bucketLabel(series[0].key)} to ${bucketLabel(series[series.length - 1].key)}; the most in one ${series[0].key.length > 7 ? 'day' : 'month'} is ${axisValue(max, measure, currency)}. The table below the charts has every figure.`}
          </p>
        </>
      )}
    </figure>
  );
}
