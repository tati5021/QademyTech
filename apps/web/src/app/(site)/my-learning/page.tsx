import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { MyCourse } from '@qademy/shared';
import { AchievementsSummary } from '@/components/achievements/achievements-summary';
import { CourseImage } from '@/components/catalog/course-image';
import { ArchiveButton, ArchiveNotice } from '@/components/learning/archive-button';
import { RecommendedCourses } from '@/components/home/recommended-courses';
import { ProgressBar } from '@/components/learning/course-actions';
import { WeeklyGoal } from '@/components/learning/weekly-goal';
import { MyCareer } from '@/components/careers/my-career';
import { MyPaths } from '@/components/paths/my-paths';
import { UpcomingLiveClasses } from '@/components/live/upcoming-live-classes';
import { MyStudyGroups } from '@/components/study-groups/my-study-groups';
import { formatMonth } from '@/lib/catalog';
import { getMyCareerTracks, getMySkillTests } from '@/lib/careers';
import { getAchievements, getArchivedCount, getLearningGoal, getMyCourses, getMyPaths, getMyLiveClasses, getMyStudyGroups, getRecommendations } from '@/lib/learning';
import { getSessionUser } from '@/lib/session';
import { getT } from '@/lib/i18n';
import { rich } from '@/lib/rich';
import { dated } from '@/lib/counts';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('My learning') };
}

const tab = 'inline-flex h-11 items-center border-b-2 px-1 text-label';

/**
 * The learner's enrolled courses with progress, and Continue to the last page they were on (FR-DSH-001, FR-DSH-002);
 * under Archived, the courses they archived to tidy the list, to move back (FR-DSH-005). Above the list, their weekly
 * goal (FR-DSH-004) and achievements (FR-COM-005), once they have a course; below it, their study groups (FR-COM-004), learning paths (FR-CRT-004) and courses recommended
 * to them (FR-DSC-008).
 */
export default async function MyLearningPage({ searchParams }: { searchParams: Promise<{ view?: string | string[] }> }) {
  const t = await getT();
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/my-learning');
  const archived = (await searchParams).view === 'archived';
  const [courses, count, goal, recommended, achievements, paths, groups, live, tracks, tests] = await Promise.all([
    getMyCourses(archived),
    getArchivedCount(),
    archived ? null : getLearningGoal(),
    archived ? null : getRecommendations(),
    archived ? null : getAchievements(),
    archived ? null : getMyPaths(),
    archived ? null : getMyStudyGroups(),
    archived ? null : getMyLiveClasses(),
    archived ? null : getMyCareerTracks(),
    archived ? null : getMySkillTests(),
  ]);
  const archivedCount = count?.archivedCount ?? 0;
  // "Welcome back" only once there is something to come back to: a new account has no courses yet.
  const greeting = courses?.length || archivedCount ? 'Welcome back' : 'Welcome';

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h1">{t('My learning')}</h1>
      <p className="mt-2 text-body-lg text-text-secondary">
        {t(greeting)}, {user.name.split(' ')[0]}.
      </p>

      {goal && (goal.daysPerWeek !== null || !!courses?.length) && <WeeklyGoal initial={goal} timeZone={user.timeZone} />}
      {achievements && !!courses?.length && <AchievementsSummary data={achievements} />}

      {(archived || archivedCount > 0) && (
        <nav aria-label={t('My learning')} className="mt-6 flex gap-6 border-b border-border">
          <Link href="/my-learning" aria-current={archived ? undefined : 'page'} className={`${tab} ${archived ? 'border-transparent text-text-secondary hover:text-text' : 'border-text text-text'}`}>
            {t('Courses')}
          </Link>
          <Link href="/my-learning?view=archived" aria-current={archived ? 'page' : undefined} className={`${tab} ${archived ? 'border-text text-text' : 'border-transparent text-text-secondary hover:text-text'}`}>
            {t('Archived ({archivedCount})', { archivedCount: archivedCount.toLocaleString('en-IN') })}
          </Link>
        </nav>
      )}
      <ArchiveNotice />

      {courses === null ? (
        <p className="mt-8 text-body text-text-secondary">{t('We couldn’t load your courses just now. Please try again in a moment.')}</p>
      ) : archived && courses.length === 0 ? (
        <p className="mt-8 text-body text-text-secondary">{t('No archived courses. Archive a course from its card to take it out of your list; it keeps its progress and certificate.')}</p>
      ) : courses.length === 0 && archivedCount > 0 ? (
        <p className="mt-8 text-body text-text-secondary">
          {rich(t, 'All your courses are archived. {link}, or {link2}.', { link: <Link href="/my-learning?view=archived" className="font-semibold text-primary underline underline-offset-2">
            {t('See them under Archived')}
          </Link>, link2: <Link href="/courses" className="font-semibold text-primary underline underline-offset-2">
            {t('browse courses')}
          </Link> })}
        </p>
      ) : courses.length === 0 ? (
        <div className="mt-8 rounded-xl border border-border bg-bg-subtle p-8 text-center">
          <p className="font-display text-h4">{t('You haven’t started a course yet')}</p>
          <p className="mt-2 text-body text-text-secondary">{t('Courses you enrol in will show up here, with a button to continue where you left off.')}</p>
          <Link href="/courses" className="mt-5 inline-flex h-11 items-center rounded-md bg-primary px-6 text-button text-on-primary hover:bg-primary-hover">
            {t('Browse courses')}
          </Link>
          {recommended && !recommended.hasInterests && (
            <p className="mt-4 text-body-sm text-text-secondary">
              {rich(t, 'Or {link} and we’ll suggest some.', { link: <Link href="/account#profile" className="text-primary underline underline-offset-2 hover:text-primary-hover">
                {t('tell us your interests')}
              </Link> })}
            </p>
          )}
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

      {live && <UpcomingLiveClasses classes={live} timeZone={user.timeZone} showCourse className="mt-12" />}
      {groups && <MyStudyGroups groups={groups} />}
      {paths && <MyPaths data={paths} />}
      <MyCareer tracks={tracks ?? []} tests={tests ?? []} />
      <RecommendedCourses data={recommended} className="mt-12" />
    </section>
  );
}

async function EnrolledCourseCard({ course }: { course: MyCourse }) {
  const t = await getT();
  const started = course.pagesCompleted > 0;
  const href = `/learn/${course.slug}${course.resumePageId ? `?page=${encodeURIComponent(course.resumePageId)}` : ''}`;
  return (
    <article className="flex h-full flex-col gap-3 rounded-lg border border-border p-3">
      <Link href={href} className="aspect-video overflow-hidden rounded-md" tabIndex={-1} aria-hidden="true">
        <CourseImage sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw" thumbnailUrl={course.thumbnailUrl} subcategory={course.category?.slug} />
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
        {!course.published && course.access === 'own' && <p className="text-caption text-text-secondary">{t('No longer in the catalog. It stays yours to finish.')}</p>}
        {course.access === 'subscription' && <p className="text-caption text-text-secondary">{t('Open through your subscription.')}</p>}
        {course.access === 'ended' && <p className="text-caption text-text-secondary">{t('Closed because your subscription ended. Your progress is kept.')}</p>}
        {course.completedAt ? (
          <p className="flex flex-wrap items-center gap-x-2 text-caption">
            <span className="font-semibold text-success-600">{t('Completed {when}', { when: dated(t, formatMonth(course.completedAt)) ?? '' })}</span>
            {course.certificateCode && (
              <>
                <Link href={`/certificates/${course.certificateCode}`} className="font-semibold text-primary hover:underline">
                  {t('View certificate')}
                </Link>
                <Link href={`/certificates/${course.certificateCode}#share`} className="font-semibold text-primary hover:underline">
                  {t('Share on LinkedIn')}
                </Link>
              </>
            )}
          </p>
        ) : (
          <>
            <ProgressBar pct={course.progressPct} label={false} />
            <p className="text-caption text-text-secondary">
              {t('{progressPct}% complete · {pagesCompleted} of {pagesTotal} pages', { progressPct: course.progressPct, pagesCompleted: course.pagesCompleted, pagesTotal: course.pagesTotal })}
            </p>
            {started && course.quizzesToPass > 0 && (
              <p className="text-caption text-text-secondary">
                {course.quizzesToPass === 1
                  ? t('Pass the 1 quiz or test still open to complete the course and get your certificate.')
                  : t('Pass the {quizzesToPass} quizzes and tests still open to complete the course and get your certificate.', { quizzesToPass: course.quizzesToPass })}
              </p>
            )}
            {started && course.labsToSolve > 0 && (
              <p className="text-caption text-text-secondary">
                {course.labsToSolve === 1 ? t('Pass the checks of the 1 lab still open.') : t('Pass the checks of the {labsToSolve} labs still open.', { labsToSolve: course.labsToSolve })}
              </p>
            )}
            {started && course.videosToWatch > 0 && (
              <p className="text-caption text-text-secondary">
                {course.videosToWatch === 1
                  ? t('Watch the 1 video still open, or mark its page complete.')
                  : t('Watch the {videosToWatch} videos still open, or mark their pages complete.', { videosToWatch: course.videosToWatch })}
              </p>
            )}
          </>
        )}
        {started && course.resumePageTitle && !course.completedAt && (
          <p className="line-clamp-1 text-caption text-text-secondary">{t('Last page: {resumePageTitle}', { resumePageTitle: course.resumePageTitle })}</p>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-2">
          <Link
            href={course.access === 'ended' ? '/subscribe' : href}
            className="inline-flex h-10 flex-1 items-center justify-center rounded-md bg-primary px-4 text-button text-on-primary hover:bg-primary-hover"
          >
            {course.access === 'ended' ? t('Subscribe again') : course.completedAt ? t('Review') : started ? t('Continue') : t('Start')}
          </Link>
          <ArchiveButton slug={course.slug} title={course.title} archived={!!course.archivedAt} />
        </div>
      </div>
    </article>
  );
}
