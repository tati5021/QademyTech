import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/session';

export const metadata = { title: 'My learning' };

export default async function MyLearningPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/my-learning');

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h1">My learning</h1>
      <p className="mt-2 text-body-lg text-text-secondary">Welcome back, {user.name.split(' ')[0]}.</p>
      <div className="mt-8 rounded-xl border border-border bg-bg-subtle p-8 text-center">
        <p className="font-display text-h4">You haven&apos;t started a course yet</p>
        <p className="mt-2 text-body text-text-secondary">Courses you enroll in will show up here, with a button to continue where you left off.</p>
        <Link href="/courses" className="mt-5 inline-flex h-11 items-center rounded-md bg-primary px-6 text-button text-on-primary hover:bg-primary-hover">
          Browse courses
        </Link>
      </div>
    </section>
  );
}
