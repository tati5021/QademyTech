import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AffiliatesBoardView } from '@/components/admin/affiliates-board';
import { getSessionUser } from '@/lib/session';
import { getAffiliatesBoard } from '@/lib/studio';

export const metadata = { title: 'Affiliates' };

/** Admin › Affiliates (FR-PAY-011): the program's rules, and every affiliate with what they sold and earned. */
export default async function AdminAffiliatesPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/affiliates');
  if (!user.canVerifyInstructors) redirect('/admin');
  const board = await getAffiliatesBoard();
  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">Affiliates</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        Affiliates earn a commission on courses bought through their links. It comes out of Qademy’s part and is paid with the{' '}
        <Link href="/admin/payouts" className="text-primary underline underline-offset-2">
          monthly payouts
        </Link>
        . The instructor’s part of these sales is set under{' '}
        <Link href="/admin/revenue-share" className="text-primary underline underline-offset-2">
          Revenue share
        </Link>
        .
      </p>
      {board === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load the affiliates just now. Please try again in a moment.</p>
      ) : (
        <AffiliatesBoardView initial={board} timeZone={user.timeZone} userId={user.id} />
      )}
    </section>
  );
}
