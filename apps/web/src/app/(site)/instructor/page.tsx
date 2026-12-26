import { count, dated } from '@/lib/counts';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EditPublishedButton, NewCourseForm } from '@/components/builder/course-list-actions';
import type { DraftSummary, TaughtCourse } from '@qademy/shared';
import { formatDate, StatusBadge } from '@/components/builder/ui';
import { CollapsibleGroup, GroupsNav } from '@/components/collapsible-groups';
import { getSessionUser } from '@/lib/session';
import { getInstructorStatus, getMyDrafts, getTaughtCourses } from '@/lib/studio';
import { getT } from '@/lib/i18n';
import { rich } from '@/lib/rich';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Instructor dashboard') };
}

/**
 * The instructor's courses (FR-INS), always in this order: courses being built, courses waiting for the moderator,
 * courses the moderator sent back (waiting for this instructor), and published courses. Each group opens and closes.
 * A course is built in the course builder and submitted whole; a moderator publishes it into its category.
 */
export default async function InstructorPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const t = await getT();
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/instructor');

  if (!user.canTeach) {
    return (
      <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
        <h1 className="font-display text-h1">{t('Teach on Qademy')}</h1>
        <p className="mt-3 max-w-2xl text-body-lg text-text-secondary">
          {t('Instructors build courses in Qademy’s course builder: reading pages, code pages with a live editor, labs and quizzes. Every course is reviewed before it is published.')}
        </p>
        <div className="mt-8 max-w-2xl rounded-xl border border-border bg-bg-subtle p-6">
          <h2 className="font-display text-h4">{t('Become an instructor')}</h2>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-body text-text-secondary">
            <li>{t('Accept the Instructor Terms.')}</li>
            <li>{t('Tell us where to send your earnings: an Indian bank account or a UPI ID.')}</li>
            <li>{t('Start building your first course straight away.')}</li>
          </ol>
          <div className="mt-5 flex flex-wrap items-center gap-4">
            <Link href="/instructor/apply" className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-body-sm font-semibold text-on-primary hover:bg-primary-hover">
              {t('Apply to teach')}
            </Link>
            <Link href="/instructor/terms" className="text-body-sm text-primary hover:underline">
              {t('Read the Instructor Terms')}
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const [drafts, taught, status, { welcome }] = await Promise.all([getMyDrafts(), getTaughtCourses(), getInstructorStatus(), searchParams]);
  // Instructors made by an admin, or whose terms changed, are asked for the terms and payout details.
  const payoutMissing = status !== null && (!status.profile?.payoutLabel || !status.profile.termsCurrent);
  const all = drafts ?? [];
  // Sent back: still REJECTED, or already being changed again (a draft that keeps the moderator's note).
  const sentBack = (d: DraftSummary) => d.status === 'REJECTED' || (d.status === 'DRAFT' && !!d.reviewNote && !!d.reviewedAt);
  const building = all.filter((d) => d.status === 'DRAFT' && !sentBack(d));
  const inReview = all.filter((d) => d.status === 'IN_REVIEW');
  const waitingForMe = all.filter(sentBack);
  // Published: every course this instructor teaches (built here or assigned), with when it was last approved. Unpublished
  // ones stay here, marked, so the instructor can always open them in the builder again.
  const approvedAt = new Map(all.filter((d) => d.status === 'APPROVED' && d.courseSlug).map((d) => [d.courseSlug!, d.reviewedAt]));
  const published = (taught ?? []).filter((c) => c.status === 'PUBLISHED' || c.status === 'UNPUBLISHED');
  const empty = drafts !== null && all.length === 0 && published.length === 0;

  const groups = [
    { key: 'building', title: 'Building under progress', count: building.length },
    { key: 'awaiting-moderator', title: 'Awaiting moderator’s response', count: inReview.length },
    { key: 'waiting-for-me', title: 'Moderator waiting for my response', count: waitingForMe.length },
    { key: 'published', title: 'Published', count: published.length },
  ];
  const lists = {
    building: <DraftRows timeZone={user.timeZone} drafts={building} empty={t('No course in progress. Give a new course a title above, or edit a published one.')} />,
    'awaiting-moderator': <DraftRows timeZone={user.timeZone} drafts={inReview} empty={t('Nothing waiting for a moderator. Submitted courses appear here.')} />,
    'waiting-for-me': <DraftRows timeZone={user.timeZone} drafts={waitingForMe} empty={t('Nothing sent back to you.')} />,
    published: <PublishedRows timeZone={user.timeZone} courses={published} approvedAt={approvedAt} />,
  } as const;

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-h1">{t('My courses')}</h1>
          <p className="mt-2 text-body-lg text-text-secondary">{t('Build a course, preview it in the player, and submit it for review when it is ready.')}</p>
          <span className="mt-2 flex flex-wrap gap-x-4 text-body-sm">
            <Link href="/instructor/dashboard" className="text-primary hover:underline">
              {t('Dashboard')}
            </Link>
            <Link href="/instructor/analytics" className="text-primary hover:underline">
              {t('Analytics')}
            </Link>
            <Link href="/instructor/submissions" className="text-primary hover:underline">
              {t('Assignments to grade')}
            </Link>
            <Link href="/instructor/exams" className="text-primary hover:underline">
              {t('Exams to review')}
            </Link>
            <Link href="/instructor/questions" className="text-primary hover:underline">
              {t('Questions to answer')}
            </Link>
            <Link href="/instructor/reviews" className="text-primary hover:underline">
              {t('Reviews')}
            </Link>
            <Link href="/instructor/announcements" className="text-primary hover:underline">
              {t('Announcements')}
            </Link>
            <Link href="/instructor/live" className="text-primary hover:underline">
              {t('Live classes')}
            </Link>
            <Link href="/instructor/coupons" className="text-primary hover:underline">
              {t('Coupons')}
            </Link>
            <Link href="/instructor/programs" className="text-primary hover:underline">
              {t('Subscriptions and sales')}
            </Link>
            <Link href="/instructor/earnings" className="text-primary hover:underline">
              {t('Earnings')}
            </Link>
            <Link href="/instructor/payout" className="text-primary hover:underline">
              {t('Payout details')}
            </Link>
            <Link href="/instructor/verification" className="text-primary hover:underline">
              {t('Identity and tax details')}
            </Link>
          </span>
        </div>
        <div className="md:w-[28rem]">
          <NewCourseForm />
        </div>
      </div>

      {welcome && (
        <p role="status" className="mt-6 rounded-lg bg-success-50 px-4 py-3 text-body-sm text-success-600">
          {t('Welcome to teaching on Qademy. Give your first course a title to open the course builder.')}
        </p>
      )}
      {payoutMissing && (
        <div role="status" className="mt-6 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-body-sm text-amber-900">
          {status?.profile?.payoutLabel ? t('The Instructor Terms have changed.') : t('Accept the Instructor Terms and add your payout details, so Qademy can pay you.')}{' '}
          <Link href="/instructor/payout" className="font-semibold underline">
            {status?.profile?.payoutLabel ? t('Read and accept them') : t('Add payout details')}
          </Link>
        </div>
      )}

      {!payoutMissing && status?.profile && status.profile.verification !== 'VERIFIED' && status.profile.verification !== 'IN_REVIEW' && (
        <div role="status" className="mt-6 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-body-sm text-amber-900">
          {status.profile.verification === 'REJECTED'
            ? t('Your identity and tax details were sent back.')
            : t('Before your first payout, Qademy checks your identity and tax details.')}{' '}
          <Link href="/instructor/verification" className="font-semibold underline">
            {status.profile.verification === 'REJECTED' ? t('See why, and send them again') : t('Give your PAN details')}
          </Link>
        </div>
      )}

      {drafts === null ? (
        <p className="mt-8 text-body text-text-secondary">{t('We couldn’t load your courses just now. Please try again in a moment.')}</p>
      ) : empty ? (
        <div className="mt-8 rounded-xl border border-border bg-bg-subtle p-8 text-center">
          <p className="font-display text-h4">{t('No courses yet')}</p>
          <p className="mt-2 text-body text-text-secondary">{t('Give your first course a title above to open the course builder.')}</p>
        </div>
      ) : (
        <>
          <GroupsNav groups={groups} />
          {/* Groups with courses start open. */}
          {groups.map((g) => (
            <CollapsibleGroup key={g.key} id={g.key} title={t(g.title)} count={g.count} open={g.count > 0}>
              {lists[g.key as keyof typeof lists]}
            </CollapsibleGroup>
          ))}
        </>
      )}
    </section>
  );
}

const rowList = 'mt-3 divide-y divide-border rounded-lg border border-border';
const emptyBox = 'mt-3 rounded-lg border border-border bg-bg-subtle p-6 text-body text-text-secondary';
const categoryOf = (c: { name: string; parent: string | null } | null) => (c ? `${c.parent ? `${c.parent} › ` : ''}${c.name}` : null);

/** Courses in the builder: being built, submitted, or sent back. */
async function DraftRows({ drafts, empty, timeZone }: { drafts: DraftSummary[]; empty: string; timeZone: string }) {
  const t = await getT();
  if (drafts.length === 0) return <p className={emptyBox}>{empty}</p>;
  return (
    <ul className={rowList}>
      {drafts.map((d) => {
        const back = d.status === 'REJECTED' || (d.status === 'DRAFT' && !!d.reviewNote && !!d.reviewedAt);
        return (
          <li key={d.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/instructor/courses/${d.id}`} className="font-display text-card-title hover:text-primary hover:underline">
                  {d.title}
                </Link>
                <StatusBadge status={d.status} isUpdate={d.isUpdate} />
              </div>
              <p className="mt-1 text-caption text-text-secondary">
                {count(t, d.pageCount, '{n} page', '{n} pages')}
                {categoryOf(d.category) && ` · ${categoryOf(d.category)}`}
                {' · '}
                {d.status === 'IN_REVIEW'
                  ? `${t('submitted {when}', { when: dated(t, formatDate(d.submittedAt, timeZone)) })}${d.reviewStartedAt ? t(' · a moderator is reviewing it') : ''}`
                  : back
                    ? `${t('sent back {when}', { when: dated(t, formatDate(d.reviewedAt, timeZone)) })}${d.status === 'DRAFT' ? t(' · you changed it {when}', { when: dated(t, formatDate(d.updatedAt, timeZone)) }) : ''}`
                    : t('changed {updatedAt}', { updatedAt: formatDate(d.updatedAt, timeZone) })}
              </p>
              {d.courseUnpublished && <p className="mt-1 text-caption font-semibold text-danger-600">{t('Unpublished: out of the catalog until this change is approved.')}</p>}
              {back && d.reviewNote && <p className="mt-1 line-clamp-2 text-body-sm text-danger-600">“{d.reviewNote}”</p>}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {d.courseSlug && !d.courseUnpublished && (
                <Link href={`/courses/${d.courseSlug}`} className="text-body-sm text-primary hover:underline">
                  {t('View in catalog')}
                </Link>
              )}
              <Link href={`/instructor/courses/${d.id}`} className="inline-flex h-8 items-center rounded-md border border-border-strong px-3 text-body-sm font-semibold hover:bg-bg-muted">
                {d.status === 'IN_REVIEW' ? t('Open') : back ? t('Make changes') : t('Continue')}
              </Link>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Published courses this instructor teaches. */
async function PublishedRows({ courses, approvedAt, timeZone }: { courses: TaughtCourse[]; approvedAt: Map<string, string | null>; timeZone: string }) {
  const t = await getT();
  if (courses.length === 0) return <p className={emptyBox}>{t('No published course yet. Approved courses appear here.')}</p>;
  return (
    <ul className={rowList}>
      {courses.map((c) => (
        <li key={c.slug} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-card-title">{c.title}</span>
              {c.status === 'PUBLISHED' ? (
                <span className="rounded-full bg-success-50 px-2 py-0.5 text-caption font-semibold text-success-600">{t('Published')}</span>
              ) : (
                <span className="rounded-full bg-danger-50 px-2 py-0.5 text-caption font-semibold text-danger-600">{t('Unpublished')}</span>
              )}
            </div>
            <p className="mt-1 text-caption text-text-secondary">
              {categoryOf(c.category) ?? t('No category')}
              {approvedAt.get(c.slug) ? t(' · published {formatDate}', { formatDate: formatDate(approvedAt.get(c.slug)!, timeZone) }) : ''}
              {!c.builtHere && ' ' + t('· assigned to you, not changed in the builder yet')}
              {c.openDraft && ' ' + t('· you have changes in progress')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {c.status === 'PUBLISHED' && (
              <Link href={`/courses/${c.slug}`} className="text-body-sm text-primary hover:underline">
                {t('View in catalog')}
              </Link>
            )}
            <Link href={`/courses/${c.slug}/study-groups`} className="text-body-sm text-primary hover:underline">
              {rich(t, 'Study groups{span}', { span: <span className="sr-only">{' '}{t('for {title}', { title: c.title })}</span> })}
            </Link>
            <Link href={`/instructor/study-aids/${encodeURIComponent(c.slug)}`} className="text-body-sm text-primary hover:underline">
              {rich(t, 'Summaries and practice{span}', { span: <span className="sr-only">{' '}{t('for {title}', { title: c.title })}</span> })}
            </Link>
            {c.builtHere && (
              <Link href={`/instructor/versions/${encodeURIComponent(c.slug)}`} className="text-body-sm text-primary hover:underline">
                {rich(t, 'Versions{span}', { span: <span className="sr-only">{' '}{t('of {title}', { title: c.title })}</span> })}
              </Link>
            )}
            <EditPublishedButton slug={c.slug} />
          </div>
        </li>
      ))}
    </ul>
  );
}
