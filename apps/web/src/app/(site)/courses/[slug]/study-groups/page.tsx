import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { StudyGroupsList } from '@/components/study-groups/study-groups-list';
import { getCourseState, getStudyGroups } from '@/lib/learning';
import { getSessionUser } from '@/lib/session';
import { getT } from '@/lib/i18n';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Study groups'), robots: { index: false } };
}

/** The study groups of a course (FR-COM-004), for learners enrolled in it, its instructor and course reviewers. */
export default async function StudyGroupsPage({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getT();
  const { slug } = await params;
  if (!(await getSessionUser())) redirect(`/login?next=${encodeURIComponent(`/courses/${slug}/study-groups`)}`);
  const list = await getStudyGroups(slug);
  if (!list) {
    const state = await getCourseState(slug);
    if (state && !state.published) notFound();
    return (
      <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
        <h1 className="font-display text-h1">{t('Study groups')}</h1>
        <p className="mt-3 max-w-3xl text-body-lg text-text-secondary">
          {state && !state.enrolled ? t('Study groups are for people learning this course. Enrol in it to start one or join one.') : t('We couldn’t load the study groups just now. Please try again in a moment.')}
        </p>
        <Link href={`/courses/${encodeURIComponent(slug)}`} className="mt-5 inline-block font-semibold text-primary underline underline-offset-3">
          {t('Go to the course')}
        </Link>
      </section>
    );
  }
  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href={`/courses/${list.course.slug}`} className="text-body-sm text-text-secondary hover:text-primary">
        ← {list.course.title}
      </Link>
      <h1 className="mt-2 font-display text-h1">{t('Study groups')}</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        {t('Learn {title} with a few other people: write to each other, see how everyone is getting on, and keep to a plan if you like.', { title: list.course.title })}
      </p>
      <StudyGroupsList initial={list} />
    </section>
  );
}
