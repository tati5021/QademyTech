import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/session';
import { getReviewQueue } from '@/lib/studio';

export const metadata = { title: 'Admin' };

export default async function AdminPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin');
  if (!user.canReview) {
    return (
      <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
        <h1 className="font-display text-h1">Admin</h1>
        <p className="mt-2 text-body-lg text-text-secondary">This area is for Qademy admins and content moderators.</p>
      </section>
    );
  }
  const waiting = await getReviewQueue('IN_REVIEW');
  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h1">Admin</h1>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Link href="/admin/review" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
          <span className="font-display text-h4">Course review</span>
          <span className="mt-1 block text-body-sm text-text-secondary">
            {waiting === null ? 'Approve or send back submitted courses.' : waiting.length ? `${waiting.length} course${waiting.length === 1 ? '' : 's'} waiting.` : 'Nothing waiting.'}
          </span>
        </Link>
        <Link href="/admin/courses" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
          <span className="font-display text-h4">Courses and instructors</span>
          <span className="mt-1 block text-body-sm text-text-secondary">Choose who teaches each course and can change it in the course builder.</span>
        </Link>
      </div>
      <p className="mt-8 text-body-sm text-text-secondary">Still to build: the rest of the admin console (FR-ADM).</p>
    </section>
  );
}
