import { count } from '@/lib/counts';
import Link from 'next/link';
import type { Metadata } from 'next';
import { CompanyForm } from '@/components/business/company-form';
import { LeaveTeam } from '@/components/business/leave-team';
import { TeamBoard } from '@/components/business/team-board';
import { getBusiness } from '@/lib/learning';
import { getSessionUser, getTimeZone } from '@/lib/session';
import { getT } from '@/lib/i18n';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Qademy Business'), description: t('Buy courses for your team in one payment, invite your people by email and follow their progress.') };
}

const button = 'inline-flex h-11 items-center justify-center rounded-md bg-primary px-6 text-button text-on-primary hover:bg-primary-hover';
const quiet = 'inline-flex h-11 items-center justify-center rounded-md border border-border-strong px-6 text-button text-text hover:bg-bg-muted';

const STEPS = [
  { title: 'Buy seats', text: 'Choose courses and how many people each is for. You pay once and get one invoice, in your company’s name and with its GSTIN.' },
  { title: 'Invite your people', text: 'Enter their email addresses. Each person gets a link and joins with their own account.' },
  { title: 'Follow the progress', text: 'See who has started and finished each course, and download it as a spreadsheet. A seat nobody has used can go to someone else.' },
];

/** Qademy Business (FR-PAY-012): what it is, and the manager's team once there is a company. */
export default async function BusinessPage() {
  const t = await getT();
  const user = await getSessionUser();
  const [view, timeZone] = user ? await Promise.all([getBusiness(), getTimeZone()]) : [null, 'Asia/Kolkata'];
  const seats = view?.courses.reduce((n, c) => n + c.bought, 0) ?? 0;

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h1 break-words">{view?.company?.name ?? t('Qademy Business')}</h1>
      {user && !view ? (
        <p className="mt-6 text-body text-text-secondary">{t('We couldn’t load your team just now. Please try again in a moment.')}</p>
      ) : view?.company ? (
        <>
          <p className="mt-2 text-body-lg text-text-secondary">
            {seats ? t(view.courses.length === 1 ? '{seats} bought in one course.' : '{seats} bought in {n} courses.', { seats: count(t, seats, '{n} seat', '{n} seats'), n: view.courses.length }) : t('Buy seats first, then invite your people.')}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href="/business/buy" className={button}>
              {t('Buy seats')}
            </Link>
          </div>
          <TeamBoard initial={view} timeZone={timeZone} />
        </>
      ) : (
        <>
          <p className="mt-2 max-w-3xl text-body-lg text-text-secondary">{t('Courses for your whole team, in one payment.')}</p>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="rounded-lg border border-border p-5">
                <h2 className="font-display text-h4">
                  {i + 1}. {t(s.title)}
                </h2>
                <p className="mt-2 text-body-sm text-text-secondary">{t(s.text)}</p>
              </li>
            ))}
          </ol>
          {user ? (
            <div className="mt-10 max-w-xl">
              <h2 className="font-display text-h3">{t('Set up your company')}</h2>
              <CompanyForm company={null} />
            </div>
          ) : (
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup?next=%2Fbusiness" className={button}>
                {t('Create a free account')}
              </Link>
              <Link href="/login?next=%2Fbusiness" className={quiet}>
                {t('Log in')}
              </Link>
            </div>
          )}
        </>
      )}

      {!!view?.memberships.length && (
        <div className="mt-12">
          <h2 className="font-display text-h3">{t('Teams you are in')}</h2>
          <ul className="mt-4 grid max-w-3xl gap-4" aria-label={t('Teams you are in')}>
            {view.memberships.map((m) => (
              <li key={m.id} className="rounded-lg border border-border p-5">
                <h3 className="font-display text-h4 break-words">{m.company}</h3>
                <p className="mt-1 text-body-sm text-text-secondary">{t('It gave you these courses, and sees when you start and finish them and how far you are:')}</p>
                <ul className="mt-2 grid gap-1">
                  {m.courses.map((c) => (
                    <li key={c.slug}>
                      <Link href={`/learn/${c.slug}`} className="text-body font-semibold text-primary underline underline-offset-2">
                        {c.title}
                      </Link>
                    </li>
                  ))}
                  {m.courses.length === 0 && <li className="text-body-sm">{t('None at the moment.')}</li>}
                </ul>
                <LeaveTeam id={m.id} company={m.company} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
