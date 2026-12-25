import Link from 'next/link';
import { redirect } from 'next/navigation';
import { bucketLabel, DASHBOARD_PERIOD_LABEL, DASHBOARD_PERIODS, DEFAULT_DASHBOARD_PERIOD, ratingLabel, resolvePeriod, timeZoneLabel, todayIn, type DashboardPeriod } from '@qademy/shared';
import { cell, count, EstimatedNote, num, Table, Tile } from '@/components/analytics/parts';
import { DashboardChart } from '@/components/instructor/dashboard-chart';
import { DashboardFilters } from '@/components/instructor/dashboard-filters';
import { money } from '@/lib/money';
import { getSessionUser } from '@/lib/session';
import { getAdminDashboard } from '@/lib/studio';

export const metadata = { title: 'Admin dashboard' };

type Search = Promise<{ period?: string; from?: string; to?: string }>;

/**
 * Admin › Dashboard (FR-ADM-008): new users, active learners, enrolments, reviews, revenue and the top courses for a period.
 * Every staff member sees it; the money only finance and super admins.
 */
export default async function AdminDashboardPage({ searchParams }: { searchParams: Search }) {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/dashboard');
  if (!(user.canReview || user.canManageUsers || user.canVerifyInstructors || user.canViewAudit)) redirect('/admin');

  const sp = await searchParams;
  const period: DashboardPeriod = (DASHBOARD_PERIODS as readonly string[]).includes(sp.period ?? '') ? (sp.period as DashboardPeriod) : DEFAULT_DASHBOARD_PERIOD;
  const checked = resolvePeriod({ period, from: sp.from, to: sp.to }, todayIn(user.timeZone), null);
  const q = new URLSearchParams({ period });
  if (period === 'custom' && !('problem' in checked)) q.set('from', checked.from), q.set('to', checked.to);
  const data = 'problem' in checked ? null : await getAdminDashboard(q.toString());
  const t = data?.totals;
  const by = data?.unit === 'day' ? 'day' : 'month';

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">Dashboard</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        New users, active learners, enrolments, reviews{user.canVerifyInstructors ? ', revenue' : ''} and the top courses, for the period you choose. Days are in your time zone, {timeZoneLabel(user.timeZone)}.
      </p>

      <DashboardFilters key={q.toString()} action="/admin/dashboard" period={period} from={data?.from ?? sp.from ?? ''} to={data?.to ?? sp.to ?? ''} />

      {'problem' in checked ? (
        <p role="alert" className="mt-6 text-body text-danger-600">
          {checked.problem}
        </p>
      ) : !data || !t ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load the dashboard just now. Please try again in a moment.</p>
      ) : (
        <>
          <h2 className="mt-8 font-display text-h3">
            {DASHBOARD_PERIOD_LABEL[data.period]}: {bucketLabel(data.from)} to {bucketLabel(data.to)}
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Tile title="New users" value={t.newUsers.toLocaleString('en-IN')} note="Accounts made, not counting deleted ones." />
            <Tile title="Active learners" value={t.activeLearners.toLocaleString('en-IN')} note="Learners who opened or completed a page, played a video, tried a quiz or handed in work." />
            <Tile title="Enrolments" value={t.enrolments.toLocaleString('en-IN')} note="In any course, free or paid." />
            <Tile title="New reviews" value={t.reviews.toLocaleString('en-IN')} note={t.reviews ? `${ratingLabel(t.ratingSum, t.reviews)} ★ on average. Hidden reviews aren’t counted.` : 'No new reviews.'} />
          </div>
          {data.money ? (
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <Tile
                title="Revenue"
                value={money(t.revenueMinor ?? 0, data.currency)}
                note={t.orders ? `What learners paid for ${count(t.orders, 'order')}, with ${money(t.taxMinor ?? 0, data.currency)} GST.` : 'No paid orders.'}
              />
              <Tile title="Qademy’s share" value={money(t.platformMinor ?? 0, data.currency)} note="After instructors’ shares and affiliates’ commission, before GST is paid over." />
              <Tile title="Refunded" value={money(t.refundedMinor ?? 0, data.currency)} note="Refunds paid back in the period." />
            </div>
          ) : (
            <p className="mt-4 text-body-sm text-text-secondary">Revenue is shown to finance admins and super admins.</p>
          )}
          <EstimatedNote before={data.estimatedBefore} />

          <h2 className="sr-only">Over the period</h2>
          <div className={`mt-6 grid gap-4 ${data.money ? 'lg:grid-cols-3' : 'lg:grid-cols-2'}`}>
            <DashboardChart title={`New users per ${by}`} measure="newUsers" series={data.series} currency={data.currency} />
            <DashboardChart title={`Active learners per ${by}`} measure="activeLearners" series={data.series} currency={data.currency} />
            <DashboardChart title={`Enrolments per ${by}`} measure="enrolments" series={data.series} currency={data.currency} />
            <DashboardChart title={`New reviews per ${by}`} measure="reviews" series={data.series} currency={data.currency} />
            {data.money && <DashboardChart title={`Revenue per ${by}`} measure="revenueMinor" series={data.series} currency={data.currency} />}
          </div>
          <details className="mt-4">
            <summary className="cursor-pointer text-body-sm font-semibold text-primary">Show the figures {by === 'day' ? 'day by day' : 'month by month'} as a table</summary>
            <Table
              name={by === 'day' ? 'Day by day' : 'Month by month'}
              heads={[
                { text: by === 'day' ? 'Day' : 'Month' },
                { text: 'New users', right: true },
                { text: 'Active learners', right: true },
                { text: 'Enrolments', right: true },
                { text: 'New reviews', right: true },
                { text: 'Average rating', right: true },
                ...(data.money ? [{ text: 'Paid orders', right: true }, { text: 'Revenue', right: true }, { text: 'Qademy’s share', right: true }] : []),
              ]}
            >
              {data.series.map((b) => (
                <tr key={b.key} className="border-t border-border">
                  <td className={cell}>{bucketLabel(b.key)}</td>
                  <td className={num}>{b.newUsers}</td>
                  <td className={num}>{b.activeLearners}</td>
                  <td className={num}>{b.enrolments}</td>
                  <td className={num}>{b.reviews}</td>
                  <td className={num}>{ratingLabel(b.ratingSum, b.reviews)}</td>
                  {data.money && (
                    <>
                      <td className={num}>{b.orders}</td>
                      <td className={num}>{money(b.revenueMinor ?? 0, data.currency)}</td>
                      <td className={num}>{money(b.platformMinor ?? 0, data.currency)}</td>
                    </>
                  )}
                </tr>
              ))}
            </Table>
          </details>

          <h2 className="mt-10 font-display text-h3">Top courses</h2>
          <p className="mt-1 text-body-sm text-text-secondary">The courses with the most enrolments in the period{data.money ? ', then the most revenue' : ''}.</p>
          {data.topCourses.length === 0 ? (
            <p className="mt-4 text-body text-text-secondary">No enrolments in this period.</p>
          ) : (
            <Table
              name="Top courses"
              heads={[
                { text: 'Course' },
                { text: 'Instructor' },
                { text: 'Enrolments', right: true },
                ...(data.money ? [{ text: 'Sales', right: true }, { text: 'Revenue', right: true }] : []),
                { text: 'Rating', right: true },
              ]}
            >
              {data.topCourses.map((c) => (
                <tr key={c.slug} className="border-t border-border">
                  <td className={cell}>
                    {c.status === 'PUBLISHED' ? (
                      <Link href={`/courses/${c.slug}`} className="font-semibold text-primary underline underline-offset-2 hover:text-primary-hover">
                        {c.title}
                      </Link>
                    ) : (
                      <>
                        <span className="font-semibold">{c.title}</span>
                        <span className="ml-2 text-caption text-text-secondary">Unpublished</span>
                      </>
                    )}
                  </td>
                  <td className={cell}>{c.instructor}</td>
                  <td className={num}>{c.enrolments}</td>
                  {data.money && (
                    <>
                      <td className={num}>{c.sales}</td>
                      <td className={num}>{money(c.revenueMinor ?? 0, data.currency)}</td>
                    </>
                  )}
                  <td className={num}>{c.ratingCount ? `${c.ratingAvg.toFixed(1)} ★ (${c.ratingCount})` : '–'}</td>
                </tr>
              ))}
            </Table>
          )}
        </>
      )}
    </section>
  );
}
