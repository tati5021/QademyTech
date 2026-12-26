import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/session';
import { getCoupons } from '@/lib/studio';
import { CouponsManager } from '@/components/instructor/coupons-manager';
import { getT } from '@/lib/i18n';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Coupons') };
}

/** Instructor › Coupons (FR-INS-011): coupon codes for the instructor's published paid courses. */
export default async function CouponsPage() {
  const t = await getT();
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/instructor/coupons');
  if (!user.canTeach) redirect('/instructor/apply');
  const data = await getCoupons();

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/instructor" className="text-body-sm text-primary hover:underline">
        {t('← My courses')}
      </Link>
      <h1 className="mt-2 font-display text-h1">{t('Coupons')}</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        {t('Make a coupon code for one of your published paid courses, and share it or its link. A learner applies one code at checkout. Sales with your coupons earn you the instructor-coupon share of the price paid, which is higher than the standard share.')}
      </p>
      {data === null ? (
        <p className="mt-8 text-body text-text-secondary">{t('We couldn’t load your coupons just now. Please try again in a moment.')}</p>
      ) : (
        <CouponsManager initial={data} />
      )}
    </section>
  );
}
