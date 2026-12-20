import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PayoutsBoardView } from '@/components/admin/payouts-board';
import { getSessionUser } from '@/lib/session';
import { getPayouts } from '@/lib/studio';

export const metadata = { title: 'Payouts' };

/** Admin › Payouts (FR-INS-020, FR-ADM-006): the monthly run, the rules, each instructor's balance, and holding payouts. */
export default async function PayoutsPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/payouts');
  if (!user.canVerifyInstructors) redirect('/admin');
  const { status, page } = await searchParams;
  const q = new URLSearchParams();
  if (status && /^[A-Z_]{1,12}$/.test(status)) q.set('status', status);
  if (page && /^\d{1,6}$/.test(page)) q.set('page', page);
  const board = await getPayouts(q.toString());

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">Payouts</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        Once a month Qademy pays each instructor what they earned up to the end of the month before, less TDS. Hold a payout, or all of an instructor’s, while you
        check something; release it to send it. Dates are India time.{' '}
        <Link href="/admin/transactions" className="text-primary underline underline-offset-2">
          See every transaction
        </Link>
      </p>
      {board === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load the payouts just now. Please try again in a moment.</p>
      ) : (
        <PayoutsBoardView initial={board} userId={user.id} timeZone={user.timeZone} />
      )}
    </section>
  );
}
