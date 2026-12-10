import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EditPublishedButton, NewCourseForm } from '@/components/builder/course-list-actions';
import { formatDate, StatusBadge } from '@/components/builder/ui';
import { getSessionUser } from '@/lib/session';
import { getMyDrafts } from '@/lib/studio';

export const metadata = { title: 'Instructor dashboard' };

/**
 * The instructor's courses (FR-INS): drafts, courses in review, courses sent back with notes, and published ones.
 * A course is built in the course builder and submitted whole; a moderator publishes it into its category.
 */
export default async function InstructorPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/instructor');

  if (!user.canTeach) {
    return (
      <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
        <h1 className="font-display text-h1">Teach on Qademy</h1>
        <p className="mt-3 max-w-2xl text-body-lg text-text-secondary">
          Instructors build courses in Qademy’s course builder: reading pages, code pages with a live editor, labs and quizzes. Every course is
          reviewed before it is published.
        </p>
        <p className="mt-4 max-w-2xl text-body text-text-secondary">Your account is not an instructor account yet. Ask the Qademy team to make it one.</p>
      </section>
    );
  }

  const drafts = await getMyDrafts();
  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-h1">My courses</h1>
          <p className="mt-2 text-body-lg text-text-secondary">Build a course, preview it in the player, and submit it for review when it is ready.</p>
        </div>
        <div className="md:w-[28rem]">
          <NewCourseForm />
        </div>
      </div>

      {drafts === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load your courses just now. Please try again in a moment.</p>
      ) : drafts.length === 0 ? (
        <div className="mt-8 rounded-xl border border-border bg-bg-subtle p-8 text-center">
          <p className="font-display text-h4">No courses yet</p>
          <p className="mt-2 text-body text-text-secondary">Give your first course a title above to open the course builder.</p>
        </div>
      ) : (
        <ul className="mt-8 divide-y divide-border rounded-lg border border-border">
          {drafts.map((d) => (
            <li key={d.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/instructor/courses/${d.id}`} className="font-display text-card-title hover:text-primary hover:underline">
                    {d.title}
                  </Link>
                  <StatusBadge status={d.status} isUpdate={d.isUpdate} />
                </div>
                <p className="mt-1 text-caption text-text-secondary">
                  {d.pageCount} page{d.pageCount === 1 ? '' : 's'}
                  {d.category && ` · ${d.category.parent ? `${d.category.parent} › ` : ''}${d.category.name}`}
                  {' · '}
                  {d.status === 'IN_REVIEW'
                    ? `submitted ${formatDate(d.submittedAt)}`
                    : d.status === 'APPROVED'
                      ? `published ${formatDate(d.reviewedAt)}`
                      : d.status === 'REJECTED'
                        ? `sent back ${formatDate(d.reviewedAt)}`
                        : `changed ${formatDate(d.updatedAt)}`}
                </p>
                {d.status === 'REJECTED' && d.reviewNote && <p className="mt-1 line-clamp-2 text-body-sm text-danger-600">“{d.reviewNote}”</p>}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {d.courseSlug && (
                  <Link href={`/courses/${d.courseSlug}`} className="text-body-sm text-primary hover:underline">
                    View in catalog
                  </Link>
                )}
                {d.status === 'APPROVED' && d.courseSlug ? (
                  <EditPublishedButton slug={d.courseSlug} />
                ) : (
                  <Link href={`/instructor/courses/${d.id}`} className="inline-flex h-8 items-center rounded-md border border-border-strong px-3 text-body-sm font-semibold hover:bg-bg-muted">
                    {d.status === 'IN_REVIEW' ? 'Open' : 'Continue'}
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
