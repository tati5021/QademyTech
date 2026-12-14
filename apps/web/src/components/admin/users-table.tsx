'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ADMIN_BULK_MAX, ADMIN_USER_LIMITS, reasonProblem, type AdminBulkAction, type AdminBulkResult, type AdminUserRow } from '@qademy/shared';
import { dangerBtn, input, primaryBtn, secondaryBtn } from '@/components/builder/ui';
import { messageOf, studioRequest } from '@/lib/studio-client';
import { StatusPill } from './user-status';

const dateOf = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
const VERB: Record<AdminBulkAction, string> = { suspend: 'Suspend', reactivate: 'Reactivate', delete: 'Delete' };

/**
 * The accounts on this page, with a box to choose each (or all) and one action for the chosen ones (FR-ADM-001):
 * suspend, reactivate or delete, with a reason, and DELETE typed to confirm deleting. Each account goes through the
 * usual checks, and the result says which were changed and why any were skipped.
 */
export function UsersTable({ users }: { users: AdminUserRow[] }) {
  const router = useRouter();
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [action, setAction] = useState<AdminBulkAction>('suspend');
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<AdminBulkResult[] | null>(null);

  const selectable = users.filter((u) => u.status !== 'deleted');
  const allChosen = selectable.length > 0 && selectable.every((u) => chosen.has(u.id));
  const toggle = (id: string) =>
    setChosen((c) => {
      const next = new Set(c);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (action !== 'reactivate') {
      const problem = reasonProblem(reason);
      if (problem) return setError(problem);
    }
    if (action === 'delete' && confirm !== 'DELETE') return setError('Type DELETE in capitals to confirm.');
    setBusy(true);
    try {
      const out = await studioRequest<AdminBulkResult[]>('POST', '/admin/users/bulk', { ids: [...chosen], action, ...(action === 'reactivate' ? {} : { reason: reason.trim() }) });
      setResults(out);
      setChosen(new Set());
      setReason('');
      setConfirm('');
      router.refresh();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const done = results?.filter((r) => r.ok).length ?? 0;
  return (
    <>
      {results && (
        <div role="status" className="mt-4 rounded-md border border-border bg-bg-subtle px-4 py-3 text-body-sm">
          <p className="font-semibold">
            {done} of {results.length} account{results.length === 1 ? '' : 's'} changed{done ? ', and emailed' : ''}.
          </p>
          {results.some((r) => !r.ok) && (
            <ul className="mt-2 list-disc pl-5 text-text-secondary">
              {results
                .filter((r) => !r.ok)
                .map((r) => (
                  <li key={r.id}>
                    Skipped {r.name}: {r.message}
                  </li>
                ))}
            </ul>
          )}
          <button type="button" className="mt-2 text-caption text-primary hover:underline" onClick={() => setResults(null)}>
            Dismiss
          </button>
        </div>
      )}

      {chosen.size > 0 && (
        <form onSubmit={run} noValidate aria-label="Bulk action" className="mt-4 flex flex-col gap-3 rounded-lg border border-primary/40 bg-teal-50/40 p-4">
          <div className="flex flex-wrap items-end gap-3">
            <p className="text-body-sm font-semibold">
              {chosen.size} chosen{chosen.size > ADMIN_BULK_MAX ? ` (at most ${ADMIN_BULK_MAX} at a time)` : ''}
            </p>
            <label>
              <span className="block text-label text-text">Action</span>
              <select value={action} onChange={(e) => (setAction(e.target.value as AdminBulkAction), setError(null))} className={`${input} mt-1 w-auto`}>
                <option value="suspend">Suspend</option>
                <option value="reactivate">Reactivate</option>
                <option value="delete">Delete</option>
              </select>
            </label>
            {action !== 'reactivate' && (
              <label className="min-w-64 flex-1">
                <span className="block text-label text-text">Reason (sent to each of them by email)</span>
                <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={ADMIN_USER_LIMITS.reasonMax} className={`${input} mt-1`} />
              </label>
            )}
            {action === 'delete' && (
              <label>
                <span className="block text-label text-text">Type DELETE to confirm</span>
                <input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" className={`${input} mt-1 w-40`} />
              </label>
            )}
            <button type="submit" className={action === 'delete' ? dangerBtn : primaryBtn} disabled={busy || chosen.size > ADMIN_BULK_MAX}>
              {busy ? 'Working…' : `${VERB[action]} ${chosen.size} account${chosen.size === 1 ? '' : 's'}`}
            </button>
            <button type="button" className={secondaryBtn} disabled={busy} onClick={() => (setChosen(new Set()), setError(null))}>
              Clear
            </button>
          </div>
          {action === 'delete' && <p className="text-caption text-danger-600">Deleting removes their personal data for good. Accounts of people who teach a course are skipped.</p>}
          {error && (
            <p role="alert" className="text-body-sm text-danger-600">
              {error}
            </p>
          )}
        </form>
      )}

      {users.length > 0 && (
      <div className="relative mt-3 overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[760px] text-left text-body-sm">
          <thead className="bg-bg-subtle text-caption uppercase tracking-wide text-text-secondary">
            <tr>
              <th scope="col" className="w-10 px-4 py-3">
                <input
                  type="checkbox"
                  aria-label="Choose every account on this page"
                  checked={allChosen}
                  disabled={!selectable.length}
                  onChange={() => setChosen(allChosen ? new Set() : new Set(selectable.map((u) => u.id)))}
                  className="size-4 accent-primary"
                />
              </th>
              <th scope="col" className="px-4 py-3">Name</th>
              <th scope="col" className="px-4 py-3">Email</th>
              <th scope="col" className="px-4 py-3">Roles</th>
              <th scope="col" className="px-4 py-3">Status</th>
              <th scope="col" className="px-4 py-3 text-right">Enrolled</th>
              <th scope="col" className="px-4 py-3 text-right">Orders</th>
              <th scope="col" className="px-4 py-3">Joined</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className={`border-t border-border ${chosen.has(u.id) ? 'bg-teal-50/60' : 'hover:bg-bg-subtle'}`}>
                <td className="px-4 py-3">
                  {u.status !== 'deleted' && (
                    <input type="checkbox" aria-label={`Choose ${u.name}`} checked={chosen.has(u.id)} onChange={() => toggle(u.id)} className="size-4 accent-primary" />
                  )}
                </td>
                <td className="px-4 py-3 font-semibold">
                  <Link href={`/admin/users/${u.id}`} className="text-primary hover:underline">
                    {u.name}
                  </Link>
                </td>
                <td className="break-all px-4 py-3">{u.email}</td>
                <td className="px-4 py-3">{u.roles.join(', ')}</td>
                <td className="px-4 py-3">
                  <StatusPill status={u.status} />
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{u.enrollments}</td>
                <td className="px-4 py-3 text-right tabular-nums">{u.orders}</td>
                <td className="whitespace-nowrap px-4 py-3">{dateOf(u.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}
    </>
  );
}
