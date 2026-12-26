import { count as counted, dated } from '@/lib/counts';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { bucketLabel, DASHBOARD_PERIOD_LABEL, DASHBOARD_PERIODS, DEFAULT_DASHBOARD_PERIOD, ratingLabel, resolvePeriod, timeZoneLabel, todayIn, type DashboardPeriod } from '@qademy/shared';
import { DashboardChart } from '@/components/instructor/dashboard-chart';
import { DashboardFilters } from '@/components/instructor/dashboard-filters';
import { money } from '@/lib/money';
import { getSessionUser } from '@/lib/session';
import { getDashboard } from '@/lib/studio';
import { getT } from '@/lib/i18n';
import { rich } from '@/lib/rich';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Dashboard') };
}

type Search = Promise<{ period?: string; from?: string; to?: string; course?: string }>;
const cell = 'px-4 py-3';
const num = `${cell} text-right tabular-nums whitespace-nowrap`;

/** A table that scrolls sideways on small screens, also by keyboard. */
async function Table({ name, heads, children }: { name: string; heads: { text: string; right?: boolean }[]; children: React.ReactNode }) {
  const tt = await getT();
  return (
    <div className="relative mt-4 overflow-x-auto rounded-lg border border-border" tabIndex={0} role="region" aria-label={tt(name)}>
      <table className="w-full min-w-[48rem] text-left text-body-sm">
        <thead className="bg-bg-subtle text-label text-text-secondary">
          <tr>
            {heads.map((h) => (
              <th key={h.text} scope="col" className={h.right ? `${cell} text-right` : cell}>
                {tt(h.text)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Tile({ title, value, note }: { title: string; value: string; note: string }) {
  return (
    <div className="rounded-lg border border-border p-4">
      <p className="text-label text-text-secondary">{title}</p>
      <p className="mt-1 font-display text-h2 tabular-nums">{value}</p>
      <p className="mt-1 text-body-sm text-text-secondary">{note}</p>
    </div>
  );
}

/** Instructor › Dashboard (FR-INS-017): enrolments, revenue and ratings per course and per period. */
export default async function DashboardPage({ searchParams }: { searchParams: Search }) {
  const tx = await getT();
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/instructor/dashboard');
  if (!user.canTeach) redirect('/instructor');

  const sp = await searchParams;
  const period: DashboardPeriod = (DASHBOARD_PERIODS as readonly string[]).includes(sp.period ?? '') ? (sp.period as DashboardPeriod) : DEFAULT_DASHBOARD_PERIOD;
  const checked = resolvePeriod({ period, from: sp.from, to: sp.to }, todayIn(user.timeZone), null);
  const q = new URLSearchParams({ period });
  if (period === 'custom' && !('problem' in checked)) q.set('from', checked.from), q.set('to', checked.to);
  if (sp.course && sp.course.length <= 200) q.set('course', sp.course);
  const data = 'problem' in checked ? null : await getDashboard(q.toString());
  const withCourse = (slug: string) => {
    const next = new URLSearchParams(q);
    next.set('course', slug);
    return `/instructor/dashboard?${next}`;
  };
  const selected = data?.courses.find((c) => c.slug === data.course);
  const t = data?.totals;

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/instructor" className="text-body-sm text-text-secondary hover:text-primary">
        {tx('← My courses')}
      </Link>
      <h1 className="mt-2 font-display text-h1">{tx('Dashboard')}</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        {rich(tx, 'Enrolments, earnings and ratings of your courses, for the period you choose. Days are in your time zone, {timeZone}. {link}', { timeZone: timeZoneLabel(user.timeZone), link: <Link href="/instructor/earnings" className="text-primary underline underline-offset-2">
          {tx('Earnings and payouts')}
        </Link> })}
      </p>

      <DashboardFilters
        // A new query (a course link, say) starts the form afresh from it.
        key={q.toString()}
        period={period}
        from={data?.from ?? sp.from ?? ''}
        to={data?.to ?? sp.to ?? ''}
        course={data?.course ?? ''}
        courses={data?.courses ?? []}
      />

      {'problem' in checked ? (
        <p role="alert" className="mt-6 text-body text-danger-600">
          {tx(checked.problem)}
        </p>
      ) : !data || !t ? (
        <p className="mt-8 text-body text-text-secondary">{tx('We couldn’t load your dashboard just now. Check the course you chose, or try again in a moment.')}</p>
      ) : (
        <>
          <h2 className="mt-8 font-display text-h3">
            {tx('{n}: {from} to {to}', { n: tx(DASHBOARD_PERIOD_LABEL[data.period]), from: dated(tx, bucketLabel(data.from)), to: dated(tx, bucketLabel(data.to)) })}
            {selected && <span className="block text-body text-text-secondary">{selected.title}</span>}
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <Tile title={tx('Enrolments')} value={t.enrolments.toLocaleString('en-IN')} note={tx('Learners who joined, free or paid.')} />
            <Tile
              title={tx('Earnings')}
              value={money(t.earnedMinor, data.currency)}
              note={!t.sales && t.earnedMinor > 0 ? tx('From subscribers’ learning.') : t.sales ? tx('Your share of {sales}; learners paid {salesMinor} with GST.', { sales: counted(tx, t.sales, '{n} sale', '{n} sales'), salesMinor: money(t.salesMinor, data.currency) }) : tx('No paid sales.')}
            />
            <Tile title={tx('Ratings')} value={t.reviews ? `${ratingLabel(t.ratingSum, t.reviews)} ★` : '–'} note={t.reviews ? tx('Average of {reviews}.', { reviews: counted(tx, t.reviews, '{n} new review', '{n} new reviews') }) : tx('No new reviews.')} />
          </div>

          <h2 className="sr-only">{tx('Over the period')}</h2>
          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            <DashboardChart title={tx('Enrolments per {unit}', { unit: tx(data.unit) })} measure="enrolments" series={data.series} currency={data.currency} />
            <DashboardChart title={tx('Earnings per {unit}', { unit: tx(data.unit) })} measure="earnedMinor" series={data.series} currency={data.currency} />
            <DashboardChart title={tx('New reviews per {unit}', { unit: tx(data.unit) })} measure="reviews" series={data.series} currency={data.currency} />
          </div>
          <details className="mt-4">
            <summary className="cursor-pointer text-body-sm font-semibold text-primary">{tx('Show the figures')}{' '}{data.unit === 'day' ? tx('day by day') : tx('month by month')}{' '}{tx('as a table')}</summary>
            <Table
              name={data.unit === 'day' ? 'Day by day' : 'Month by month'}
              heads={[{ text: data.unit === 'day' ? 'Day' : 'Month' }, { text: 'Enrolments', right: true }, { text: 'Sales', right: true }, { text: 'Earnings', right: true }, { text: 'New reviews', right: true }, { text: 'Average rating', right: true }]}
            >
              {data.series.map((b) => (
                <tr key={b.key} className="border-t border-border">
                  <td className={cell}>{dated(tx, bucketLabel(b.key))}</td>
                  <td className={num}>{b.enrolments}</td>
                  <td className={num}>{b.sales}</td>
                  <td className={num}>{money(b.earnedMinor, data.currency)}</td>
                  <td className={num}>{b.reviews}</td>
                  <td className={num}>{ratingLabel(b.ratingSum, b.reviews)}</td>
                </tr>
              ))}
            </Table>
          </details>

          <h2 className="mt-10 font-display text-h3">{tx('Your courses')}</h2>
          <p className="mt-1 text-body-sm text-text-secondary">{tx('The period’s figures, and each course’s learners and rating over its whole life. Choose a course to see only its figures.')}</p>
          {data.courses.length === 0 ? (
            <p className="mt-4 text-body text-text-secondary">
              {rich(tx, 'You have no published courses yet. {link}', { link: <Link href="/instructor" className="text-primary underline underline-offset-2">
                {tx('Build one')}
              </Link> })}
            </p>
          ) : (
            <Table
              name="Your courses"
              heads={[
                { text: 'Course' },
                { text: 'Enrolments', right: true },
                { text: 'Sales', right: true },
                { text: 'Earnings', right: true },
                { text: 'New reviews', right: true },
                { text: 'All learners', right: true },
                { text: 'Rating', right: true },
              ]}
            >
              {data.courses.map((c) => (
                <tr key={c.slug} className={`border-t border-border ${c.slug === data.course ? 'bg-bg-subtle' : ''}`}>
                  <td className={cell}>
                    <Link href={withCourse(c.slug)} className="font-semibold text-primary underline underline-offset-2 hover:text-primary-hover" aria-current={c.slug === data.course ? 'true' : undefined}>
                      {c.title}
                    </Link>
                    {c.status !== 'PUBLISHED' && <span className="ml-2 text-caption text-text-secondary">{c.status === 'UNPUBLISHED' ? tx('Unpublished') : tx('Not published')}</span>}
                  </td>
                  <td className={num}>{c.enrolments}</td>
                  <td className={num}>{c.sales}</td>
                  <td className={num}>{money(c.earnedMinor, data.currency)}</td>
                  <td className={num}>{c.reviews ? `${c.reviews} (${ratingLabel(c.ratingSum, c.reviews)} ★)` : '0'}</td>
                  <td className={num}>{c.totalLearners.toLocaleString('en-IN')}</td>
                  <td className={num}>{c.ratingCount ? `${c.ratingAvg.toFixed(1)} ★ (${c.ratingCount})` : '–'}</td>
                </tr>
              ))}
            </Table>
          )}
          {data.course && (
            <p className="mt-4 text-body-sm">
              <Link href={`/instructor/dashboard?${new URLSearchParams([...q].filter(([k]) => k !== 'course'))}`} className="text-primary underline underline-offset-2">
                {tx('Show all courses again')}
              </Link>
            </p>
          )}
        </>
      )}
    </section>
  );
}
