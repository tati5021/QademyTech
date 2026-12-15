import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { DraftSummary } from '@qademy/shared';
import { formatDate, StatusBadge } from '@/components/builder/ui';
import { CollapsibleGroup, GroupsNav } from '@/components/collapsible-groups';
import { getSessionUser } from '@/lib/session';
import { getReviewBoard } from '@/lib/studio';

export const metadata = { title: 'Course review' };

interface Group {
  key: string;
  title: string;
  drafts: DraftSummary[];
  empty: string;
  when: (d: DraftSummary) => string;
  /** Rows that can't be opened (the instructor is changing the course again). */
  closed?: (d: DraftSummary) => boolean;
}

/**
 * The moderator's course review page (FR-ADM), always in this order: courses under review, courses awaiting review,
 * courses waiting for the instructor's response, and published courses.
 */
export default async function ReviewQueuePage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/review');
  if (!user.canReview) redirect('/admin');
  const board = await getReviewBoard();

  const groups: Group[] = board
    ? [
        {
          key: 'in-progress',
          title: 'Review under progress',
          drafts: board.inProgress,
          empty: 'No course is being reviewed. Opening a course from “Awaiting review” moves it here.',
          when: (d) => `${d.reviewer ? `${d.reviewer.name} · ` : ''}opened ${formatDate(d.reviewStartedAt ?? null, user.timeZone)}`,
        },
        {
          key: 'awaiting',
          title: 'Awaiting review',
          drafts: board.awaiting,
          empty: 'Nothing waiting. New submissions appear here.',
          when: (d) => `submitted ${formatDate(d.submittedAt, user.timeZone)}`,
        },
        {
          key: 'sent-back',
          title: 'Awaiting instructor’s response',
          drafts: board.sentBack,
          empty: 'No course has been sent back.',
          when: (d) => (d.status === 'DRAFT' ? `sent back ${formatDate(d.reviewedAt, user.timeZone)} · instructor is making changes` : `sent back ${formatDate(d.reviewedAt, user.timeZone)}`),
          closed: (d) => d.status === 'DRAFT',
        },
        {
          key: 'published',
          title: 'Published courses',
          drafts: board.published,
          empty: 'No course has been published from the course builder yet.',
          when: (d) => (d.courseUnpublished ? `unpublished · last approved ${formatDate(d.reviewedAt, user.timeZone)}` : `published ${formatDate(d.reviewedAt, user.timeZone)}`),
        },
      ]
    : [];

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">Course review</h1>
      <p className="mt-2 text-body-lg text-text-secondary">Approve a course to publish it into its category, or send it back with notes.</p>

      {!board ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load the courses just now.</p>
      ) : (
        <>
          <GroupsNav groups={groups.map((g) => ({ key: g.key, title: g.title, count: g.drafts.length }))} />
          {/* Each group opens and closes from its heading; groups with courses start open. */}
          {groups.map((g) => (
            <CollapsibleGroup key={g.key} id={g.key} title={g.title} count={g.drafts.length} open={g.drafts.length > 0}>
              {g.drafts.length === 0 ? (
                <p className="mt-3 rounded-lg border border-border bg-bg-subtle p-6 text-body text-text-secondary">{g.empty}</p>
              ) : (
                <Rows drafts={g.drafts} when={g.when} closed={g.closed} />
              )}
            </CollapsibleGroup>
          ))}
        </>
      )}
    </section>
  );
}

function Rows({ drafts, when, closed }: { drafts: DraftSummary[]; when: (d: DraftSummary) => string; closed?: (d: DraftSummary) => boolean }) {
  return (
    <ul className="mt-3 divide-y divide-border rounded-lg border border-border">
      {drafts.map((d) => {
        const body = (
          <>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-display text-card-title">{d.title}</span>
                {d.courseUnpublished && d.status === 'APPROVED' ? (
                  <span className="inline-flex shrink-0 items-center rounded-sm bg-danger-50 px-2 py-0.5 text-caption font-bold text-danger-600">Unpublished</span>
                ) : (
                  <StatusBadge status={d.status} isUpdate={d.isUpdate} />
                )}
                {d.courseUnpublished && d.status !== 'APPROVED' && (
                  <span className="inline-flex shrink-0 items-center rounded-sm bg-danger-50 px-2 py-0.5 text-caption font-bold text-danger-600">
                    {d.status === 'IN_REVIEW' ? 'Unpublished · resubmitted' : 'Unpublished'}
                  </span>
                )}
              </span>
              <span className="mt-1 block text-caption text-text-secondary">
                {d.author.name} · {d.pageCount} pages
                {d.category && ` · ${d.status === 'APPROVED' ? '' : 'suggested: '}${d.category.parent ? `${d.category.parent} › ` : ''}${d.category.name}`}
              </span>
            </span>
            <span className="shrink-0 text-caption text-text-secondary">{when(d)}</span>
          </>
        );
        const row = 'flex flex-col gap-1 p-4 sm:flex-row sm:items-center sm:gap-4';
        return (
          <li key={d.id}>
            {closed?.(d) ? (
              <div className={row}>{body}</div>
            ) : (
              <Link href={`/admin/review/${d.id}`} className={`${row} hover:bg-bg-subtle`}>
                {body}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
