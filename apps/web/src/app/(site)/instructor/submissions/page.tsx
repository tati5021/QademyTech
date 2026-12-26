import Link from 'next/link';
import { redirect } from 'next/navigation';
import { formatInZone, STATUS_LABELS, SUBMISSION_FILTERS, type SubmissionFilter, type SubmissionStatus } from '@qademy/shared';
import { getSessionUser } from '@/lib/session';
import { getSubmissions } from '@/lib/studio';
import { getT } from '@/lib/i18n';
import { dated } from '@/lib/counts';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Assignments') };
}

const STATUS_CLASS: Record<SubmissionStatus, string> = {
  SUBMITTED: 'bg-bg-muted text-text',
  RETURNED: 'bg-amber-100 text-amber-900',
  GRADED: 'bg-success-50 text-success-600',
};
const cell = 'px-4 py-3';
const COUNT_OF: Record<SubmissionFilter, (c: Record<SubmissionStatus, number>) => number> = {
  'to-grade': (c) => c.SUBMITTED,
  returned: (c) => c.RETURNED,
  graded: (c) => c.GRADED,
  all: (c) => c.SUBMITTED + c.RETURNED + c.GRADED,
};

/**
 * Instructor › Assignments (FR-INS-016): the work learners handed in for the assignments of the instructor's courses.
 * Work to grade comes first, oldest first; open one to grade it with feedback or send it back for changes.
 */
export default async function SubmissionsPage({ searchParams }: { searchParams: Promise<{ filter?: string; course?: string; cursor?: string }> }) {
  const t = await getT();
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/instructor/submissions');
  if (!user.canTeach) redirect('/instructor/apply');
  const sp = await searchParams;
  const filter: SubmissionFilter = SUBMISSION_FILTERS.some((f) => f.key === sp.filter) ? (sp.filter as SubmissionFilter) : 'to-grade';
  const course = sp.course && /^[a-z0-9-]{1,120}$/.test(sp.course) ? sp.course : '';
  const q = (over: Record<string, string>) => {
    const p = new URLSearchParams({ filter, ...(course ? { course } : {}), ...over });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    return `/instructor/submissions?${p}`;
  };
  const list = await getSubmissions(new URLSearchParams({ filter, ...(course ? { course } : {}), ...(sp.cursor ? { cursor: sp.cursor } : {}) }).toString());

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/instructor" className="text-body-sm text-primary hover:underline">
        {t('← My courses')}
      </Link>
      <h1 className="mt-2 font-display text-h1">{t('Assignments')}</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        {t('Work learners handed in for the assignments in your courses. Grade it with feedback, or send it back saying what to change; a pass completes the page for the learner. Work graded by peers is here too, and you can grade it yourself instead.')}
      </p>

      {list === null ? (
        <p className="mt-8 text-body text-text-secondary">{t('We couldn’t load the work handed in just now. Please try again in a moment.')}</p>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
            <nav aria-label={t('Show')} className="flex flex-wrap gap-1">
              {SUBMISSION_FILTERS.map((f) => (
                <Link
                  key={f.key}
                  href={q({ filter: f.key, cursor: '' })}
                  aria-current={f.key === filter ? 'page' : undefined}
                  className={`rounded-md px-3 py-1.5 text-body-sm font-semibold ${f.key === filter ? 'bg-primary text-on-primary' : 'text-text hover:bg-bg-muted'}`}
                >
                  {t(f.label)} <span className="tabular-nums">({COUNT_OF[f.key](list.counts)})</span>
                </Link>
              ))}
            </nav>
            {list.courses.length > 1 && (
              <form className="flex items-center gap-2 text-body-sm" action="/instructor/submissions">
                <input type="hidden" name="filter" value={filter} />
                <label htmlFor="course" className="text-text-secondary">
                  {t('Course')}
                </label>
                <select id="course" name="course" defaultValue={course} className="rounded-md border border-border-strong bg-bg px-2 py-1.5">
                  <option value="">{t('All courses')}</option>
                  {list.courses.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.title}
                    </option>
                  ))}
                </select>
                <button type="submit" className="rounded-md border border-border px-3 py-1.5 font-semibold hover:bg-bg-muted">
                  {t('Show')}
                </button>
              </form>
            )}
          </div>

          {list.submissions.length === 0 ? (
            <p className="mt-8 text-body text-text-secondary">
              {filter === 'to-grade' ? t('Nothing is waiting for your grade.') : t('Nothing here.')}{' '}
              {list.courses.length === 0 && t('Add an Assignment page to a course in the course builder, and the work learners hand in for it appears here.')}
            </p>
          ) : (
            <div className="relative mt-4 overflow-x-auto rounded-lg border border-border" tabIndex={0} role="region" aria-label={t('Work handed in')}>
              <table className="w-full min-w-[44rem] text-left text-body-sm">
                <thead className="bg-bg-subtle text-label text-text-secondary">
                  <tr>
                    <th scope="col" className={cell}>{t('Learner')}</th>
                    <th scope="col" className={cell}>{t('Assignment')}</th>
                    <th scope="col" className={cell}>{t('Handed in')}</th>
                    <th scope="col" className={cell}>{t('Status')}</th>
                    <th scope="col" className={`${cell} text-right`}>{t('Score')}</th>
                  </tr>
                </thead>
                <tbody>
                  {list.submissions.map((s) => (
                    <tr key={s.id} className="border-t border-border">
                      <td className={cell}>
                        <Link href={`/instructor/submissions/${s.id}`} className="font-semibold text-primary underline underline-offset-2 hover:text-primary-hover">
                          {s.learner.name}
                        </Link>
                      </td>
                      <td className={cell}>
                        {s.assignment.title}
                        <span className="block text-caption text-text-secondary">{s.course.title}</span>
                      </td>
                      <td className={`${cell} whitespace-nowrap`}>{dated(t, formatInZone(s.submittedAt, 'dateTime', user.timeZone))}</td>
                      <td className={cell}>
                        <span className={`rounded-sm px-2 py-0.5 text-caption font-bold ${STATUS_CLASS[s.status]}`}>{t(STATUS_LABELS[s.status])}</span>
                        {s.assignment.reviewer === 'peers' && s.status === 'SUBMITTED' && (
                          <span className="block text-caption text-text-secondary">
                            {t('Peer grading: {peerGrades} so far', { peerGrades: s.peerGrades })}
                          </span>
                        )}
                      </td>
                      <td className={`${cell} text-right tabular-nums`}>{s.score === null ? '—' : `${s.score} / ${s.assignment.points}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {list.nextCursor && (
            <Link href={q({ cursor: list.nextCursor })} className="mt-4 inline-block text-body-sm font-semibold text-primary hover:underline">
              {t('More →')}
            </Link>
          )}
        </>
      )}
    </section>
  );
}
