import Link from 'next/link';
import { redirect } from 'next/navigation';
import { UserAccount } from '@/components/admin/user-account';
import { getSessionUser } from '@/lib/session';
import { getAdminUser } from '@/lib/studio';

export const metadata = { title: 'User' };

/** Admin › Users › one account (FR-ADM-001). */
export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=/admin/users/${encodeURIComponent(id)}`);
  if (!user.canManageUsers) redirect('/admin');
  const account = await getAdminUser(id);

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin/users" className="text-body-sm text-text-secondary hover:text-primary">
        ← Users
      </Link>
      {account === null ? (
        <>
          <h1 className="mt-2 font-display text-h1">Account not found</h1>
          <p className="mt-2 text-body text-text-secondary">There is no account with that id, or we couldn’t load it just now.</p>
        </>
      ) : (
        <UserAccount initial={account} />
      )}
    </section>
  );
}
