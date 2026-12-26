'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { formatInZone, MODERATION_REASON_TEXT, REVIEW_LIMITS, type CourseReview, type CourseReviews as Reviews } from '@qademy/shared';
import { ReportButton } from '@/components/community/report-button';
import { ReviewReply } from '@/components/community/review-reply';
import { Stars } from '@/components/home/course-card';
import { ApiError, apiSend } from '@/lib/api';
import { primaryButton } from '../auth/form-parts';
import { useTimeZone } from '../time-zone';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';
import { dated } from '@/lib/counts';

const secondaryButton =
  'inline-flex h-11 items-center rounded-md border border-border-strong px-5 text-button text-text hover:bg-bg-subtle disabled:cursor-wait disabled:opacity-60';
const quietButton =
  'inline-flex h-11 items-center rounded-md px-4 text-button text-primary hover:bg-bg-subtle disabled:cursor-wait disabled:opacity-60';
const errorText = (err: unknown) =>
  err instanceof ApiError || err instanceof Error
    ? err.message
    : 'Something went wrong. Please try again.';
const RATING_WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];
/**
 * The Reviews section of a course page (FR-COM-002, FR-DSC-004): the rating, how many reviews give each number of
 * stars, the learner's own review (to write, change or delete), and everyone else's, newest first. Under each review is
 * the instructor's reply, which the course's instructor writes, changes or deletes here (FR-INS-014).
 */
export function CourseReviews({ slug, initial }: { slug: string; initial: Reviews }) {
  const t = useT();
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [more, setMore] = useState<CourseReview[]>([]);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const base = `/catalog/courses/${encodeURIComponent(slug)}/reviews`;

  const updated = (next: Reviews) => {
    setData(next);
    setMore([]);
    setCursor(next.nextCursor);
    router.refresh(); // the rating at the top of the page
  };

  const loadMore = async () => {
    if (!cursor) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const next = await apiSend<Reviews>('GET', `${base}?cursor=${encodeURIComponent(cursor)}`);
      setMore((m) => [...m, ...next.reviews]);
      setCursor(next.nextCursor);
    } catch (err) {
      setMoreError(errorText(err));
    } finally {
      setLoadingMore(false);
    }
  };

  const others = [...data.reviews, ...more];
  return (
    <section id="reviews" aria-labelledby="reviews-h" className="scroll-mt-4">
      <h2 id="reviews-h" className="font-display text-h3">
        {t('Reviews')}
      </h2>
      <Summary data={data} />

      <div className="mt-6">
        {data.mine ? (
          <MyReview base={base} review={data.mine} onSaved={updated} />
        ) : data.canReview ? (
          <ReviewForm base={base} onSaved={updated} />
        ) : data.blocker === 'sign-in' ? (
          <p className="text-body text-text-secondary">
            {rich(t, '{link} to review this course once you are enrolled.', { link: <Link
              href={`/login?next=${encodeURIComponent(`/courses/${slug}#reviews`)}`}
              className="font-semibold text-primary underline underline-offset-2"
            >
              {t('Log in')}
            </Link> })}
          </p>
        ) : data.blocker === 'enrol' ? (
          <p className="text-body text-text-secondary">
            {t('Enrol in this course to rate and review it.')}
          </p>
        ) : null}
      </div>

      {others.length > 0 && (
        <ul
          className="mt-6 flex flex-col divide-y divide-border border-y border-border"
          aria-label={t('Reviews from learners')}
        >
          {others.map((r) => (
            <li key={r.id} id={`review-${r.id}`} className="scroll-mt-20 py-5">
              <ReviewView review={r} />
              {/* Anyone signed in can report someone else's review (FR-COM-006). */}
              {data.blocker !== 'sign-in' && (
                <div className="mt-1 pl-10">
                  <ReportButton path={`${base}/${encodeURIComponent(r.id)}/report`} what={`review by ${r.author.name}`} />
                </div>
              )}
              <div className="pl-13">
                <ReviewReply base={base} review={r} canReply={data.canReply} canReport={data.blocker !== 'sign-in'} onSaved={updated} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {cursor && (
        <div className="mt-4">
          <button
            type="button"
            className={secondaryButton}
            onClick={loadMore}
            disabled={loadingMore}
          >
            {loadingMore ? t('Loading…') : t('Show more reviews')}
          </button>
          {moreError && (
            <p role="alert" className="mt-2 text-body-sm text-danger-600">
              {moreError}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function Summary({ data }: { data: Reviews }) {
  const t = useT();
  if (data.ratingCount === 0) {
    return (
      <p className="mt-3 text-body text-text-secondary">
        {t('No reviews yet.')}{data.canReview && !data.mine ? ' ' + t('Be the first to review this course.') : ''}
      </p>
    );
  }
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-10 gap-y-4">
      <div className="flex flex-col items-start">
        <p className="font-display text-display leading-none text-amber-600">
          {data.ratingAvg.toFixed(1)}
        </p>
        <Stars rating={data.ratingAvg} size={18} />
        <p className="mt-1 text-body-sm text-text-secondary">
          {t('Course rating · {ratingCount}', { ratingCount: data.ratingCount.toLocaleString('en-IN') })}{' '}
          {data.ratingCount === 1 ? t('rating') : t('ratings')}
        </p>
      </div>
      <table className="text-body-sm">
        <caption className="sr-only">{t('How many ratings give each number of stars')}</caption>
        <tbody>
          {[5, 4, 3, 2, 1].map((n) => {
            const count = data.breakdown[n - 1];
            const pct = Math.round((count / data.ratingCount) * 100);
            return (
              <tr key={n}>
                <th
                  scope="row"
                  className="pr-3 text-left font-normal whitespace-nowrap text-text-secondary"
                >
                  {n} {n === 1 ? t('star') : t('stars')}
                </th>
                <td className="w-40 py-1 sm:w-56">
                  <span
                    className="block h-2 overflow-hidden rounded-full bg-bg-muted"
                    aria-hidden="true"
                  >
                    <span
                      className="block h-full rounded-full bg-amber-600"
                      style={{ width: `${pct}%` }}
                    />
                  </span>
                </td>
                <td className="pl-3 text-right text-text-secondary tabular-nums">{pct}%</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ReviewView({ review, own }: { review: CourseReview; own?: boolean }) {
  const t = useT();
  const timeZone = useTimeZone();
  return (
    <article className="flex gap-3">
      {review.author.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- a small square photo already sized by the API
        <img
          src={review.author.avatarUrl}
          alt=""
          width={40}
          height={40}
          className="size-10 shrink-0 rounded-full object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-bg-muted font-semibold text-text"
        >
          {review.author.name.charAt(0)}
        </span>
      )}
      <div className="min-w-0">
        <p className="font-semibold text-text">{own ? t('Your review') : review.author.name}</p>
        <p className="flex flex-wrap items-center gap-x-2 text-body-sm text-text-secondary">
          <span role="img" aria-label={t('{rating} out of 5 stars', { rating: review.rating })}>
            <Stars rating={review.rating} />
          </span>
          <span>
            {dated(t, formatInZone(review.createdAt, 'longDate', timeZone))}
            {review.editedAt && ' ' + t('· edited')}
          </span>
        </p>
        {review.body && (
          <p className="mt-2 max-w-3xl text-body break-words whitespace-pre-line">{review.body}</p>
        )}
      </div>
    </article>
  );
}

function MyReview({
  base,
  review,
  onSaved,
}: {
  base: string;
  review: CourseReview;
  onSaved: (r: Reviews) => void;
}) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (editing)
    return (
      <ReviewForm
        base={base}
        existing={review}
        onSaved={(next) => {
          setEditing(false);
          onSaved(next);
        }}
        onCancel={() => setEditing(false)}
      />
    );

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      onSaved(await apiSend<Reviews>('DELETE', `${base}/mine`));
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg border border-border bg-bg-subtle p-4">
      {review.hidden && (
        <p className="mb-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-body-sm text-amber-900">
          {t('A moderator hid your review: it was found to be {n}. Others can’t see it, and it doesn’t count in the course’s rating. You can still change or delete it.', { n: t(MODERATION_REASON_TEXT[review.hidden.reason]) })}
        </p>
      )}
      <ReviewView review={review} own />
      <div className="pl-13">
        <ReviewReply base={base} review={review} canReply={false} canReport onSaved={onSaved} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {confirming ? (
          <>
            <span className="text-body-sm text-text">{t('Delete your review?')}</span>
            <button type="button" className={secondaryButton} disabled={busy} onClick={remove}>
              {t('Yes, delete it')}
            </button>
            <button
              type="button"
              className={quietButton}
              disabled={busy}
              onClick={() => setConfirming(false)}
            >
              {t('Keep it')}
            </button>
          </>
        ) : (
          <>
            <button type="button" className={secondaryButton} onClick={() => setEditing(true)}>
              {t('Edit your review')}
            </button>
            <button type="button" className={quietButton} onClick={() => setConfirming(true)}>
              {t('Delete')}
            </button>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-body-sm text-danger-600">
          {error}
        </p>
      )}
    </div>
  );
}

function ReviewForm({
  base,
  existing,
  onSaved,
  onCancel,
}: {
  base: string;
  existing?: CourseReview;
  onSaved: (r: Reviews) => void;
  onCancel?: () => void;
}) {
  const t = useT();
  const uid = useId();
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [hover, setHover] = useState(0);
  const [body, setBody] = useState(existing?.body ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shown = hover || rating;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rating) return setError(t('Choose from 1 to 5 stars.'));
    if (body.length > REVIEW_LIMITS.body)
      return setError(
        t('Keep your review to {body} characters.', { body: REVIEW_LIMITS.body.toLocaleString('en-IN') }),
      );
    setBusy(true);
    setError(null);
    try {
      onSaved(await apiSend<Reviews>('PUT', `${base}/mine`, { rating, body }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      className="flex max-w-2xl flex-col gap-4 rounded-lg border border-border p-4"
      aria-labelledby={`${uid}-h`}
    >
      <h3 id={`${uid}-h`} className="font-display text-h4">
        {existing ? t('Edit your review') : t('Rate this course')}
      </h3>
      <fieldset>
        <legend className="text-label">{t('Your rating')}</legend>
        <div className="mt-1 flex items-center gap-3">
          <div className="flex" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className="cursor-pointer p-0.5" onMouseEnter={() => setHover(n)}>
                <input
                  type="radio"
                  name={`${uid}-rating`}
                  value={n}
                  checked={rating === n}
                  onChange={() => setRating(n)}
                  className="peer sr-only"
                />
                <span className="sr-only">
                  {n} {n === 1 ? t('star') : t('stars')}, {t(RATING_WORDS[n])}
                </span>
                <svg
                  aria-hidden="true"
                  width={32}
                  height={32}
                  viewBox="0 0 24 24"
                  className={`rounded-sm peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary ${n <= shown ? 'text-rating' : 'text-border-strong'}`}
                >
                  <path
                    d="M12 2.5l2.94 5.96 6.56.95-4.75 4.63 1.12 6.54L12 17.5l-5.87 3.08 1.12-6.54L2.5 9.41l6.56-.95L12 2.5z"
                    fill={n <= shown ? 'currentColor' : 'none'}
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                </svg>
              </label>
            ))}
          </div>
          <span className="text-body-sm text-text-secondary" aria-hidden="true">
            {shown ? t(RATING_WORDS[shown]) : t('Choose 1 to 5 stars')}
          </span>
        </div>
      </fieldset>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-body`} className="text-label">
          {rich(t, 'Your review {span}', { span: <span className="font-normal text-text-secondary">{t('(optional)')}</span> })}
        </label>
        <textarea
          id={`${uid}-body`}
          rows={5}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          aria-describedby={`${uid}-count`}
          placeholder={t('What did you like, and what could be better? Other learners will see this with your first name.')}
          className="rounded-md border border-border-strong bg-bg px-3 py-2 text-body text-text placeholder:text-text-secondary focus:border-primary focus:outline-2 focus:outline-primary/30"
        />
        <span
          id={`${uid}-count`}
          className={`text-body-sm ${body.length > REVIEW_LIMITS.body ? 'text-danger-600' : 'text-text-secondary'}`}
        >
          {body.length.toLocaleString('en-IN')} / {REVIEW_LIMITS.body.toLocaleString('en-IN')}
        </span>
      </div>
      {error && (
        <p role="alert" className="text-body-sm text-danger-600">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          className={`${primaryButton} disabled:cursor-wait disabled:opacity-60`}
          disabled={busy}
        >
          {busy ? t('Saving…') : existing ? t('Save changes') : t('Post review')}
        </button>
        {onCancel && (
          <button type="button" className={quietButton} disabled={busy} onClick={onCancel}>
            {t('Cancel')}
          </button>
        )}
      </div>
    </form>
  );
}
