import Link from 'next/link';
import { redirect } from 'next/navigation';
import { NewslettersEditor } from '@/components/admin/newsletters';
import { getSessionUser } from '@/lib/session';
import { getNewsletterBoard } from '@/lib/studio';

export const metadata = { title: 'Newsletters' };

/** Admin › Newsletters (FR-NOT-005): offers and news, emailed to a chosen group of the people who asked for them. */
export default async function AdminNewslettersPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/newsletters');
  if (!user.canManageUsers) redirect('/admin');
  const board = await getNewsletterBoard();

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">Newsletters</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        Email offers and news to the people you choose. Only those who turned on “Offers and news” get them, and every email has a one-click unsubscribe link. Send yourself a test before you send one: it can’t be taken back.
      </p>
      {board === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load the newsletters just now. Please try again in a moment.</p>
      ) : (
        <NewslettersEditor initial={board} />
      )}
    </section>
  );
}
