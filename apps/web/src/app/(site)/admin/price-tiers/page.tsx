import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PriceTiersEditor } from '@/components/admin/price-tiers';
import { getSessionUser } from '@/lib/session';
import { getPriceTierBoard } from '@/lib/studio';

export const metadata = { title: 'Price tiers' };

/** Admin › Price tiers (FR-INS-010): the prices instructors choose from for a paid course. */
export default async function PriceTiersPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/price-tiers');
  if (!user.canVerifyInstructors) redirect('/admin');
  const board = await getPriceTierBoard();

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">Price tiers</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        A paid course costs one of these prices, GST included; instructors choose one in the course builder, or make the course free. Removing a tier
        doesn’t change any course: courses at that price keep it until it is next changed.
      </p>
      {board === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load the price tiers just now. Please try again in a moment.</p>
      ) : (
        <PriceTiersEditor initial={board} />
      )}
    </section>
  );
}
