import Link from 'next/link';
import { redirect } from 'next/navigation';
import { formatInZone, AUDIT_DATE } from '@qademy/shared';
import { input, secondaryBtn } from '@/components/builder/ui';
import { getSessionUser, getTimeZone } from '@/lib/session';
import { getAudit } from '@/lib/studio';

export const metadata = { title: 'Audit log' };

/** In the person's time zone (FR-ACC-007). */
const when = (iso: string, tz: string) => formatInZone(iso, 'dateTimeSeconds', tz);
const json = (v: unknown) => (v === null || v === undefined ? '—' : JSON.stringify(v, null, 2));

/**
 * The audit log (FR-ADM-012), for super admins: every admin action on courses and accounts, newest first, filtered by
 * action, who did it, what it was done to and when; each entry opens to show the values before and after. The same
 * filtered entries download as CSV.
 */
export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tz = await getTimeZone();
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/audit');
  if (!user.canViewAudit) redirect('/admin');

  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string).slice(0, 100) : '');
  const filters = { action: one('action'), actor: one('actor'), target: one('target'), from: AUDIT_DATE.test(one('from')) ? one('from') : '', to: AUDIT_DATE.test(one('to')) ? one('to') : '' };
  const page = Math.max(1, Number(one('page')) || 1);
  const query = (p?: number) => {
    const q = new URLSearchParams(Object.entries(filters).filter(([, v]) => v));
    if (p && p > 1) q.set('page', String(p));
    return q.toString();
  };
  const log = await getAudit(query(page));
  const pages = log ? Math.max(1, Math.ceil(log.total / log.pageSize)) : 1;
  const filtered = Object.values(filters).some(Boolean);

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">Audit log</h1>
      <p className="mt-2 max-w-3xl text-body-lg text-text-secondary">
        Every action admins and moderators take on courses, categories and accounts, and accounts their owners deleted: who, what, when, the reason given, and
        the values before and after. Open an entry to see them. Times are India time.
      </p>

      <form role="search" aria-label="Audit log" action="/admin/audit" className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_auto_auto_auto] lg:items-end">
        <label>
          <span className="block text-label text-text">Action</span>
          <select name="action" defaultValue={filters.action} className={`${input} mt-1`}>
            <option value="">Every action</option>
            <option value="course">All course actions</option>
            <option value="category">All category actions</option>
            <option value="user">All account actions</option>
            {log?.actions.map((a) => (
              <option key={a.action} value={a.action}>
                {a.label} ({a.count})
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="block text-label text-text">Done by</span>
          <input name="actor" type="search" defaultValue={filters.actor} placeholder="Name or email" className={`${input} mt-1`} />
        </label>
        <label>
          <span className="block text-label text-text">Done to (id)</span>
          <input name="target" type="search" defaultValue={filters.target} placeholder="Account, course or draft id" className={`${input} mt-1`} />
        </label>
        <label>
          <span className="block text-label text-text">From</span>
          <input name="from" type="date" defaultValue={filters.from} className={`${input} mt-1`} />
        </label>
        <label>
          <span className="block text-label text-text">To</span>
          <input name="to" type="date" defaultValue={filters.to} className={`${input} mt-1`} />
        </label>
        <div className="flex gap-2">
          <button type="submit" className={secondaryBtn}>
            Filter
          </button>
          {filtered && (
            <Link href="/admin/audit" className={secondaryBtn}>
              Clear
            </Link>
          )}
        </div>
      </form>

      {log === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load the audit log just now. Please try again in a moment.</p>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <p className="text-body-sm text-text-secondary" aria-live="polite">
              {log.total === 0
                ? 'No entries match.'
                : `${log.total} entr${log.total === 1 ? 'y' : 'ies'}${log.total > log.pageSize ? `, showing ${(log.page - 1) * log.pageSize + 1} to ${Math.min(log.page * log.pageSize, log.total)}` : ''}.`}
            </p>
            {log.total > 0 && (
              <a href={`/admin/audit/export${query() ? `?${query()}` : ''}`} download className={secondaryBtn}>
                Download CSV{log.total > 5000 ? ' (newest 5000)' : ''}
              </a>
            )}
          </div>
          {log.entries.length > 0 && (
            <ol className="mt-3 divide-y divide-border rounded-lg border border-border">
              {log.entries.map((e) => (
                <li key={e.id}>
                  <details className="group">
                    <summary className="grid cursor-pointer list-none grid-cols-1 gap-1 px-4 py-3 hover:bg-bg-subtle sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-4">
                      <span className="text-caption tabular-nums text-text-secondary">{when(e.at, tz)}</span>
                      <span className="min-w-0 text-body-sm break-words">
                        <b>{e.label}</b> · {e.target.label}{' '}
                        <span className="text-text-secondary">by {e.actor.name}</span>
                        {e.reason && <span className="mt-0.5 block truncate text-text-secondary">“{e.reason}”</span>}
                      </span>
                    </summary>
                    <div className="grid grid-cols-1 gap-4 bg-bg-subtle px-4 pb-4 pt-2 text-caption sm:grid-cols-2">
                      <dl className="grid grid-cols-[5rem_minmax(0,1fr)] break-words sm:grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-1 sm:col-span-2">
                        <dt className="text-text-secondary">Action code</dt>
                        <dd className="font-mono">{e.action}</dd>
                        <dt className="text-text-secondary">Done by</dt>
                        <dd>
                          {e.actor.name} ({e.actor.email}) · <span className="font-mono">{e.actor.id}</span>
                        </dd>
                        <dt className="text-text-secondary">Done to</dt>
                        <dd className="min-w-0 break-words">
                          {e.target.href && (
                            <>
                              <Link href={e.target.href} className="text-primary underline underline-offset-2 hover:text-primary-hover">
                                {e.target.label}
                              </Link>{' '}
                              ·{' '}
                            </>
                          )}
                          {e.target.type} · <span className="font-mono">{e.target.id}</span>
                        </dd>
                        {e.reason && (
                          <>
                            <dt className="text-text-secondary">Reason</dt>
                            <dd className="whitespace-pre-wrap">{e.reason}</dd>
                          </>
                        )}
                      </dl>
                      <div>
                        <p className="font-semibold">Before</p>
                        <pre className="mt-1 max-h-64 overflow-auto rounded-md bg-bg p-3 font-mono text-[12px] leading-5">{json(e.before)}</pre>
                      </div>
                      <div>
                        <p className="font-semibold">After</p>
                        <pre className="mt-1 max-h-64 overflow-auto rounded-md bg-bg p-3 font-mono text-[12px] leading-5">{json(e.after)}</pre>
                      </div>
                    </div>
                  </details>
                </li>
              ))}
            </ol>
          )}
          {pages > 1 && (
            <nav aria-label="Pages" className="mt-4 flex items-center gap-3 text-body-sm">
              {log.page > 1 && (
                <Link href={`/admin/audit?${query(log.page - 1)}`} className={secondaryBtn}>
                  ‹ Newer
                </Link>
              )}
              <span className="text-text-secondary">
                Page {log.page} of {pages}
              </span>
              {log.page < pages && (
                <Link href={`/admin/audit?${query(log.page + 1)}`} className={secondaryBtn}>
                  Older ›
                </Link>
              )}
            </nav>
          )}
        </>
      )}
    </section>
  );
}
