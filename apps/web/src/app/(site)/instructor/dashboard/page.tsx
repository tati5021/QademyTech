import Link from 'next/link';
import { redirect } from 'next/navigation';
import { bucketLabel, DASHBOARD_PERIOD_LABEL, DASHBOARD_PERIODS, DEFAULT_DASHBOARD_PERIOD, ratingLabel, resolvePeriod, timeZoneLabel, todayIn, type DashboardPeriod } from '@qademy/shared';
import { DashboardChart } from '@/components/instructor/dashboard-chart';
import { DashboardFilters } from '@/components/instructor/dashboard-filters';
import { money } from '@/lib/money';
import { getSessionUser } from '@/lib/session';
import { getDashboard } from '@/lib/studio';

export const metadata = { title: 'Dashboard' };

type Search = Promise<{ period?: string; from?: string; to?: string; course?: string }>;
const cell = 'px-4 py-3';
const num = `${cell} text-right tabular-nums whitespace-nowrap`;
const count = (n: number, one: string) => `${n.toLocaleString('en-IN')} ${one}${n === 1 ? '' : 's'}`;

/** A table that scrolls sideways on small screens, also by keyboard. */
function Table({ name, heads, children }: { name: string; heads: { text: string; right?: boolean }[]; children: React.ReactNode }) {
  return (
    <div className="relative mt-4 overflow-x-auto rounded-lg border border-border" tabIndex={0} role="region" aria-label={name}>
      <table className="w-full min-w-[48rem] text-left text-body-sm">
        <thead className="bg-bg-subtle text-label text-text-secondary">
          <tr>
            {heads.map((h) => (
              <th key={h.text} scope="col" className={h.right ? `${cell} text-right` : cell}>
                {h.text}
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
        ← My courses
      </Link>
      <h1 className="mt-2 font-display text-h1">Dashboard</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        Enrolments, earnings and ratings of your courses, for the period you choose. Days are in your time zone, {timeZoneLabel(user.timeZone)}.{' '}
        <Link href="/instructor/earnings" className="text-primary underline underline-offset-2">
          Earnings and payouts
        </Link>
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
          {checked.problem}
        </p>
      ) : !data || !t ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load your dashboard just now. Check the course you chose, or try again in a moment.</p>
      ) : (
        <>
          <h2 className="mt-8 font-display text-h3">
            {DASHBOARD_PERIOD_LABEL[data.period]}: {bucketLabel(data.from)} to {bucketLabel(data.to)}
            {selected && <span className="block text-body text-text-secondary">{selected.title}</span>}
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <Tile title="Enrolments" value={t.enrolments.toLocaleString('en-IN')} note="Learners who joined, free or paid." />
            <Tile
              title="Earnings"
              value={money(t.earnedMinor, data.currency)}
              note={!t.sales && t.earnedMinor > 0 ? 'From subscribers’ learning.' : t.sales ? `Your share of ${count(t.sales, 'sale')}; learners paid ${money(t.salesMinor, data.currency)} with GST.` : 'No paid sales.'}
            />
            <Tile title="Ratings" value={t.reviews ? `${ratingLabel(t.ratingSum, t.reviews)} ★` : '–'} note={t.reviews ? `Average of ${count(t.reviews, 'new review')}.` : 'No new reviews.'} />
          </div>

          <h2 className="sr-only">Over the period</h2>
          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            <DashboardChart title={`Enrolments per ${data.unit}`} measure="enrolments" series={data.series} currency={data.currency} />
            <DashboardChart title={`Earnings per ${data.unit}`} measure="earnedMinor" series={data.series} currency={data.currency} />
            <DashboardChart title={`New reviews per ${data.unit}`} measure="reviews" series={data.series} currency={data.currency} />
          </div>
          <details className="mt-4">
            <summary className="cursor-pointer text-body-sm font-semibold text-primary">Show the figures {data.unit === 'day' ? 'day by day' : 'month by month'} as a table</summary>
            <Table
              name={data.unit === 'day' ? 'Day by day' : 'Month by month'}
              heads={[{ text: data.unit === 'day' ? 'Day' : 'Month' }, { text: 'Enrolments', right: true }, { text: 'Sales', right: true }, { text: 'Earnings', right: true }, { text: 'New reviews', right: true }, { text: 'Average rating', right: true }]}
            >
              {data.series.map((b) => (
                <tr key={b.key} className="border-t border-border">
                  <td className={cell}>{bucketLabel(b.key)}</td>
                  <td className={num}>{b.enrolments}</td>
                  <td className={num}>{b.sales}</td>
                  <td className={num}>{money(b.earnedMinor, data.currency)}</td>
                  <td className={num}>{b.reviews}</td>
                  <td className={num}>{ratingLabel(b.ratingSum, b.reviews)}</td>
                </tr>
              ))}
            </Table>
          </details>

          <h2 className="mt-10 font-display text-h3">Your courses</h2>
          <p className="mt-1 text-body-sm text-text-secondary">The period’s figures, and each course’s learners and rating over its whole life. Choose a course to see only its figures.</p>
          {data.courses.length === 0 ? (
            <p className="mt-4 text-body text-text-secondary">
              You have no published courses yet.{' '}
              <Link href="/instructor" className="text-primary underline underline-offset-2">
                Build one
              </Link>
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
                    {c.status !== 'PUBLISHED' && <span className="ml-2 text-caption text-text-secondary">{c.status === 'UNPUBLISHED' ? 'Unpublished' : 'Not published'}</span>}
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
                Show all courses again
              </Link>
            </p>
          )}
        </>
      )}
    </section>
  );
}
