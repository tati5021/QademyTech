import Link from 'next/link';
import type { LearningPathSummary } from '@qademy/shared';
import { formatHours, plural } from '@/lib/course-format';
import { getT } from '@/lib/i18n';
import { count, hours } from '@/lib/counts';

/** A learning path on a card (FR-CRT-004), with the signed-in person's progress. `heading` fits the page's outline. */
export async function PathCard({ path, heading: Heading = 'h2' }: { path: LearningPathSummary; heading?: 'h2' | 'h3' }) {
  const t = await getT();
  return (
    <article className="relative flex h-full flex-col gap-2 rounded-lg border border-border bg-bg p-5 text-text transition-shadow hover:shadow-md">
      <p className="text-caption font-bold tracking-wide text-primary uppercase">{t('Learning path')}</p>
      <Heading className="font-display text-h4 break-words">
        <Link
          href={`/paths/${path.slug}`}
          className="after:absolute after:inset-0 after:rounded-lg hover:underline hover:underline-offset-3 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus"
        >
          {path.title}
        </Link>
      </Heading>
      <p className="text-body-sm break-words text-text-secondary">{path.summary}</p>
      <p className="mt-auto pt-2 text-caption text-text-secondary">
        {count(t, path.courses, '{n} course', '{n} courses')}
        {path.minutes > 0 && t(' · about {minutes}', { minutes: hours(t, path.minutes) })}{' '}{t('· one certificate')}
      </p>
      {path.certificateCode ? (
        <p className="text-caption font-semibold text-success-600">{t('Certificate earned')}</p>
      ) : (
        path.completed > 0 && (
          <p className="text-caption font-semibold">
            {t('{completed} of {courses} courses completed', { completed: path.completed, courses: path.courses })}
          </p>
        )
      )}
    </article>
  );
}
