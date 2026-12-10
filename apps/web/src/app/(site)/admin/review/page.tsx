import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { DraftSummary } from '@qademy/shared';
import { formatDate, StatusBadge } from '@/components/builder/ui';
import { getSessionUser } from '@/lib/session';
import { getReviewQueue } from '@/lib/studio';

export const metadata = { title: 'Course review' };

/** Courses waiting for review, oldest first, and the latest decisions (FR-ADM). */
export default async function ReviewQueuePage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/review');
  if (!user.canReview) redirect('/admin');
  const [waiting, done] = await Promise.all([getReviewQueue('IN_REVIEW'), getReviewQueue('DONE')]);

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">Course review</h1>
      <p className="mt-2 text-body-lg text-text-secondary">Approve a course to publish it into its category, or send it back with notes.</p>

      <h2 className="mt-8 font-display text-h3">Waiting ({waiting?.length ?? 0})</h2>
      {waiting === null ? (
        <p className="mt-3 text-body text-text-secondary">We couldn’t load the queue just now.</p>
      ) : waiting.length === 0 ? (
        <p className="mt-3 rounded-lg border border-border bg-bg-subtle p-6 text-body text-text-secondary">Nothing to review. New submissions appear here.</p>
      ) : (
        <Rows drafts={waiting} when={(d) => `submitted ${formatDate(d.submittedAt)}`} />
      )}

      <h2 className="mt-10 font-display text-h3">Recently decided</h2>
      {done && done.length > 0 ? (
        <Rows drafts={done.slice(0, 20)} when={(d) => `${d.status === 'APPROVED' ? 'published' : 'sent back'} ${formatDate(d.reviewedAt)}`} />
      ) : (
        <p className="mt-3 text-body text-text-secondary">No decisions yet.</p>
      )}
    </section>
  );
}

function Rows({ drafts, when }: { drafts: DraftSummary[]; when: (d: DraftSummary) => string }) {
  return (
    <ul className="mt-3 divide-y divide-border rounded-lg border border-border">
      {drafts.map((d) => (
        <li key={d.id}>
          <Link href={`/admin/review/${d.id}`} className="flex flex-col gap-1 p-4 hover:bg-bg-subtle sm:flex-row sm:items-center sm:gap-4">
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-display text-card-title">{d.title}</span>
                <StatusBadge status={d.status} isUpdate={d.isUpdate} />
              </span>
              <span className="mt-1 block text-caption text-text-secondary">
                {d.author.name} · {d.pageCount} pages
                {d.category && ` · suggested: ${d.category.parent ? `${d.category.parent} › ` : ''}${d.category.name}`}
              </span>
            </span>
            <span className="shrink-0 text-caption text-text-secondary">{when(d)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
