import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { formatInZone, STATUS_LABELS } from '@qademy/shared';
import { GradeForm } from '@/components/instructor/grade-form';
import { WorkShown } from '@/components/learning/assignment-panel';
import { getSessionUser } from '@/lib/session';
import { getSubmission } from '@/lib/studio';
import { getT } from '@/lib/i18n';
import { rich } from '@/lib/rich';
import { dated } from '@/lib/counts';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Grade work') };
}

/** One piece of work handed in (FR-INS-016): the work, the grading guide, peer grades, and grading it. */
export default async function SubmissionPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/instructor/submissions/${id}`)}`);
  if (!user.canTeach) redirect('/instructor/apply');
  const s = await getSubmission(id);
  if (!s) notFound();
  const a = s.assignmentInfo;

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/instructor/submissions" className="text-body-sm text-primary hover:underline">
        {t('← Assignments')}
      </Link>
      <h1 className="mt-2 font-display text-h1">{s.learner.name}</h1>
      <p className="mt-2 text-body text-text-secondary">
        {a.title} · {s.course.title} ·{' '}
        <Link href={`/learn/${s.course.slug}?page=${encodeURIComponent(a.pageId)}`} className="text-primary underline underline-offset-2">
          {t('Open the brief')}
        </Link>
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex flex-col gap-6">
          <section aria-labelledby="work-h">
            <h2 id="work-h" className="font-display text-h3">
              {t('The work')}
            </h2>
            <p className="mt-1 text-body-sm text-text-secondary">
              {rich(t, 'Handed in {submittedAt} · {span}', { submittedAt: dated(t, formatInZone(s.submittedAt, 'dateTime', user.timeZone)), span: <span className="font-semibold text-text">{t(STATUS_LABELS[s.status])}</span> })}
              {s.score !== null && ` · ${s.score} / ${a.points}${s.passed ? t(', passed') : t(', not passed')}`}
            </p>
            <div className="mt-3">
              <WorkShown text={s.text} link={s.link} files={s.files} />
            </div>
          </section>
          {s.peerGradesGiven.length > 0 && (
            <section aria-labelledby="peer-h">
              <h2 id="peer-h" className="font-display text-h3">
                {t('Grades from other learners')}
              </h2>
              <ul className="mt-3 flex flex-col gap-2">
                {s.peerGradesGiven.map((g, i) => (
                  <li key={i} className="rounded-md border border-border px-4 py-3 text-body-sm">
                    <strong>
                      {g.score} / {a.points}
                    </strong>
                    <p className="mt-1 whitespace-pre-wrap">{g.feedback}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {a.rubricHtml && (
            <section aria-labelledby="rubric-h">
              <h2 id="rubric-h" className="font-display text-h3">
                {t('Grading guide')}
              </h2>
              <div className="lesson-html mt-3 text-body-sm" dangerouslySetInnerHTML={{ __html: a.rubricHtml }} />
            </section>
          )}
        </div>
        <GradeForm submission={s} />
      </div>
    </section>
  );
}
