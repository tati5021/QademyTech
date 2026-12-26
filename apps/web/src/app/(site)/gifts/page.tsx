import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SentGifts } from '@/components/learning/sent-gifts';
import { getSentGifts } from '@/lib/learning';
import { getSessionUser, getTimeZone } from '@/lib/session';
import { getT } from '@/lib/i18n';
import { rich } from '@/lib/rich';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Gifts') };
}

/** The courses this person bought for others (FR-PAY-010), and sending one again. */
export default async function GiftsPage() {
  const t = await getT();
  if (!(await getSessionUser())) redirect('/login?next=/gifts');
  const [gifts, timeZone] = await Promise.all([getSentGifts(), getTimeZone()]);
  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/purchases" className="text-body-sm text-text-secondary hover:text-primary">
        {t('← Purchases')}
      </Link>
      <h1 className="mt-2 font-display text-h1">{t('Gifts')}</h1>
      <p className="mt-2 max-w-3xl text-body-lg text-text-secondary">{t('Courses you bought for others. Until a gift is accepted, you can correct the address or send it again.')}</p>
      {gifts === null ? (
        <p className="mt-8 text-body text-text-secondary">{t('We couldn’t load your gifts just now. Please try again in a moment.')}</p>
      ) : gifts.length === 0 ? (
        <p className="mt-8 text-body">
          {rich(t, 'You haven’t bought a gift yet. Choose “Buy as a gift” on the page of any {link}.', { link: <Link href="/courses" className="font-semibold text-primary underline underline-offset-2">
            {t('paid course')}
          </Link> })}
        </p>
      ) : (
        <SentGifts initial={gifts} timeZone={timeZone} />
      )}
    </section>
  );
}
