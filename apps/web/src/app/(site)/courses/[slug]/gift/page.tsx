import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { CoursePrice } from '@/components/catalog/course-price';
import { GiftForm } from '@/components/learning/gift-form';
import { CatalogUnavailable, getCourse } from '@/lib/catalog';
import { getPaymentsConfig } from '@/lib/learning';
import { getSessionUser } from '@/lib/session';
import { getT } from '@/lib/i18n';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Buy a course as a gift'), robots: { index: false } };
}

/** Buy a course for someone else (FR-PAY-010). */
export default async function GiftCoursePage({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getT();
  const { slug } = await params;
  if (!(await getSessionUser())) redirect(`/login?next=${encodeURIComponent(`/courses/${slug}/gift`)}`);
  const [course, payments] = await Promise.all([
    getCourse(slug).catch((err: unknown) => {
      if (err instanceof CatalogUnavailable) return 'unavailable' as const;
      throw err;
    }),
    getPaymentsConfig(),
  ]);
  if (course === null) notFound();

  return (
    <section className="mx-auto max-w-2xl px-4 py-8 md:px-6 md:py-12">
      <Link href={`/courses/${slug}`} className="text-body-sm text-text-secondary hover:text-primary">
        {t('← Back to the course')}
      </Link>
      <h1 className="mt-2 font-display text-h1">{t('Give this course')}</h1>
      {course === 'unavailable' ? (
        <p className="mt-6 text-body text-text-secondary">{t('We couldn’t load the course just now. Please try again in a moment.')}</p>
      ) : (
        <>
          <p className="mt-2 text-body-lg">{course.title}</p>
          {course.priceMinor <= 0 ? (
            <p className="mt-6 text-body text-text-secondary">{t('This course is free, so there is nothing to give: share its page instead.')}</p>
          ) : !payments?.gateway ? (
            <p className="mt-6 text-body text-text-secondary">{t('Payments are not available right now. Please try again later.')}</p>
          ) : (
            <>
              <div className="mt-3">
                <CoursePrice priceMinor={course.priceMinor} currency={course.currency} sale={course.sale} size="page" />
              </div>
              <GiftForm slug={slug} priceMinor={course.sale?.priceMinor ?? course.priceMinor} currency={course.currency} testMode={payments.gateway === 'SANDBOX'} />
            </>
          )}
        </>
      )}
    </section>
  );
}
