import Link from 'next/link';
import { redirect } from 'next/navigation';
import { splitSale } from '@qademy/shared';
import { PayoutPanel } from '@/components/instructor/payout-form';
import { money } from '@/lib/money';
import { getSessionUser } from '@/lib/session';
import { getInstructorStatus } from '@/lib/studio';
import { getT } from '@/lib/i18n';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Payout details') };
}

/** An instructor's payout details (FR-INS-001): where payouts go (masked), and changing them. */
export default async function PayoutPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const t = await getT();
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/instructor/payout');
  const status = await getInstructorStatus();
  if (status && !status.instructor && !status.affiliate) redirect('/instructor/apply');
  const { saved } = await searchParams;

  return (
    <section className="mx-auto max-w-3xl px-4 py-8 md:px-6 md:py-12">
      {/* Affiliates who don't teach use this page too (FR-PAY-011). */}
      <Link href={user.canTeach ? '/instructor' : '/affiliate'} className="text-body-sm text-primary hover:underline">
        {user.canTeach ? t('← My courses') : t('← Affiliate program')}
      </Link>
      <h1 className="mt-2 font-display text-h1">{t('Payout details')}</h1>
      <p className="mt-2 text-body text-text-secondary">{t('Where Qademy sends your earnings each month. Only the last digits are shown; the full details are kept by our payment partner.')}</p>
      {saved && (
        <p role="status" className="mt-6 rounded-lg bg-success-50 px-4 py-3 text-body-sm text-success-600">
          {t('Saved. We emailed you about the change.')}
        </p>
      )}
      {status?.revenueShare && (
        <section aria-labelledby="your-share" className="mt-6 rounded-lg border border-border p-5">
          <h2 id="your-share" className="font-display text-h4">
            {t('Your share of each sale: {value}%', { value: status.revenueShare.STANDARD })}
          </h2>
          <p className="mt-2 text-body-sm text-text-secondary">
            {t('GST comes off the price first, and you get your share of the rest. For example, from a course sold at ₹1,180 with 18% GST you earn {instructorShareMinor}. Each sale keeps the share in force when it was made.', { instructorShareMinor: money(splitSale(118000, 18000, status.revenueShare.STANDARD).instructorShareMinor, 'INR') })}
          </p>
        </section>
      )}
      <div className="mt-6">{status === null ? <p className="text-body text-text-secondary">{t('We couldn’t load your payout details just now. Please try again in a moment.')}</p> : <PayoutPanel key={status.profile?.payoutUpdatedAt ?? 'none'} status={status} />}</div>
    </section>
  );
}
