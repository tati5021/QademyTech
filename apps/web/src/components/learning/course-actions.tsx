import Link from 'next/link';
import type { CourseLearningState } from '@qademy/shared';
import { EnrolButton } from './enrol-button';

const primary = 'block w-full rounded-md bg-primary px-4 py-3 text-center text-button text-on-primary transition-colors hover:bg-primary-hover';
const secondary =
  'block w-full rounded-md border border-border-strong px-4 py-3 text-center text-button text-text transition-colors hover:bg-bg-muted';

/** A progress bar with its percentage, for an enrolled learner. */
export function ProgressBar({ pct, label = true }: { pct: number; label?: boolean }) {
  return (
    <div>
      <div className="h-2 overflow-hidden rounded-full bg-bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Course progress">
        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
      </div>
      {label && <p className="mt-1 text-caption text-text-secondary">{pct}% complete</p>}
    </div>
  );
}

/**
 * The course page's call to action, by enrolment state:
 * enrolled → Continue; free → Enrol (or Log in to enrol); paid → Buy (payments coming soon). Everyone can preview.
 */
export function CourseActions({ slug, state, priceLabel }: { slug: string; state: CourseLearningState | null; priceLabel: string }) {
  const previews = state?.previewPageIds.length ?? 0;
  const preview = previews > 0 && (
    <Link href={`/learn/${slug}`} className={secondary}>
      Preview the course
    </Link>
  );

  if (state?.enrolled) {
    const started = state.progressPct > 0 || state.completedPageIds.length > 0;
    return (
      <div className="flex flex-col gap-3">
        <ProgressBar pct={state.progressPct} />
        <Link href={`/learn/${slug}`} className={primary}>
          {state.completedAt ? 'Review the course' : started ? 'Continue learning' : 'Start learning'}
        </Link>
        <p className="text-caption text-text-secondary">{state.completedAt ? 'You have completed this course.' : 'You are enrolled in this course.'}</p>
      </div>
    );
  }

  if (state?.free !== false) {
    return (
      <div className="flex flex-col gap-3">
        {state?.signedIn ? (
          <EnrolButton slug={slug} className="w-full" />
        ) : (
          <Link href={`/login?next=${encodeURIComponent(`/courses/${slug}`)}`} className={primary}>
            Log in to enrol for free
          </Link>
        )}
        {preview}
        {!state?.signedIn && (
          <p className="text-caption text-text-secondary">
            New to Qademy?{' '}
            <Link href={`/signup?next=${encodeURIComponent(`/courses/${slug}`)}`} className="font-semibold text-primary underline underline-offset-3">
              Create a free account
            </Link>
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <button type="button" disabled aria-describedby="buy-note" className={`${primary} cursor-not-allowed opacity-60 hover:bg-primary`}>
        Buy for {priceLabel}
      </button>
      {preview}
      <p id="buy-note" className="text-caption text-text-secondary">
        Payments are coming soon.{previews > 0 && ` Until then you can read the first ${previews} pages for free.`}
      </p>
    </div>
  );
}
