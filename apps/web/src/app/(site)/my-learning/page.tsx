import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { MyCourse } from '@qademy/shared';
import { CourseImage } from '@/components/catalog/course-image';
import { ProgressBar } from '@/components/learning/course-actions';
import { formatMonth } from '@/lib/catalog';
import { getMyCourses } from '@/lib/learning';
import { getSessionUser } from '@/lib/session';

export const metadata = { title: 'My learning' };

/** The learner's enrolled courses with progress, and Continue to the last page they were on (FR-DSH-001, FR-DSH-002). */
export default async function MyLearningPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/my-learning');
  const courses = await getMyCourses();
  // "Welcome back" only once there is something to come back to: a new account has no courses yet.
  const greeting = courses?.length ? 'Welcome back' : 'Welcome';

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h1">My learning</h1>
      <p className="mt-2 text-body-lg text-text-secondary">
        {greeting}, {user.name.split(' ')[0]}.
      </p>

      {courses === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load your courses just now. Please try again in a moment.</p>
      ) : courses.length === 0 ? (
        <div className="mt-8 rounded-xl border border-border bg-bg-subtle p-8 text-center">
          <p className="font-display text-h4">You haven&apos;t started a course yet</p>
          <p className="mt-2 text-body text-text-secondary">Courses you enrol in will show up here, with a button to continue where you left off.</p>
          <Link href="/courses" className="mt-5 inline-flex h-11 items-center rounded-md bg-primary px-6 text-button text-on-primary hover:bg-primary-hover">
            Browse courses
          </Link>
        </div>
      ) : (
        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => (
            <li key={c.slug}>
              <EnrolledCourseCard course={c} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function EnrolledCourseCard({ course }: { course: MyCourse }) {
  const started = course.pagesCompleted > 0;
  const href = `/learn/${course.slug}${course.resumePageId ? `?page=${encodeURIComponent(course.resumePageId)}` : ''}`;
  return (
    <article className="flex h-full flex-col gap-3 rounded-lg border border-border p-3">
      <Link href={href} className="aspect-video overflow-hidden rounded-md" tabIndex={-1} aria-hidden="true">
        <CourseImage thumbnailUrl={course.thumbnailUrl} subcategory={course.category?.slug} />
      </Link>
      <div className="flex flex-1 flex-col gap-2">
        <h2 className="font-display text-card-title">
          {course.published ? (
            <Link href={`/courses/${course.slug}`} className="hover:underline hover:underline-offset-3">
              {course.title}
            </Link>
          ) : (
            course.title
          )}
        </h2>
        {!course.published && <p className="text-caption text-text-secondary">No longer in the catalog. It stays yours to finish.</p>}
        {course.completedAt ? (
          <p className="flex flex-wrap items-center gap-x-2 text-caption">
            <span className="font-semibold text-success-600">Completed {formatMonth(course.completedAt)}</span>
            {course.certificateCode && (
              <Link href={`/certificates/${course.certificateCode}`} className="font-semibold text-primary hover:underline">
                View certificate
              </Link>
            )}
          </p>
        ) : (
          <>
            <ProgressBar pct={course.progressPct} label={false} />
            <p className="text-caption text-text-secondary">
              {course.progressPct}% complete · {course.pagesCompleted} of {course.pagesTotal} pages
            </p>
            {started && course.quizzesToPass > 0 && (
              <p className="text-caption text-text-secondary">
                {course.quizzesToPass === 1
                  ? 'Pass the 1 quiz or test still open to complete the course and get your certificate.'
                  : `Pass the ${course.quizzesToPass} quizzes and tests still open to complete the course and get your certificate.`}
              </p>
            )}
            {started && course.videosToWatch > 0 && (
              <p className="text-caption text-text-secondary">
                {course.videosToWatch === 1
                  ? 'Watch the 1 video still open, or mark its page complete.'
                  : `Watch the ${course.videosToWatch} videos still open, or mark their pages complete.`}
              </p>
            )}
          </>
        )}
        {started && course.resumePageTitle && !course.completedAt && (
          <p className="line-clamp-1 text-caption text-text-secondary">Last page: {course.resumePageTitle}</p>
        )}
        <Link href={href} className="mt-auto inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-button text-on-primary hover:bg-primary-hover">
          {course.completedAt ? 'Review' : started ? 'Continue' : 'Start'}
        </Link>
      </div>
    </article>
  );
}
