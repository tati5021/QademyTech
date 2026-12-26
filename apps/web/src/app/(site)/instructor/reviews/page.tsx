import Link from 'next/link';
import { redirect } from 'next/navigation';
import { InstructorReviewsList } from '@/components/instructor/reviews-list';
import { getSessionUser } from '@/lib/session';
import { getInstructorReviews } from '@/lib/studio';
import { getT } from '@/lib/i18n';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Reviews') };
}

/** Instructor › Reviews (FR-INS-014): the reviews of your courses, to reply to publicly. */
export default async function InstructorReviewsPage({ searchParams }: { searchParams: Promise<{ course?: string | string[] }> }) {
  const t = await getT();
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/instructor/reviews');
  if (!user.canTeach) redirect('/instructor/apply');
  const asked = (await searchParams).course;
  const course = typeof asked === 'string' && asked ? asked : undefined;
  const data = await getInstructorReviews(course);

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/instructor" className="text-body-sm text-primary hover:underline">
        {t('← My courses')}
      </Link>
      <h1 className="mt-2 font-display text-h1">{t('Reviews')}</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        {t('What learners say about your published courses, those you haven’t replied to first. Your reply shows under the review on the course page, with your name, and the learner is told of it. Keep it polite and helpful: thank them, answer their point, or say what you changed.')}
      </p>
      {data === null ? (
        <p className="mt-8 text-body text-text-secondary">{t('We couldn’t load your reviews just now. Please try again in a moment.')}</p>
      ) : (
        <InstructorReviewsList key={course ?? 'all'} initial={data} course={course ?? null} />
      )}
    </section>
  );
}
