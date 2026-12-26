import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { StudyGroupRoom } from '@/components/study-groups/study-group-room';
import { getStudyGroup } from '@/lib/learning';
import { getSessionUser } from '@/lib/session';
import { getT } from '@/lib/i18n';

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const group = await getStudyGroup((await params).id);
  return { title: typeof group === 'string' ? 'Study group' : group.name, robots: { index: false } };
}

/** One study group (FR-COM-004): what it is, and for its members the people in it and what they write. */
export default async function StudyGroupPage({ params }: { params: Params }) {
  const t = await getT();
  const { id } = await params;
  if (!(await getSessionUser())) redirect(`/login?next=${encodeURIComponent(`/study-groups/${id}`)}`);
  const group = await getStudyGroup(id);
  if (group === 'missing') notFound();
  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      {group === 'unavailable' ? (
        <>
          <h1 className="font-display text-h1">{t('Study group')}</h1>
          <p className="mt-3 text-body-lg text-text-secondary">{t('We couldn’t load this group just now. Please try again in a moment.')}</p>
        </>
      ) : (
        <>
          <Link href={`/courses/${group.course.slug}/study-groups`} className="text-body-sm text-text-secondary hover:text-primary">
            {t('← Study groups for {title}', { title: group.course.title })}
          </Link>
          <StudyGroupRoom initial={group} />
        </>
      )}
    </section>
  );
}
