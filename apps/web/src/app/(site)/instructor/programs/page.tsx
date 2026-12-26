import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ProgramsEditor } from '@/components/instructor/programs-editor';
import { getSessionUser } from '@/lib/session';
import { getInstructorPrograms } from '@/lib/studio';
import { getT } from '@/lib/i18n';
import { rich } from '@/lib/rich';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Subscriptions and sales') };
}

/** Instructor › Subscriptions and sales (FR-INS-012): which courses are in the subscription catalog and platform-wide sales. */
export default async function ProgramsPage() {
  const t = await getT();
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/instructor/programs');
  if (!user.canTeach) redirect('/instructor/apply');
  const programs = await getInstructorPrograms();

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/instructor" className="text-body-sm text-primary hover:underline">
        {t('← My courses')}
      </Link>
      <h1 className="mt-2 font-display text-h1">{t('Subscriptions and sales')}</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        {t('Your courses are in neither until you put them there, course by course. You can change your mind at any time.')}
      </p>
      {programs === null ? (
        <p className="mt-8 text-body text-text-secondary">{t('We couldn’t load your courses just now. Please try again in a moment.')}</p>
      ) : (
        <>
          <dl className="mt-6 grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-border p-5">
              <dt className="font-display text-h4">{t('Subscription')}</dt>
              <dd className="mt-2 text-body-sm">
                {rich(t, 'Subscribers can open the course while their subscription runs. {poolPct}% of subscription income, after GST, goes to instructors. Each month it is split between the courses by learning days: one for each subscriber and day they learned in the course. It is added to your {link} when the month is over. If you take the course out, no new subscribers can start it; those who did can finish it while they subscribe, and you still earn from it.', { poolPct: programs.poolPct, link: <Link href="/instructor/earnings" className="text-primary underline underline-offset-2">
                  {t('earnings')}
                </Link> })}
                {!programs.open && <b className="mt-2 block">{t('Subscriptions aren’t on sale yet. Courses you put in now will be there when they are.')}</b>}
              </dd>
            </div>
            <div className="rounded-lg border border-border p-5">
              <dt className="font-display text-h4">{t('Platform-wide sales')}</dt>
              <dd className="mt-2 text-body-sm">
                {t('Qademy’s timed sales can lower the course’s price. Qademy pays for the discount: you earn your share of the full price.')}
              </dd>
            </div>
          </dl>
          <ProgramsEditor initial={programs} />
        </>
      )}
    </section>
  );
}
