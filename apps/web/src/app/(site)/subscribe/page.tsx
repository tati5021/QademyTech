import type { Metadata } from 'next';
import Link from 'next/link';
import { COURSE_LEVEL_LABEL, type CourseLevel, type SubscriptionCourse } from '@qademy/shared';
import { SubscriptionPanel } from '@/components/learning/subscription-panel';
import { getSubscriptionOffer } from '@/lib/learning';
import { getTimeZone } from '@/lib/session';
import { getT } from '@/lib/i18n';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Subscribe'), description: t('Every course in the Qademy subscription, for a month or a year.') };
}

/** The subscription (FR-PAY-008, FR-PAY-009): the plans, the courses in them, and the learner's own subscription. */
export default async function SubscribePage() {
  const t = await getT();
  const [offer, timeZone] = await Promise.all([getSubscriptionOffer(), getTimeZone()]);
  const groups = new Map<string, SubscriptionCourse[]>();
  for (const c of offer?.courses ?? []) groups.set(c.category ?? 'Other courses', [...(groups.get(c.category ?? 'Other courses') ?? []), c]);

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h1">{t('Qademy subscription')}</h1>
      <p className="mt-2 max-w-3xl text-body-lg text-text-secondary">
        {t('Open every course in the subscription, as many as you like, for a month or a year. You pay once for each period: it never renews by itself.')}
      </p>
      {offer === null ? (
        <p className="mt-8 text-body text-text-secondary">{t('We couldn’t load the subscription just now. Please try again in a moment.')}</p>
      ) : (
        <>
          <SubscriptionPanel initial={offer} timeZone={timeZone} />
          {offer.courses.length > 0 && (offer.open || offer.mine) && (
            <>
              <h2 className="mt-10 font-display text-h3">
                {offer.courses.length === 1 ? t('1 course') : t('{courses} courses', { courses: offer.courses.length })}{' '}{t('in the subscription')}
              </h2>
              <div className="mt-4 grid gap-6 md:grid-cols-2">
                {[...groups].sort(([a], [b]) => a.localeCompare(b)).map(([name, courses]) => (
                  <section key={name} aria-label={name} className="rounded-lg border border-border p-5">
                    <h3 className="font-display text-h4">{name}</h3>
                    <ul className="mt-2 divide-y divide-border">
                      {courses.map((c) => (
                        <li key={c.slug} className="py-2">
                          <Link href={`/courses/${c.slug}`} className="text-body font-semibold text-primary hover:underline">
                            {c.title}
                          </Link>
                          <span className="block text-caption text-text-secondary">
                            {t(COURSE_LEVEL_LABEL[c.level as CourseLevel])} · {c.instructor}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
