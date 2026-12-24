import Link from 'next/link';
import { recommendationText, type Recommendations } from '@qademy/shared';
import { CourseCarousel } from './course-carousel';

/** "Recommended for you" (FR-DSC-008): a row of suggested courses, each with why it is there. Nothing to suggest, no row. */
export function RecommendedCourses({ data, className = '' }: { data: Recommendations | null; className?: string }) {
  if (!data?.courses.length) return null;
  const notes = Object.fromEntries(data.courses.map((c) => [c.slug, recommendationText(c.reason)]));
  return (
    <section className={className} aria-labelledby="recommended-heading">
      <h2 id="recommended-heading" className="font-display text-h2">
        Recommended for you
      </h2>
      <p className="mt-1 mb-6 text-body-sm text-text-secondary">
        From your interests and the courses you take or saved.{' '}
        <Link href="/account#profile" className="text-primary underline underline-offset-2 hover:text-primary-hover">
          {data.hasInterests ? 'Change your interests' : 'Add your interests'}
        </Link>
      </p>
      <CourseCarousel courses={data.courses} label="Recommended for you" notes={notes} />
    </section>
  );
}
