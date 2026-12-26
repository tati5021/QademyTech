import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { EXAM_EVENT_LABELS, EXAM_STATUS_LABELS, formatInZone } from '@qademy/shared';
import { ExamDecision } from '@/components/exams/exam-decision';
import { dated } from '@/lib/counts';
import { getT } from '@/lib/i18n';
import { getSessionUser } from '@/lib/session';
import { getExamDetail } from '@/lib/studio';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Review an exam') };
}

/** One proctored exam (FR-ADV-005): what happened, the photos, and the instructor's decision. */
export default async function ExamReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/instructor/exams/${id}`)}`);
  if (!user.canTeach) redirect('/instructor/apply');
  const e = await getExamDetail(id);
  if (!e) notFound();
  const start = Date.parse(e.startedAt);
  const into = (at: string) => {
    const s = Math.max(0, Math.round((Date.parse(at) - start) / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/instructor/exams" className="text-body-sm text-primary hover:underline">
        ← {t('Proctored exams')}
      </Link>
      <h1 className="mt-2 font-display text-h1">{e.learner}</h1>
      <p className="mt-2 text-body text-text-secondary">
        {e.title} · {e.course.title} · {dated(t, formatInZone(e.startedAt, 'dateTime', user.timeZone))}
      </p>
      <p className="mt-2 text-body">
        <span className="font-semibold">{t(EXAM_STATUS_LABELS[e.status])}</span>
        {e.scorePct !== null && ` · ${t('{score}%, pass mark {pass}%', { score: e.scorePct, pass: e.passPct })}`}
        {e.endedAt && ` · ${t('took {time}', { time: into(e.endedAt) })}`}
      </p>
      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex flex-col gap-8">
          <section aria-labelledby="events-h">
            <h2 id="events-h" className="font-display text-h3">
              {t('What happened')}
            </h2>
            {e.flags.length > 0 && <p className="mt-2 text-body-sm font-semibold text-danger-600">{e.flags.map((f) => t(f)).join(' · ')}</p>}
            {e.endedBy === 'leaving' && <p className="mt-2 text-body-sm">{t('The site handed the exam in, because the learner left it too often.')}</p>}
            {e.events.length ? (
              <ol className="mt-3 flex flex-col gap-1 text-body-sm">
                {e.events.map((x, i) => (
                  <li key={i}>
                    <span className="inline-block w-14 tabular-nums text-text-secondary">{into(x.at)}</span> {t(EXAM_EVENT_LABELS[x.kind])}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-body-sm text-text-secondary">{t('The learner stayed in the exam from start to end.')}</p>
            )}
          </section>
          <section aria-labelledby="photos-h">
            <h2 id="photos-h" className="font-display text-h3">
              {t('Photos')}
            </h2>
            {e.photos.length ? (
              <ul className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">
                {e.photos.map((p) => (
                  <li key={p.file} className="text-caption text-text-secondary">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a private photo: never through the image cache */}
                    <img src={`/exam-photos/${p.file}`} alt={t('The learner’s camera at {time}', { time: into(p.at) })} loading="lazy" className="w-full rounded-md bg-bg-muted" />
                    <span className="tabular-nums">{into(p.at)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-body-sm text-text-secondary">{e.photosDeleted ? t('The photos were deleted, as they are 30 days after a review.') : t('No photos were taken.')}</p>
            )}
          </section>
        </div>
        {e.status === 'REVIEW' ? (
          <ExamDecision id={e.id} />
        ) : (
          e.note && (
            <aside className="h-fit rounded-lg border border-border p-5 text-body-sm">
              <h2 className="font-display text-h3">{t('Your note to the learner')}</h2>
              <p className="mt-2 whitespace-pre-wrap">{e.note}</p>
            </aside>
          )
        )}
      </div>
    </section>
  );
}
