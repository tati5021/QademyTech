import Link from 'next/link';
import { RECOMMENDATION_TEXT, type Recommendations } from '@qademy/shared';
import { getT } from '@/lib/i18n';
import { CourseCarousel } from './course-carousel';

/** "Recommended for you" (FR-DSC-008): a row of suggested courses, each with why it is there. Nothing to suggest, no row. */
export async function RecommendedCourses({ data, className = '' }: { data: Recommendations | null; className?: string }) {
  if (!data?.courses.length) return null;
  const t = await getT();
  const notes = Object.fromEntries(data.courses.map((c) => [c.slug, t(RECOMMENDATION_TEXT[c.reason.kind], { name: t(c.reason.name) })]));
  return (
    <section className={className} aria-labelledby="recommended-heading">
      <h2 id="recommended-heading" className="font-display text-h2">
        {t('Recommended for you')}
      </h2>
      <p className="mt-1 mb-6 text-body-sm text-text-secondary">
        {t('From your interests and the courses you take or saved.')}{' '}
        <Link href="/account#profile" className="text-primary underline underline-offset-2 hover:text-primary-hover">
          {data.hasInterests ? t('Change your interests') : t('Add your interests')}
        </Link>
      </p>
      <CourseCarousel courses={data.courses} label={t('Recommended for you')} notes={notes} />
    </section>
  );
}
