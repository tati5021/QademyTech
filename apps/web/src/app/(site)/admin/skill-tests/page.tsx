import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SkillTestsEditor } from '@/components/admin/skill-tests';
import { getSkillTestBoard } from '@/lib/careers';
import { getSessionUser } from '@/lib/session';

export const metadata = { title: 'Edit skill tests' };

/** Admin › Skill tests (FR-ADV-006). */
export default async function AdminSkillTestsEditorPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/skill-tests');
  if (!user.canReview) redirect('/admin');
  const board = await getSkillTestBoard();
  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">Skill tests</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">A test shows people what they know and which course to start with. A skill test measures one skill; a placement test finds the place to begin. Anyone can take one, free.</p>
      {board === null ? <p className="mt-8 text-body text-text-secondary">We couldn’t load the skill tests just now. Please try again in a moment.</p> : <SkillTestsEditor initial={board} />}
    </section>
  );
}
