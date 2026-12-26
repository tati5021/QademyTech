'use client';

import { useState } from 'react';
import { DASHBOARD_PERIOD_LABEL, DASHBOARD_PERIODS, type DashboardPeriod } from '@qademy/shared';
import { input, label, primaryBtn } from '@/components/builder/ui';
import { useT } from '@/components/language';

/**
 * The period and the course, in one row above the charts. A plain GET form, so it works without scripts; the dates
 * show only for "Dates you choose" (fields that are hidden are disabled, so they are not sent). Without `courses`
 * there is no course to choose (the admin dashboard). `action` is the page it reloads.
 */
export function DashboardFilters({
  period,
  from,
  to,
  course = '',
  courses,
  action = '/instructor/dashboard',
}: {
  period: DashboardPeriod;
  from: string;
  to: string;
  course?: string;
  courses?: { slug: string; title: string }[];
  action?: string;
}) {
  const t = useT();
  const [chosen, setChosen] = useState(period);
  const custom = chosen === 'custom';
  return (
    <form method="get" action={action} className="mt-6 flex flex-wrap items-end gap-3 rounded-lg border border-border bg-bg-subtle p-4">
      <div className="flex flex-col">
        <label htmlFor="dash-period" className={label}>
          {t('Period')}
        </label>
        <select id="dash-period" name="period" className={`${input} mt-1.5`} value={chosen} onChange={(e) => setChosen(e.target.value as DashboardPeriod)}>
          {DASHBOARD_PERIODS.map((p) => (
            <option key={p} value={p}>
              {t(DASHBOARD_PERIOD_LABEL[p])}
            </option>
          ))}
        </select>
      </div>
      {custom && (
        <>
          <div className="flex flex-col">
            <label htmlFor="dash-from" className={label}>
              {t('From')}
            </label>
            <input id="dash-from" name="from" type="date" required className={`${input} mt-1.5`} defaultValue={from} />
          </div>
          <div className="flex flex-col">
            <label htmlFor="dash-to" className={label}>
              {t('To')}
            </label>
            <input id="dash-to" name="to" type="date" required className={`${input} mt-1.5`} defaultValue={to} />
          </div>
        </>
      )}
      {courses && (
      <div className="flex min-w-0 flex-col">
        <label htmlFor="dash-course" className={label}>
          {t('Course')}
        </label>
        <select id="dash-course" name="course" className={`${input} mt-1.5 max-w-xs`} defaultValue={course}>
          <option value="">{t('All courses')}</option>
          {courses.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.title}
            </option>
          ))}
        </select>
      </div>
      )}
      <button type="submit" className={primaryBtn}>
        {t('Show')}
      </button>
    </form>
  );
}
