import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CareerTracksEditor } from '@/components/admin/career-tracks';
import { getCareerTrackBoard } from '@/lib/careers';
import { getSessionUser } from '@/lib/session';

export const metadata = { title: 'Edit career tracks' };

/** Admin › Career tracks (FR-ADV-007). */
export default async function AdminCareerTracksEditorPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/career-tracks');
  if (!user.canReview) redirect('/admin');
  const board = await getCareerTrackBoard();
  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">Career tracks</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">A career track brings together learning paths, projects and interview questions for one job role. Learners tick off what they have done.</p>
      {board === null ? <p className="mt-8 text-body text-text-secondary">We couldn’t load the career tracks just now. Please try again in a moment.</p> : <CareerTracksEditor initial={board} />}
    </section>
  );
}
