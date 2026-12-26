import Link from 'next/link';
import { AcceptGift } from '@/components/learning/accept-gift';
import { getGift } from '@/lib/learning';
import { getT } from '@/lib/i18n';

/** The link is a secret, so it isn't passed on to other sites or indexed. */
export async function generateMetadata() {
  const t = await getT();
  return { title: t('Your gift'), robots: { index: false }, referrer: 'no-referrer' };
}

const button = 'inline-flex h-11 items-center justify-center rounded-md bg-primary px-6 text-button text-on-primary hover:bg-primary-hover';
const quiet = 'inline-flex h-11 items-center justify-center rounded-md border border-border-strong px-6 text-button text-text hover:bg-bg-muted';

/** A gift opened from its email (FR-PAY-010). Opening the page accepts nothing: mail scanners follow links too. */
export default async function GiftPage({ params }: { params: Promise<{ token: string }> }) {
  const t = await getT();
  const { token } = await params;
  const gift = await getGift(token);
  const next = `?next=${encodeURIComponent(`/gifts/${token}`)}`;
  if (gift === 'missing' || gift === 'unavailable')
    return (
      <section className="mx-auto max-w-2xl px-4 py-12 md:px-6">
        <h1 className="font-display text-h1">{gift === 'missing' ? t('This gift link doesn’t work') : t('We couldn’t open your gift')}</h1>
        <p className="mt-3 text-body-lg text-text-secondary">
          {gift === 'missing' ? t('Check that you have the whole link. If the gift was sent more than once, use the link in the newest email.') : t('Please try again in a moment. Your gift is safe.')}
        </p>
      </section>
    );

  const { course, from } = gift;
  return (
    <section className="mx-auto max-w-2xl px-4 py-12 md:px-6">
      <h1 className="font-display text-h1">{gift.mine ? t('This gift is yours') : gift.state === 'claimed' ? t('This gift has been accepted already') : t('You have a gift')}</h1>
      {gift.state === 'claimed' && !gift.mine ? (
        <p className="mt-3 text-body-lg text-text-secondary">
          {t('Each gift is for one person.')}{' '}{gift.signedIn ? t('If you accepted it, log in with the account you used then.') : t('If you accepted it, log in and find the course in My learning.')}
        </p>
      ) : (
        <>
          <p className="mt-3 text-body-lg break-words">{gift.mine ? t('{from} gave you this course.', { from }) : t('{from} has bought you a course on Qademy.', { from })}</p>
          {gift.message && <blockquote className="mt-4 border-l-4 border-primary pl-4 text-body break-words whitespace-pre-line">{gift.message}</blockquote>}
          <div className="mt-6 rounded-lg border border-border bg-bg-subtle p-5">
            <h2 className="font-display text-h3">{course.title}</h2>
            {course.subtitle && <p className="mt-1 text-body text-text-secondary">{course.subtitle}</p>}
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            {gift.mine ? (
              <Link href={`/learn/${course.slug}`} className={button}>
                {t('Open the course')}
              </Link>
            ) : gift.owned ? (
              <p className="text-body">{t('You already have this course, so the gift is still unopened. Tell the person who gave it: they can send it to someone else.')}</p>
            ) : gift.signedIn ? (
              <AcceptGift token={token} />
            ) : (
              <>
                <Link href={`/signup${next}`} className={button}>
                  {t('Create a free account')}
                </Link>
                <Link href={`/login${next}`} className={quiet}>
                  {t('Log in')}
                </Link>
              </>
            )}
          </div>
          {!gift.mine && !gift.owned && (
            <p className="mt-4 text-body-sm text-text-secondary">
              {t('There is nothing to pay, and the course is yours to keep.')}{!gift.signedIn && ' ' + t('You come back here afterwards to accept it.')}
            </p>
          )}
        </>
      )}
    </section>
  );
}
