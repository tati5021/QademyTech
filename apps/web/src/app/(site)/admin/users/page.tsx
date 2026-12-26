import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ADMIN_USER_FILTERS, ADMIN_USER_LIMITS, ADMIN_USER_ROLES, type AdminUserFilter, type AdminUserRoleFilter } from '@qademy/shared';
import { UsersTable } from '@/components/admin/users-table';
import { input, secondaryBtn } from '@/components/builder/ui';
import { getSessionUser } from '@/lib/session';
import { getAdminUsers } from '@/lib/studio';

export const metadata = { title: 'Users' };

const STATUS_LABEL: Record<AdminUserFilter, string> = { current: 'Active and suspended', active: 'Active', suspended: 'Suspended', deleted: 'Deleted' };
const ROLE_LABEL: Record<AdminUserRoleFilter, string> = { any: 'Any role', learner: 'Learners only', instructor: 'Instructors', staff: 'Staff' };


/** Admin › Users (FR-ADM-001): search accounts by name, email or id, and open one to suspend, reactivate or delete it. */
export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/users');
  if (!user.canManageUsers) redirect('/admin');

  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : '');
  const q = one('q').slice(0, ADMIN_USER_LIMITS.query);
  const status = (ADMIN_USER_FILTERS as readonly string[]).includes(one('status')) ? (one('status') as AdminUserFilter) : 'current';
  const role = (ADMIN_USER_ROLES as readonly string[]).includes(one('role')) ? (one('role') as AdminUserRoleFilter) : 'any';
  const page = Math.max(1, Number(one('page')) || 1);
  const params = new URLSearchParams({ q, status, role, page: String(page) });
  const list = await getAdminUsers(params);
  const link = (p: number) => `/admin/users?${new URLSearchParams({ q, status, role, page: String(p) })}`;
  const pages = list ? Math.max(1, Math.ceil(list.total / list.pageSize)) : 1;

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">Users</h1>
      <p className="mt-2 max-w-3xl text-body-lg text-text-secondary">
        Find an account by name, email or account id, and open it to see its details and history. <b>Suspend</b> signs the person out and stops
        them logging in until you <b>reactivate</b> the account; nothing else changes. <b>Delete</b> removes their personal data for good, as
        deleting their own account does. They get an email each time, with your reason. Tick several accounts to do one of these to them all at once.
      </p>

      <form role="search" aria-label="Accounts" action="/admin/users" className="mt-6 flex flex-wrap items-end gap-3">
        <label className="min-w-64 flex-1">
          <span className="block text-label text-text">Search</span>
          <input name="q" type="search" defaultValue={q} maxLength={ADMIN_USER_LIMITS.query} placeholder="Name, email or account id" className={`${input} mt-1`} />
        </label>
        <label>
          <span className="block text-label text-text">Status</span>
          <select name="status" defaultValue={status} className={`${input} mt-1 w-auto`}>
            {ADMIN_USER_FILTERS.map((f) => (
              <option key={f} value={f}>
                {STATUS_LABEL[f]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="block text-label text-text">Role</span>
          <select name="role" defaultValue={role} className={`${input} mt-1 w-auto`}>
            {ADMIN_USER_ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={secondaryBtn}>
          Search
        </button>
      </form>

      {list === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load the accounts just now. Please try again in a moment.</p>
      ) : (
        <>
          <p className="mt-6 text-body-sm text-text-secondary" aria-live="polite">
            {list.total === 0
              ? 'No accounts match.'
              : `${list.total} account${list.total === 1 ? '' : 's'}${list.total > list.pageSize ? `, showing ${(list.page - 1) * list.pageSize + 1} to ${Math.min(list.page * list.pageSize, list.total)}` : ''}.`}
          </p>
          <UsersTable key={`${q}|${status}|${role}|${list.page}`} users={list.users} />
          {pages > 1 && (
            <nav aria-label="Pages" className="mt-4 flex items-center gap-3 text-body-sm">
              {list.page > 1 ? (
                <Link href={link(list.page - 1)} className={secondaryBtn}>
                  ‹ Previous
                </Link>
              ) : null}
              <span className="text-text-secondary">
                Page {list.page} of {pages}
              </span>
              {list.page < pages ? (
                <Link href={link(list.page + 1)} className={secondaryBtn}>
                  Next ›
                </Link>
              ) : null}
            </nav>
          )}
        </>
      )}
    </section>
  );
}
