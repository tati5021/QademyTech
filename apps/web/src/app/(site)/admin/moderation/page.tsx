import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ModerationBoard } from '@/components/admin/moderation-board';
import { getSessionUser } from '@/lib/session';
import { getModerationQueue } from '@/lib/studio';

export const metadata = { title: 'Reported content' };

/** Admin › Reported content (FR-ADM-005): content moderators and super admins act on reported reviews, questions and answers. */
export default async function ModerationPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/moderation');
  if (!user.canReview) redirect('/admin');
  const queue = await getModerationQueue();

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">Reported content</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        Reviews, questions and answers that people reported, most reported first. Hide one to take it out of sight (you can restore it), remove it to
        delete it for good, or dismiss the reports if nothing is wrong. The author is told what you did and why; nobody is told who reported it.
      </p>
      {queue === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load the reports just now. Please try again in a moment.</p>
      ) : (
        <ModerationBoard initial={queue} />
      )}
    </section>
  );
}
