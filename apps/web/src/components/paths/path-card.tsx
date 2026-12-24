import Link from 'next/link';
import type { LearningPathSummary } from '@qademy/shared';
import { formatHours, plural } from '@/lib/course-format';

/** A learning path on a card (FR-CRT-004), with the signed-in person's progress. `heading` fits the page's outline. */
export function PathCard({ path, heading: Heading = 'h2' }: { path: LearningPathSummary; heading?: 'h2' | 'h3' }) {
  return (
    <article className="relative flex h-full flex-col gap-2 rounded-lg border border-border bg-bg p-5 text-text transition-shadow hover:shadow-md">
      <p className="text-caption font-bold tracking-wide text-primary uppercase">Learning path</p>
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
        {plural(path.courses, 'course')}
        {path.minutes > 0 && ` · about ${formatHours(path.minutes)}`} · one certificate
      </p>
      {path.certificateCode ? (
        <p className="text-caption font-semibold text-success-600">Certificate earned</p>
      ) : (
        path.completed > 0 && (
          <p className="text-caption font-semibold">
            {path.completed} of {path.courses} courses completed
          </p>
        )
      )}
    </article>
  );
}
