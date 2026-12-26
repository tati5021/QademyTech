import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AnnouncementsManager } from '@/components/instructor/announcements-manager';
import { getSessionUser } from '@/lib/session';
import { getAnnouncementCourses, getInstructorAnnouncements } from '@/lib/studio';
import { getT } from '@/lib/i18n';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Announcements') };
}

/** Instructor › Announcements (FR-INS-015): announce something to every learner of one of your courses. */
export default async function AnnouncementsPage({ searchParams }: { searchParams: Promise<{ course?: string | string[] }> }) {
  const t = await getT();
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/instructor/announcements');
  if (!user.canTeach) redirect('/instructor/apply');
  const courses = await getAnnouncementCourses();
  const asked = (await searchParams).course;
  const slug = (typeof asked === 'string' && courses?.some((c) => c.slug === asked) ? asked : courses?.[0]?.slug) ?? null;
  const current = slug ? await getInstructorAnnouncements(slug) : null;

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/instructor" className="text-body-sm text-primary hover:underline">
        {t('← My courses')}
      </Link>
      <h1 className="mt-2 font-display text-h1">{t('Announcements')}</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        {t('Tell every learner enrolled in a course about something new: a page you added, a live session, a change. They get it on Qademy and by email, unless they turned course announcements off, and can read it on the course page. Up to 3 announcements per course in any 7 days.')}
      </p>
      {courses === null ? (
        <p className="mt-8 text-body text-text-secondary">{t('We couldn’t load your courses just now. Please try again in a moment.')}</p>
      ) : courses.length === 0 ? (
        <p className="mt-8 text-body text-text-secondary">
          {t('Once one of your courses is published, you can send announcements to its learners here.')}
        </p>
      ) : (
        <AnnouncementsManager key={slug} courses={courses} initial={current} />
      )}
    </section>
  );
}
