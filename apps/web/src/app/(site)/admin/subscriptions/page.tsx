import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SubscriptionsEditor } from '@/components/admin/subscriptions-editor';
import { getSessionUser } from '@/lib/session';
import { getSubscriptionsBoard } from '@/lib/studio';

export const metadata = { title: 'Subscriptions' };

/** Admin › Subscriptions (FR-PAY-008): prices, the instructors' share, Qademy's own courses, and each month's split. */
export default async function AdminSubscriptionsPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/subscriptions');
  if (!user.canVerifyInstructors) redirect('/admin');
  const board = await getSubscriptionsBoard();

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">Subscriptions</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        Learners pay for a month or a year; it renews automatically only for those who choose that. GST comes off first, and the instructors’ share of the rest is split between courses by how much
        subscribers learned in them. Each month is split when it is over, India time, before its payout run.
      </p>
      {board === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load the subscriptions just now. Please try again in a moment.</p>
      ) : (
        <SubscriptionsEditor initial={board} />
      )}
    </section>
  );
}
