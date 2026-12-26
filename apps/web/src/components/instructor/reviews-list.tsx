'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { formatInZone, type InstructorReviews } from '@qademy/shared';
import { ReviewReply } from '@/components/community/review-reply';
import { Stars } from '@/components/home/course-card';
import { apiSend } from '@/lib/api';
import { useTimeZone } from '../time-zone';
import { useT } from '@/components/language';
import { count, dated } from '@/lib/counts';

const plural = (n: number, w: string) => `${n.toLocaleString('en-IN')} ${w}${n === 1 ? '' : 's'}`;

/** Instructor › Reviews (FR-INS-014): choose a course, read its reviews and reply to them, those without a reply first. */
export function InstructorReviewsList({ initial, course }: { initial: InstructorReviews; course: string | null }) {
  const t = useT();
  const id = useId();
  const router = useRouter();
  const timeZone = useTimeZone();
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const query = course ? `course=${encodeURIComponent(course)}` : '';

  // After a reply changes, the list is read again, so the order and the counts follow.
  const reload = async () => {
    try {
      setData(await apiSend<InstructorReviews>('GET', `/studio/reviews${query ? `?${query}` : ''}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Something went wrong. Please try again.'));
    }
  };

  const more = async () => {
    if (!data.nextCursor) return;
    setBusy(true);
    setError('');
    try {
      const next = await apiSend<InstructorReviews>('GET', `/studio/reviews?${query ? `${query}&` : ''}cursor=${encodeURIComponent(data.nextCursor)}`);
      setData((d) => ({ ...next, reviews: [...d.reviews, ...next.reviews.filter((r) => !d.reviews.some((m) => m.id === r.id))] }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Something went wrong. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  if (data.courses.length === 0)
    return <p className="mt-8 text-body text-text-secondary">{t('Once one of your courses is published and learners review it, their reviews show here.')}</p>;

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-end gap-4">
        <div className="max-w-md">
          <label htmlFor={`${id}-course`} className="text-label">
            {t('Course')}
          </label>
          <select
            id={`${id}-course`}
            value={course ?? ''}
            onChange={(e) => router.push(e.target.value ? `/instructor/reviews?course=${encodeURIComponent(e.target.value)}` : '/instructor/reviews')}
            className="mt-1 h-11 w-full rounded-md border border-border-strong bg-bg px-3 text-body"
          >
            <option value="">{t('All courses')}</option>
            {data.courses.map((c) => (
              <option key={c.slug} value={c.slug}>
                {t('{title} ({reviews}, {unreplied} without a reply)', { title: c.title, reviews: count(t, c.reviews, '{n} review', '{n} reviews'), unreplied: c.unreplied.toLocaleString('en-IN') })}
              </option>
            ))}
          </select>
        </div>
        <p role="status" className="pb-2 text-body-sm text-text-secondary">
          {data.unreplied === 0 ? t('You’ve replied to every review.') : t('{unreplied} without a reply.', { unreplied: count(t, data.unreplied, '{n} review', '{n} reviews') })}
        </p>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-body-sm text-danger-600">
          {error}
        </p>
      )}

      {data.reviews.length === 0 ? (
        <p className="mt-8 text-body text-text-secondary">{t('No reviews yet.')}</p>
      ) : (
        <ul className="mt-6 flex flex-col gap-4">
          {data.reviews.map((r) => (
            <li key={r.id}>
              <article aria-labelledby={`${id}-${r.id}`} className="rounded-lg border border-border p-4">
                <h2 id={`${id}-${r.id}`} className="text-body font-semibold">
                  {r.author.name} <span className="font-normal text-text-secondary">{t('on')}</span>{' '}
                  <Link href={`/courses/${r.course.slug}#review-${r.id}`} className="text-primary underline underline-offset-2 hover:text-primary-hover">
                    {r.course.title}
                  </Link>
                </h2>
                <p className="flex flex-wrap items-center gap-x-2 text-body-sm text-text-secondary">
                  <span role="img" aria-label={t('{rating} out of 5 stars', { rating: r.rating })}>
                    <Stars rating={r.rating} />
                  </span>
                  <span>
                    {dated(t, formatInZone(r.createdAt, 'longDate', timeZone))}
                    {r.editedAt && ' ' + t('· edited')}
                  </span>
                  {!r.reply && <span className="rounded-full bg-amber-50 px-2 text-caption font-semibold text-amber-900">{t('No reply yet')}</span>}
                </p>
                {r.body ? (
                  <p className="mt-2 max-w-3xl text-body break-words whitespace-pre-line">{r.body}</p>
                ) : (
                  <p className="mt-2 text-body-sm text-text-secondary">{t('A rating with no written review.')}</p>
                )}
                <ReviewReply base={`/catalog/courses/${encodeURIComponent(r.course.slug)}/reviews`} review={r} canReply canReport={false} onSaved={() => void reload()} />
              </article>
            </li>
          ))}
        </ul>
      )}
      {data.nextCursor && (
        <button
          type="button"
          onClick={more}
          disabled={busy}
          className="mt-4 inline-flex h-11 items-center rounded-md border border-border-strong px-5 text-button text-text hover:bg-bg-subtle disabled:cursor-wait disabled:opacity-60"
        >
          {busy ? t('Loading…') : t('Show more reviews')}
        </button>
      )}
    </div>
  );
}
