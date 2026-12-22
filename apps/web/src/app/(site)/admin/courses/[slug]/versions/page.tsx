import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { CourseVersionsView } from '@/components/builder/course-versions';
import { getSessionUser } from '@/lib/session';
import { compareCourseVersions, getCourseVersions } from '@/lib/studio';

export const metadata = { title: 'Course versions' };

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ from?: string; to?: string }> };

/** Admin › Courses › Versions (FR-INS-009): a course's published versions and what changed, for reviewers. */
export default async function AdminVersionsPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { from, to } = await searchParams;
  const base = `/admin/courses/${encodeURIComponent(slug)}/versions`;
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(base)}`);
  if (!user.canReview) redirect('/admin');
  const [data, compared] = await Promise.all([getCourseVersions(slug), compareCourseVersions(slug, from, to)]);
  if (!data) notFound();
  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin/courses" className="text-body-sm text-text-secondary hover:text-primary">
        ← Courses and instructors
      </Link>
      <h1 className="mt-2 font-display text-h1">Versions of {data.course.title}</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        Each approved change to the course, newest first, and any change waiting for review. Compare two to see what changed before you approve the next one.
      </p>
      <CourseVersionsView data={data} comparison={compared.comparison} problem={compared.problem} base={base} timeZone={user.timeZone} />
    </section>
  );
}
