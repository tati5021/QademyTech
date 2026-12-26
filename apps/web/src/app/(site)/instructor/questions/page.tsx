import Link from 'next/link';
import { redirect } from 'next/navigation';
import { formatInZone, parseQaInboxFilter, QA_INBOX_FILTERS } from '@qademy/shared';
import { getSessionUser } from '@/lib/session';
import { getQaInbox } from '@/lib/studio';
import { getT } from '@/lib/i18n';
import { dated } from '@/lib/counts';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Q&A') };
}

const cell = 'px-4 py-3';

/**
 * Instructor › Q&A (FR-INS-013): the questions learners asked on the instructor's courses. Those waiting for them (no
 * answer from them, and none accepted) come first, oldest first; open one to answer it or accept an answer.
 */
export default async function QuestionsPage({ searchParams }: { searchParams: Promise<{ filter?: string; course?: string; cursor?: string }> }) {
  const t = await getT();
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/instructor/questions');
  if (!user.canTeach) redirect('/instructor/apply');
  const sp = await searchParams;
  const filter = parseQaInboxFilter(sp.filter);
  const course = sp.course && /^[a-z0-9-]{1,120}$/.test(sp.course) ? sp.course : '';
  const q = (over: Record<string, string>) => {
    const p = new URLSearchParams({ filter, ...(course ? { course } : {}), ...over });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    return `/instructor/questions?${p}`;
  };
  const list = await getQaInbox(new URLSearchParams({ filter, ...(course ? { course } : {}), ...(sp.cursor ? { cursor: sp.cursor } : {}) }).toString());

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/instructor" className="text-body-sm text-primary hover:underline">
        {t('← My courses')}
      </Link>
      <h1 className="mt-2 font-display text-h1">{t('Q&A')}</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        {t('Questions learners asked on your courses. Answer them, and mark the answer that settles a question as accepted: it is shown first, and the question counts as answered. A question waits for you until you answer it or accept an answer.')}
      </p>

      {list === null ? (
        <p className="mt-8 text-body text-text-secondary">{t('We couldn’t load the questions just now. Please try again in a moment.')}</p>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
            <nav aria-label={t('Show')} className="flex flex-wrap gap-1">
              {QA_INBOX_FILTERS.map((f) => (
                <Link
                  key={f.key}
                  href={q({ filter: f.key, cursor: '' })}
                  aria-current={f.key === filter ? 'page' : undefined}
                  className={`rounded-md px-3 py-1.5 text-body-sm font-semibold ${f.key === filter ? 'bg-primary text-on-primary' : 'text-text hover:bg-bg-muted'}`}
                >
                  {t(f.label)} <span className="tabular-nums">({list.counts[f.key]})</span>
                </Link>
              ))}
            </nav>
            {list.courses.length > 1 && (
              <form className="flex items-center gap-2 text-body-sm" action="/instructor/questions">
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

          {list.questions.length === 0 ? (
            <p className="mt-8 text-body text-text-secondary">
              {filter === 'open' ? t('No questions are waiting for you.') : t('No questions here.')}{' '}
              {list.courses.length === 0 && t('When learners ask questions in the Q&A beside the course player, they appear here.')}
            </p>
          ) : (
            <div className="relative mt-4 overflow-x-auto rounded-lg border border-border" tabIndex={0} role="region" aria-label={t('Questions')}>
              <table className="w-full min-w-[44rem] text-left text-body-sm">
                <thead className="bg-bg-subtle text-label text-text-secondary">
                  <tr>
                    <th scope="col" className={cell}>{t('Question')}</th>
                    <th scope="col" className={cell}>{t('Asked')}</th>
                    <th scope="col" className={`${cell} text-right`}>{t('Answers')}</th>
                    <th scope="col" className={cell}>{t('Status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {list.questions.map((x) => (
                    <tr key={x.id} className="border-t border-border align-top">
                      <td className={cell}>
                        <Link href={`/instructor/questions/${x.id}`} className="font-semibold text-primary underline underline-offset-2 hover:text-primary-hover">
                          {x.title}
                        </Link>
                        <span className="block text-caption text-text-secondary">
                          {t('{title} · On “{title2}”', { title: x.course.title, title2: x.page.title })}
                        </span>
                      </td>
                      <td className={`${cell} whitespace-nowrap`}>
                        {x.author.name}
                        <span className="block text-caption text-text-secondary">{dated(t, formatInZone(x.createdAt, 'dateTime', user.timeZone))}</span>
                      </td>
                      <td className={`${cell} text-right tabular-nums`}>
                        {x.answerCount}
                        <span className="block text-caption text-text-secondary">▲ {x.upvotes}</span>
                      </td>
                      <td className={cell}>
                        {x.hasAccepted ? (
                          <span className="rounded-sm bg-success-50 px-2 py-0.5 text-caption font-bold text-success-600">{t('Accepted answer')}</span>
                        ) : x.instructorAnswered ? (
                          <span className="rounded-sm bg-bg-muted px-2 py-0.5 text-caption font-bold text-text">{t('You answered')}</span>
                        ) : (
                          <span className="rounded-sm bg-amber-100 px-2 py-0.5 text-caption font-bold text-amber-900">{t('Waiting for you')}</span>
                        )}
                      </td>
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
