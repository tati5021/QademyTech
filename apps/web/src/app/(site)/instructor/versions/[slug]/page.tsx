import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { CourseVersionsView } from '@/components/builder/course-versions';
import { getSessionUser } from '@/lib/session';
import { compareCourseVersions, getCourseVersions } from '@/lib/studio';
import { getT } from '@/lib/i18n';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Course versions') };
}

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ from?: string; to?: string }> };

/** Instructor › My courses › Versions (FR-INS-009): every published version of a course, and what changed. */
export default async function InstructorVersionsPage({ params, searchParams }: Props) {
  const t = await getT();
  const { slug } = await params;
  const { from, to } = await searchParams;
  const base = `/instructor/versions/${encodeURIComponent(slug)}`;
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(base)}`);
  const [data, compared] = await Promise.all([getCourseVersions(slug), compareCourseVersions(slug, from, to)]);
  if (!data) notFound();
  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/instructor" className="text-body-sm text-text-secondary hover:text-primary">
        {t('← My courses')}
      </Link>
      <h1 className="mt-2 font-display text-h1">{t('Versions of {title}', { title: data.course.title })}</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        {t('Every change to a published course is reviewed before learners see it, and each approved change is kept here. Compare any two to see what changed: the course details and price, and the modules, lessons and pages.')}
      </p>
      <CourseVersionsView data={data} comparison={compared.comparison} problem={compared.problem} base={base} timeZone={user.timeZone} />
    </section>
  );
}
