import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CouponsAndSalesEditor } from '@/components/admin/coupons-and-sales';
import { getSessionUser } from '@/lib/session';
import { getCouponsAndSales } from '@/lib/studio';

export const metadata = { title: 'Coupons and sales' };

/** Admin › Coupons and sales (FR-ADM-007): platform-wide coupons and timed sales, for finance and super admins. */
export default async function CouponsAndSalesPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/coupons');
  if (!user.canVerifyInstructors) redirect('/admin');
  const board = await getCouponsAndSales();

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">Coupons and sales</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        A platform coupon takes its discount off every paid course in an order. A sale lowers the price of the courses
        whose instructors opted in to sales, all of them or those in the categories you choose, from its first day to its last, India time. Qademy pays for both: instructors still earn their share of the full
        price. A course gets the lower of its sale price and its coupon price, never both.
      </p>
      {board === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load the coupons and sales just now. Please try again in a moment.</p>
      ) : (
        <CouponsAndSalesEditor initial={board} />
      )}
    </section>
  );
}
