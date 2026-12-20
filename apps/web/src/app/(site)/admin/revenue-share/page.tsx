import Link from 'next/link';
import { redirect } from 'next/navigation';
import { RevenueShareEditor } from '@/components/admin/revenue-share';
import { getSessionUser } from '@/lib/session';
import { getRevenueShare } from '@/lib/studio';

export const metadata = { title: 'Revenue share' };

/** Admin › Revenue share (FR-PAY-007): the split of each sale between instructors and Qademy. */
export default async function RevenueSharePage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/revenue-share');
  if (!user.canVerifyInstructors) redirect('/admin');
  const settings = await getRevenueShare();

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">Revenue share</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        GST comes off the price first; the instructor gets their share of the rest, and Qademy keeps what remains. A change applies to sales paid from
        then on: each sale keeps the share it was made with. Sales of Qademy’s own courses are all Qademy’s.
      </p>
      {settings === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load the revenue share just now. Please try again in a moment.</p>
      ) : (
        <RevenueShareEditor initial={settings} timeZone={user.timeZone} userId={user.id} />
      )}
    </section>
  );
}
