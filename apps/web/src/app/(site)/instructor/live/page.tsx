import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LiveClassesManager } from '@/components/live/live-classes-manager';
import { getT } from '@/lib/i18n';
import { getSessionUser } from '@/lib/session';
import { getHostedLiveClasses } from '@/lib/studio';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Live classes') };
}

/** Instructor › Live classes (FR-ADV-004): schedule live classes and webinars, start them, add their recordings. */
export default async function InstructorLivePage() {
  const t = await getT();
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/instructor/live');
  if (!user.canTeach) redirect('/instructor/apply');
  const data = await getHostedLiveClasses();
  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/instructor" className="text-body-sm text-primary hover:underline">
        {t('← My courses')}
      </Link>
      <h1 className="mt-2 font-display text-h1">{t('Live classes')}</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        {t('Teach live in a video meeting. A live class is for the learners of a course; a webinar is for anyone with a Qademy account. Learners are told when you schedule, move or cancel one, and an hour before it starts. The recording stays in the course.')}
      </p>
      {!data ? (
        <p className="mt-8 text-body text-text-secondary">{t('We couldn’t load your live classes just now. Please try again in a moment.')}</p>
      ) : (
        <LiveClassesManager initial={data} />
      )}
    </section>
  );
}
