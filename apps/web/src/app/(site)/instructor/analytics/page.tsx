import { count as counted, dated } from '@/lib/counts';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { bucketLabel, DASHBOARD_PERIOD_LABEL, DASHBOARD_PERIODS, DEFAULT_DASHBOARD_PERIOD, pctLabel, resolvePeriod, timeZoneLabel, todayIn, type CourseAnalytics, type DashboardPeriod, type InstructorAnalytics } from '@qademy/shared';
import { cell, count, EstimatedNote, num, Table, Tile } from '@/components/analytics/parts';
import { DashboardFilters } from '@/components/instructor/dashboard-filters';
import { getSessionUser } from '@/lib/session';
import { getAnalytics, getCourseAnalytics } from '@/lib/studio';
import { getT } from '@/lib/i18n';
import { rich } from '@/lib/rich';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Analytics') };
}

type Search = Promise<{ period?: string; from?: string; to?: string; course?: string }>;
const KIND = { page: '', quiz: 'Quiz', assignment: 'Assignment' } as const;

/**
 * Instructor › Analytics (FR-INS-018): how far the learners who enrolled in a period got. Every course's completion
 * rate; for one course, how many learners reached and completed each page (the biggest drops marked) and how they did
 * in each quiz, with its hardest questions.
 */
export default async function AnalyticsPage({ searchParams }: { searchParams: Search }) {
  const tx = await getT();
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/instructor/analytics');
  if (!user.canTeach) redirect('/instructor');

  const sp = await searchParams;
  const period: DashboardPeriod = (DASHBOARD_PERIODS as readonly string[]).includes(sp.period ?? '') ? (sp.period as DashboardPeriod) : DEFAULT_DASHBOARD_PERIOD;
  const checked = resolvePeriod({ period, from: sp.from, to: sp.to }, todayIn(user.timeZone), null);
  const q = new URLSearchParams({ period });
  if (period === 'custom' && !('problem' in checked)) q.set('from', checked.from), q.set('to', checked.to);
  const slug = sp.course && sp.course.length <= 200 ? sp.course : '';
  const ok = !('problem' in checked);
  const [all, one] = await Promise.all([ok ? getAnalytics(q.toString()) : null, ok && slug ? getCourseAnalytics(slug, q.toString()) : null]);
  const withCourse = (s: string) => `/instructor/analytics?${new URLSearchParams([...q, ['course', s]])}`;

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/instructor" className="text-body-sm text-text-secondary hover:text-primary">
        {tx('← My courses')}
      </Link>
      <h1 className="mt-2 font-display text-h1">{tx('Analytics')}</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        {rich(tx, 'How far the learners who enrolled in the period you choose got: how many completed each course, where they stopped, and how they did in its quizzes. Days are in your time zone, {timeZone}. {link}', { timeZone: timeZoneLabel(user.timeZone), link: <Link href="/instructor/dashboard" className="text-primary underline underline-offset-2">
          {tx('Enrolments, earnings and ratings')}
        </Link> })}
      </p>

      <DashboardFilters
        key={`${q}&${slug}`}
        action="/instructor/analytics"
        period={period}
        from={all?.from ?? sp.from ?? ''}
        to={all?.to ?? sp.to ?? ''}
        course={slug}
        courses={all?.courses ?? []}
      />

      {'problem' in checked ? (
        <p role="alert" className="mt-6 text-body text-danger-600">
          {checked.problem}
        </p>
      ) : !all || (slug && !one) ? (
        <p className="mt-8 text-body text-text-secondary">{tx('We couldn’t load your analytics just now. Check the course you chose, or try again in a moment.')}</p>
      ) : one ? (
        <OneCourse data={one} back={`/instructor/analytics?${q}`} />
      ) : (
        <AllCourses data={all} withCourse={withCourse} />
      )}
    </section>
  );
}

async function Heading({ data, sub }: { data: { period: DashboardPeriod; from: string; to: string }; sub?: string }) {
  const tx = await getT();
  return (
    <h2 className="mt-8 font-display text-h3">
      {tx('Learners who enrolled: {n}, {from} to {to}', { n: tx(DASHBOARD_PERIOD_LABEL[data.period]).toLowerCase(), from: dated(tx, bucketLabel(data.from)), to: dated(tx, bucketLabel(data.to)) })}
      {sub && <span className="block text-body text-text-secondary">{sub}</span>}
    </h2>
  );
}

async function AllCourses({ data, withCourse }: { data: InstructorAnalytics; withCourse: (slug: string) => string }) {
  const tx = await getT();
  const t = data.totals;
  return (
    <>
      <Heading data={data} />
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Tile title={tx('Learners')} value={t.learners.toLocaleString('en-IN')} note={tx('Who enrolled in the period, in all your courses.')} />
        <Tile title={tx('Completion rate')} value={pctLabel(t.completionPct)} note={t.learners ? tx('{completed} of them completed their course.', { completed: count(t.completed, 'learner') }) : tx('Nobody enrolled in the period.')} />
        <Tile title={tx('Active learners')} value={t.activeLearners.toLocaleString('en-IN')} note={tx('Who learned in your courses in the period, whenever they enrolled.')} />
      </div>
      <EstimatedNote before={data.estimatedBefore} />

      <h2 className="mt-10 font-display text-h3">{tx('Your courses')}</h2>
      <p className="mt-1 text-body-sm text-text-secondary">{tx('Choose a course to see where its learners stopped and how they did in its quizzes.')}</p>
      {data.courses.length === 0 ? (
        <p className="mt-4 text-body text-text-secondary">
          {rich(tx, 'You have no published courses yet. {link}', { link: <Link href="/instructor" className="text-primary underline underline-offset-2">
            {tx('Build one')}
          </Link> })}
        </p>
      ) : (
        <Table
          name="Your courses"
          heads={[
            { text: 'Course' },
            { text: 'Learners', right: true },
            { text: 'Completed', right: true },
            { text: 'Completion rate', right: true },
            { text: 'Average progress', right: true },
            { text: 'Active learners', right: true },
            { text: 'Pages', right: true },
            { text: 'Quizzes', right: true },
          ]}
        >
          {data.courses.map((c) => (
            <tr key={c.slug} className="border-t border-border">
              <td className={cell}>
                <Link href={withCourse(c.slug)} className="font-semibold text-primary underline underline-offset-2 hover:text-primary-hover">
                  {c.title}
                </Link>
                {c.status !== 'PUBLISHED' && <span className="ml-2 text-caption text-text-secondary">{tx('Unpublished')}</span>}
              </td>
              <td className={num}>{c.learners}</td>
              <td className={num}>{c.completed}</td>
              <td className={num}>{pctLabel(c.completionPct)}</td>
              <td className={num}>{pctLabel(c.avgProgressPct)}</td>
              <td className={num}>{c.activeLearners}</td>
              <td className={num}>{c.pages}</td>
              <td className={num}>{c.quizzes}</td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}

async function OneCourse({ data, back }: { data: CourseAnalytics; back: string }) {
  const tx = await getT();
  const drops = data.pages.filter((p) => p.biggestDrop);
  return (
    <>
      <Heading data={data} sub={data.course.title} />
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tile title={tx('Learners')} value={data.learners.toLocaleString('en-IN')} note={tx('Who enrolled in the period.')} />
        <Tile title={tx('Completion rate')} value={pctLabel(data.completionPct)} note={data.learners ? tx('{completed} completed the course.', { completed: counted(tx, data.completed, '{n} learner', '{n} learners') }) : tx('Nobody enrolled in the period.')} />
        <Tile title={tx('Average progress')} value={pctLabel(data.avgProgressPct)} note={tx('How much of the course they have completed, on average.')} />
        <Tile title={tx('Active learners')} value={data.activeLearners.toLocaleString('en-IN')} note={tx('Who learned in the course in the period, whenever they enrolled.')} />
      </div>
      <EstimatedNote before={data.estimatedBefore} />

      <h2 className="mt-10 font-display text-h3">{tx('Where learners stop')}</h2>
      <p className="mt-1 max-w-3xl text-body-sm text-text-secondary">
        {tx('Of the period’s learners, how many opened and completed each page, in course order. A drop is how many fewer reached a page than the one before it.')}
        {drops.length > 0 && tx(' The biggest drops are at {join}.', { join: drops.map((p) => tx('page {n}', { n: p.number })).join(', ') })}
      </p>
      {data.learners === 0 ? (
        <p className="mt-4 text-body text-text-secondary">{tx('Nobody enrolled in the period, so there is nothing to show yet.')}</p>
      ) : (
        <Table
          name="Where learners stop"
          min="56rem"
          heads={[{ text: 'Page' }, { text: 'Module' }, { text: 'Reached' }, { text: 'Completed', right: true }, { text: 'Drop', right: true }]}
        >
          {data.pages.map((p) => (
            <tr key={p.pageId} className={`border-t border-border ${p.biggestDrop ? 'bg-warning-50' : ''}`}>
              <td className={cell}>
                <span className="tabular-nums text-text-secondary">{p.number}</span> {p.title}
                {KIND[p.kind] && <span className="ml-2 text-caption text-text-secondary">{tx(KIND[p.kind])}</span>}
              </td>
              <td className={`${cell} text-text-secondary`}>{p.module}</td>
              <td className={cell}>
                <span className="flex items-center gap-3">
                  <span className="h-2 w-28 shrink-0 overflow-hidden rounded-full bg-bg-subtle" aria-hidden>
                    <span className="block h-full rounded-full bg-primary" style={{ width: `${p.reachedPct ?? 0}%` }} />
                  </span>
                  <span className="tabular-nums whitespace-nowrap">
                    {p.reached} ({pctLabel(p.reachedPct)})
                  </span>
                </span>
              </td>
              <td className={num}>
                {p.completed} ({pctLabel(p.completedPct)})
              </td>
              <td className={num}>
                {p.dropPct ? `−${p.dropPct}%` : '–'}
                {p.biggestDrop && <span className="ml-2 font-semibold text-warning-700">{tx('Biggest drop')}</span>}
              </td>
            </tr>
          ))}
        </Table>
      )}

      <h2 className="mt-10 font-display text-h3">{tx('Quiz results')}</h2>
      <p className="mt-1 max-w-3xl text-body-sm text-text-secondary">{tx('How the period’s learners did in each quiz and test: pass rate from each learner’s best try, scores from their first and best tries, and the questions fewest got right first time.')}</p>
      {data.quizzes.length === 0 ? (
        <p className="mt-4 text-body text-text-secondary">{tx('This course has no quizzes.')}</p>
      ) : (
        <ul className="mt-4 grid gap-4 lg:grid-cols-2">
          {data.quizzes.map((z) => (
            <li key={z.pageId} className="rounded-lg border border-border p-4">
              <h3 className="font-display text-h4">
                <span className="tabular-nums text-text-secondary">{z.number}</span> {z.title}
              </h3>
              <p className="text-caption text-text-secondary">{tx('Passes at {passPct}%', { passPct: z.passPct })}</p>
              {z.learners === 0 ? (
                <p className="mt-3 text-body-sm text-text-secondary">{tx('None of the period’s learners has tried it yet.')}</p>
              ) : (
                <>
                  <dl className="mt-3 grid grid-cols-2 gap-3 text-body-sm sm:grid-cols-4">
                    <div>
                      <dt className="text-caption text-text-secondary">{tx('Learners')}</dt>
                      <dd className="font-semibold tabular-nums">{z.learners}</dd>
                    </div>
                    <div>
                      <dt className="text-caption text-text-secondary">{tx('Pass rate')}</dt>
                      <dd className="font-semibold tabular-nums">
                        {pctLabel(z.passRatePct)} ({z.passed})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-caption text-text-secondary">{tx('First try')}</dt>
                      <dd className="font-semibold tabular-nums">{pctLabel(z.avgFirstScorePct)}</dd>
                    </div>
                    <div>
                      <dt className="text-caption text-text-secondary">{tx('Best try')}</dt>
                      <dd className="font-semibold tabular-nums">{pctLabel(z.avgBestScorePct)}</dd>
                    </div>
                  </dl>
                  <p className="mt-2 text-caption text-text-secondary">{tx('{attempts} in all.', { attempts: count(z.attempts, 'try') })}</p>
                  {z.hardest.length > 0 && (
                    <>
                      <h4 className="mt-3 text-label font-semibold">{tx('Hardest questions')}</h4>
                      <ol className="mt-1 space-y-1 text-body-sm">
                        {z.hardest.map((h) => (
                          <li key={h.number}>
                            {rich(tx, '{span}: {rightPct} right first time{span2}', { span: <span className="font-semibold tabular-nums">{tx('Question {number}', { number: h.number })}</span>, rightPct: pctLabel(h.rightPct), span2: <span className="block text-text-secondary">{h.text}</span> })}
                          </li>
                        ))}
                      </ol>
                    </>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-6 text-body-sm">
        <Link href={back} className="text-primary underline underline-offset-2">
          {tx('Show all courses again')}
        </Link>
      </p>
    </>
  );
}
