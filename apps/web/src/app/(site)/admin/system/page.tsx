import Link from 'next/link';
import { redirect } from 'next/navigation';
import { formatInZone, PART_LABELS, type PartState, type Traffic } from '@qademy/shared';
import { getSessionUser, getTimeZone } from '@/lib/session';
import { getSystemStatus } from '@/lib/studio';

export const metadata = { title: 'System' };

const STATE: Record<PartState, { text: string; look: string }> = {
  up: { text: 'Working', look: 'text-success-600' },
  down: { text: 'Not working', look: 'text-danger-600' },
  off: { text: 'Not checked', look: 'text-text-secondary' },
};
const count = (n: number) => n.toLocaleString('en-IN');
const time = (ms: number | null) => (ms === null ? '—' : ms < 0 ? 'Over 5 s' : ms >= 1000 ? `Up to ${ms / 1000} s` : `Up to ${ms} ms`);
const waited = (ms: number) => (ms < 60_000 ? '—' : ms < 7_200_000 ? `${Math.floor(ms / 60_000)} min` : `${Math.floor(ms / 3_600_000)} h`);

/** Whether every part of Qademy works, and how fast (NFR-016), for super admins. */
export default async function SystemPage() {
  const [user, tz] = await Promise.all([getSessionUser(), getTimeZone()]);
  if (!user) redirect('/login?next=/admin/system');
  if (!user.canViewAudit) redirect('/admin');
  const s = await getSystemStatus();
  const periods: [string, Traffic][] = s ? [['Last 5 minutes', s.lastFive], ['Last hour', s.lastHour]] : [];
  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">System</h1>
      {!s ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load the status just now. Please try again in a moment.</p>
      ) : (
        <>
          <p className="mt-2 text-body-lg text-text-secondary">Checked at {formatInZone(s.checkedAt, 'dateTimeSeconds', tz)}. Refresh to check again.</p>
          <div role="status" className={`mt-6 rounded-lg border p-5 ${s.problems.length ? 'border-danger-600' : 'border-border'}`}>
            <p className="font-display text-h4">{s.problems.length ? 'Needs attention' : 'Everything works'}</p>
            {s.problems.length > 0 && (
              <ul className="mt-2 list-disc pl-5 text-body">
                {s.problems.map((p) => (
                  <li key={p.key}>{p.text}</li>
                ))}
              </ul>
            )}
          </div>

          <h2 className="mt-10 font-display text-h3">Parts</h2>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {s.parts.map((p) => (
              <div key={p.name} className="rounded-lg border border-border p-4">
                <dt className="text-label">{PART_LABELS[p.name]}</dt>
                <dd className={`mt-1 text-body font-semibold ${STATE[p.state].look}`}>
                  {STATE[p.state].text}
                  {p.ms !== null && <span className="font-normal text-text-secondary"> in {p.ms} ms</span>}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-body-sm text-text-secondary">
            Newest backup: {s.backup.madeAt ? formatInZone(s.backup.madeAt, 'dateTimeSeconds', tz) : 'none found'}
            {s.backup.watched ? '.' : ' (not watched on this computer).'}
          </p>

          <h2 className="mt-10 font-display text-h3">Requests to the API</h2>
          <div className="relative mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Requests to the API">
            <table className="w-full min-w-[34rem] text-left text-body-sm">
              <thead className="border-b border-border text-label">
                <tr>
                  <th scope="col" className="py-2 pr-4">Period</th>
                  <th scope="col" className="py-2 pr-4">Requests</th>
                  <th scope="col" className="py-2 pr-4">Failed</th>
                  <th scope="col" className="py-2 pr-4">Half of them took</th>
                  <th scope="col" className="py-2">95% of them took</th>
                </tr>
              </thead>
              <tbody>
                {periods.map(([name, t]) => (
                  <tr key={name} className="border-b border-border tabular-nums">
                    <th scope="row" className="py-2 pr-4 font-normal">{name}</th>
                    <td className="py-2 pr-4">{count(t.requests)}</td>
                    <td className="py-2 pr-4">{count(t.faults)}</td>
                    <td className="py-2 pr-4">{time(t.half)}</td>
                    <td className="py-2">{time(t.most)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2 className="mt-10 font-display text-h3">Background jobs</h2>
          <div className="relative mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Background jobs">
            <table className="w-full min-w-[34rem] text-left text-body-sm">
              <thead className="border-b border-border text-label">
                <tr>
                  <th scope="col" className="py-2 pr-4">Kind</th>
                  <th scope="col" className="py-2 pr-4">Waiting</th>
                  <th scope="col" className="py-2 pr-4">Longest wait</th>
                  <th scope="col" className="py-2 pr-4">Running</th>
                  <th scope="col" className="py-2 pr-4">For later</th>
                  <th scope="col" className="py-2">Failed, kept</th>
                </tr>
              </thead>
              <tbody>
                {s.queues.map((q) => (
                  <tr key={q.name} className="border-b border-border tabular-nums">
                    <th scope="row" className="py-2 pr-4 font-mono font-normal">{q.name}</th>
                    <td className="py-2 pr-4">{count(q.waiting)}</td>
                    <td className="py-2 pr-4">{waited(q.waitedMs)}</td>
                    <td className="py-2 pr-4">{count(q.active)}</td>
                    <td className="py-2 pr-4">{count(q.delayed)}</td>
                    <td className="py-2">{count(q.failed)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
