'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { formatInZone, MODERATION_REASON_TEXT, REVIEW_LIMITS, type CourseReview, type CourseReviews } from '@qademy/shared';
import { ApiError, apiSend } from '@/lib/api';
import { useTimeZone } from '../time-zone';
import { ReportButton } from './report-button';
import { useT } from '@/components/language';
import { dated } from '@/lib/counts';

const quiet = 'inline-flex h-11 items-center rounded-md px-3 text-button text-primary hover:bg-bg-subtle disabled:cursor-wait disabled:opacity-60';
const errorText = (err: unknown) => (err instanceof ApiError || err instanceof Error ? err.message : 'Something went wrong. Please try again.');

/**
 * The instructor's public reply under a review (FR-INS-014). The course's instructor (`canReply`) writes it, edits it or
 * deletes it here; others who are signed in (`canReport`) can report it (FR-COM-006). `base` is the course's reviews
 * path in the API, such as /catalog/courses/python/reviews.
 */
export function ReviewReply({
  base,
  review,
  canReply,
  canReport,
  onSaved,
}: {
  base: string;
  review: CourseReview;
  canReply: boolean;
  canReport: boolean;
  onSaved: (next: CourseReviews) => void;
}) {
  const t = useT();
  const id = useId();
  const timeZone = useTimeZone();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [text, setText] = useState(review.reply?.body ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const path = `${base}/${encodeURIComponent(review.id)}/reply`;
  const reply = review.reply;

  useEffect(() => {
    if (editing) box.current?.focus();
  }, [editing]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return setError(t('Write your reply.'));
    if (body.length > REVIEW_LIMITS.reply) return setError(t('Keep your reply to {reply} characters.', { reply: REVIEW_LIMITS.reply.toLocaleString('en-IN') }));
    setBusy(true);
    setError(null);
    try {
      onSaved(await apiSend<CourseReviews>('PUT', path, { body }));
      setEditing(false);
    } catch (err) {
      setError(t(errorText(err)));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      onSaved(await apiSend<CourseReviews>('DELETE', path));
      setConfirming(false);
      setText('');
    } catch (err) {
      setError(t(errorText(err)));
    } finally {
      setBusy(false);
    }
  };

  if (editing)
    return (
      <form onSubmit={save} noValidate className="mt-3 flex max-w-2xl flex-col gap-2 border-l-2 border-primary pl-4" aria-labelledby={`${id}-h`}>
        <h4 id={`${id}-h`} className="text-label">
          {reply ? t('Edit your reply') : t('Reply to {name}', { name: review.author.name })}
        </h4>
        <label htmlFor={`${id}-body`} className="sr-only">
          {t('Your reply')}
        </label>
        <textarea
          ref={box}
          id={`${id}-body`}
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-describedby={`${id}-hint`}
          aria-invalid={!!error}
          className="rounded-md border border-border-strong bg-bg px-3 py-2 text-body"
        />
        <p id={`${id}-hint`} className={`text-caption ${text.length > REVIEW_LIMITS.reply ? 'text-danger-600' : 'text-text-secondary'}`}>
          {t('Everyone can read your reply under the review, with your name. {text} / {reply}', { text: text.length.toLocaleString('en-IN'), reply: REVIEW_LIMITS.reply.toLocaleString('en-IN') })}
        </p>
        {error && (
          <p role="alert" className="text-body-sm text-danger-600">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy} aria-busy={busy} className="inline-flex h-11 items-center rounded-md bg-primary px-5 text-button text-on-primary hover:bg-primary-hover disabled:cursor-wait disabled:opacity-70">
            {busy ? t('Saving…') : reply ? t('Save reply') : t('Post reply')}
          </button>
          <button
            type="button"
            className={quiet}
            disabled={busy}
            onClick={() => {
              setEditing(false);
              setText(reply?.body ?? '');
              setError(null);
            }}
          >
            {t('Cancel')}
          </button>
        </div>
      </form>
    );

  return (
    <>
      {reply && (
        <div className="mt-3 max-w-3xl border-l-2 border-primary pl-4" aria-label={t('Reply from the instructor to {name}', { name: review.author.name })} role="group">
          {reply.hidden && (
            <p className="mb-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-body-sm text-amber-900">
              {t('A moderator hid your reply: it was found to be {n}. Learners can’t see it. You can delete it and write a new one.', { n: t(MODERATION_REASON_TEXT[reply.hidden.reason]) })}
            </p>
          )}
          <p className="text-body-sm font-semibold text-text">
            {reply.author?.name ?? t('The instructor')} <span className="font-normal text-text-secondary">{t('· Instructor’s reply')}</span>
          </p>
          <p className="text-caption text-text-secondary">
            {dated(t, formatInZone(reply.createdAt, 'longDate', timeZone))}
            {reply.editedAt && ' ' + t('· edited')}
          </p>
          <p className="mt-1 text-body break-words whitespace-pre-line">{reply.body}</p>
          {canReport && !canReply && !reply.hidden && <ReportButton path={`${path}/report`} what="instructor’s reply" />}
        </div>
      )}
      {canReply && (
        <div className="mt-1 flex flex-wrap items-center gap-1">
          {confirming ? (
            <>
              <span className="text-body-sm">{t('Delete your reply?')}</span>
              <button type="button" disabled={busy} onClick={remove} className={`${quiet} font-semibold text-danger-600`}>
                {t('Yes, delete it')}
              </button>
              <button type="button" disabled={busy} onClick={() => setConfirming(false)} className={quiet}>
                {t('Keep it')}
              </button>
            </>
          ) : reply ? (
            <>
              {!reply.hidden && (
                <button type="button" onClick={() => setEditing(true)} className={quiet} aria-label={t('Edit reply to {name}', { name: review.author.name })}>
                  {t('Edit reply')}
                </button>
              )}
              <button type="button" onClick={() => setConfirming(true)} className={`${quiet} text-danger-600`} aria-label={t('Delete reply to {name}', { name: review.author.name })}>
                {t('Delete reply')}
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setEditing(true)} className={quiet} aria-label={t('Reply to {name}’s review', { name: review.author.name })}>
              {t('Reply')}
            </button>
          )}
          {error && !editing && (
            <p role="alert" className="w-full text-body-sm text-danger-600">
              {error}
            </p>
          )}
        </div>
      )}
    </>
  );
}
