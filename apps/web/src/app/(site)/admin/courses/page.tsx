import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CourseAssignments } from '@/components/review/course-assignments';
import { getSessionUser } from '@/lib/session';
import { getAdminCourses, getInstructors } from '@/lib/studio';

export const metadata = { title: 'Courses and instructors' };

/**
 * Who teaches each course (FR-ADM). The courses imported from lesson packages start out with the Qademy team account;
 * assigning one to an instructor lets them change it in the course builder (changes are reviewed as usual).
 * Reviewers also edit a course directly, unpublish, publish again and delete courses here.
 */
export default async function AdminCoursesPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/courses');
  if (!user.canReview) redirect('/admin');
  const [courses, instructors] = await Promise.all([getAdminCourses(), getInstructors()]);

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">Courses and instructors</h1>
      <p className="mt-2 max-w-3xl text-body-lg text-text-secondary">
        Choose who teaches each course. That instructor sees the course in <b>My courses</b> and can change it in the course builder; their changes
        come back here for review before learners see them.
      </p>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        <b>Edit</b> opens a course in the course builder for you, without its instructor. You publish your changes yourself, and the instructor
        keeps the course and is told what you changed.
      </p>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        <b>Unpublish</b> takes a course out of the catalog and sends it back to its instructor with your reason: nobody new can enrol in it
        or buy it, learners already enrolled keep it, and it is back in the catalog once you approve the instructor’s change.{' '}
        <b>Publish again</b> puts it back without waiting. Only an unpublished course that nobody ever enrolled in or bought can be <b>deleted</b>.
      </p>
      {courses === null || instructors === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load the courses just now. Please try again in a moment.</p>
      ) : (
        <CourseAssignments userId={user.id} initialCourses={courses} instructors={instructors} />
      )}
    </section>
  );
}
