import Link from 'next/link';
import { redirect } from 'next/navigation';
import { RegionalPricesEditor } from '@/components/admin/regional-prices';
import { getSessionUser } from '@/lib/session';
import { getRegionalPrices } from '@/lib/studio';

export const metadata = { title: 'Regional prices' };

/** Admin › Regional prices (FR-PAY-013): lower prices for chosen countries. */
export default async function RegionalPricesPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/regional-prices');
  if (!user.canVerifyInstructors) redirect('/admin');
  const board = await getRegionalPrices();

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">Regional prices</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        Lower prices for learners in chosen countries. They still pay in rupees. Sales and coupons come off the regional price, and instructors earn their
        share of what was paid. India, countries in no region, and subscriptions keep the usual prices.
      </p>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        A learner’s country is the one they chose when they signed up. They get the usual price while they visit from another country.
      </p>
      {board === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load the regional prices just now. Please try again in a moment.</p>
      ) : (
        <RegionalPricesEditor initial={board} />
      )}
    </section>
  );
}
