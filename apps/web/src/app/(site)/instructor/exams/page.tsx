import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EXAM_FILTERS, formatInZone, type ExamFilter } from '@qademy/shared';
import { dated } from '@/lib/counts';
import { getT } from '@/lib/i18n';
import { getSessionUser } from '@/lib/session';
import { getExams } from '@/lib/studio';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Proctored exams') };
}

/** Instructor › Proctored exams (FR-ADV-005): exams learners passed wait here, oldest first, for someone to look at the photos. */
export default async function ExamsPage({ searchParams }: { searchParams: Promise<{ filter?: string; cursor?: string }> }) {
  const t = await getT();
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/instructor/exams');
  if (!user.canTeach) redirect('/instructor/apply');
  const sp = await searchParams;
  const filter: ExamFilter = EXAM_FILTERS.some((f) => f.key === sp.filter) ? (sp.filter as ExamFilter) : 'review';
  const list = await getExams(new URLSearchParams({ filter, ...(sp.cursor ? { cursor: sp.cursor } : {}) }).toString());
  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/instructor" className="text-body-sm text-primary hover:underline">
        {t('← My courses')}
      </Link>
      <h1 className="mt-2 font-display text-h1">{t('Proctored exams')}</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        {t('A pass in a proctored exam counts once you have looked at its photos and accepted it. Make a quiz a proctored exam in its settings in the course builder.')}
      </p>
      {!list ? (
        <p className="mt-8 text-body text-text-secondary">{t('We couldn’t load the exams just now. Please try again in a moment.')}</p>
      ) : (
        <>
          <nav aria-label={t('Show')} className="mt-6 flex flex-wrap gap-1">
            {EXAM_FILTERS.map((f) => (
              <Link
                key={f.key}
                href={`/instructor/exams?filter=${f.key}`}
                aria-current={f.key === filter ? 'page' : undefined}
                className={`rounded-md px-3 py-1.5 text-body-sm font-semibold ${f.key === filter ? 'bg-primary text-on-primary' : 'text-text hover:bg-bg-muted'}`}
              >
                {t(f.label)} <span className="tabular-nums">({list.counts[f.key]})</span>
              </Link>
            ))}
          </nav>
          {!list.exams.length ? (
            <p className="mt-8 text-body text-text-secondary">{t('There are no exams here.')}</p>
          ) : (
            <ul className="mt-6 flex flex-col gap-3">
              {list.exams.map((e) => (
                <li key={e.id} className="rounded-lg border border-border px-4 py-3">
                  <Link href={`/instructor/exams/${e.id}`} className="text-body font-semibold text-primary hover:underline">
                    {e.learner} · {e.title}
                  </Link>
                  <p className="mt-1 text-body-sm text-text-secondary">
                    {e.course.title} · {dated(t, formatInZone(e.startedAt, 'dateTime', user.timeZone))}
                    {e.scorePct !== null && ` · ${e.scorePct}%`}
                  </p>
                  {e.flags.length > 0 && <p className="mt-1 text-body-sm font-semibold text-danger-600">{e.flags.map((f) => t(f)).join(' · ')}</p>}
                </li>
              ))}
            </ul>
          )}
          {list.nextCursor && (
            <Link href={`/instructor/exams?filter=${filter}&cursor=${list.nextCursor}`} className="mt-6 inline-block text-body-sm font-semibold text-primary hover:underline">
              {t('More')}
            </Link>
          )}
        </>
      )}
    </section>
  );
}
