import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PATH_LIMITS } from '@qademy/shared';
import { LearningPathsEditor } from '@/components/admin/learning-paths';
import { getSessionUser } from '@/lib/session';
import { getLearningPathBoard } from '@/lib/studio';

export const metadata = { title: 'Edit learning paths' };

/** Admin › Learning paths (FR-CRT-004): courses grouped in order, that award one combined certificate. */
export default async function AdminLearningPathsPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/learning-paths');
  if (!user.canReview) redirect('/admin');
  const board = await getLearningPathBoard();

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">Learning paths</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        Group {PATH_LIMITS.minCourses} to {PATH_LIMITS.maxCourses} courses into a path. Everyone who completes all of them gets one combined certificate, as well as the courses’ own. People who had already completed them get it when they next open My learning
        or the path.
      </p>
      {board === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load the learning paths just now. Please try again in a moment.</p>
      ) : (
        <LearningPathsEditor initial={board} />
      )}
    </section>
  );
}
