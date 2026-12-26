'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { passes, SUBMISSION_LIMITS, type SubmissionDetail } from '@qademy/shared';
import { ApiError, apiSend } from '@/lib/api';
import { primaryButton } from '../auth/form-parts';
import { useT } from '@/components/language';

const field =
  'w-full rounded-md border border-border-strong bg-bg px-3 py-2 text-body text-text placeholder:text-text-secondary focus:border-primary focus:outline-2 focus:outline-primary/30';

/** Grade a piece of work with feedback, or send it back saying what to change (FR-INS-016). */
export function GradeForm({ submission: s }: { submission: SubmissionDetail }) {
  const t = useT();
  const router = useRouter();
  const a = s.assignmentInfo;
  const [score, setScore] = useState(s.score === null ? '' : String(s.score));
  const [feedback, setFeedback] = useState(s.feedback ?? '');
  const [busy, setBusy] = useState<'grade' | 'return' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const n = score === '' ? null : Number(score);
  const valid = n !== null && Number.isInteger(n) && n >= 0 && n <= a.points;

  const act = async (kind: 'grade' | 'return') => {
    setError(null);
    setDone(null);
    setBusy(kind);
    try {
      await apiSend('POST', `/studio/submissions/${encodeURIComponent(s.id)}/${kind}`, kind === 'grade' ? { score: n, feedback } : { feedback });
      setDone(kind === 'grade' ? t('Graded. The learner has been told.') : t('Sent back. The learner has been told what to change.'));
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : t('Something went wrong. Please try again.'));
    } finally {
      setBusy(null);
    }
  };

  if (s.status === 'RETURNED')
    return (
      <aside className="h-fit rounded-lg border border-border p-5 text-body-sm">
        <h2 className="font-display text-h3">{t('Sent back')}</h2>
        <p className="mt-2 text-text-secondary">{t('You asked for changes; you can grade the work once the learner hands it in again.')}</p>
        {s.feedback && <p className="mt-3 whitespace-pre-wrap rounded-md bg-bg-subtle px-3 py-2">{s.feedback}</p>}
        {done && (
          <p role="status" className="mt-3 text-success-600">
            {done}
          </p>
        )}
      </aside>
    );

  return (
    <form
      className="flex h-fit flex-col gap-4 rounded-lg border border-border p-5"
      aria-labelledby="grade-h"
      onSubmit={(e) => {
        e.preventDefault();
        void act('grade');
      }}
    >
      <h2 id="grade-h" className="font-display text-h3">
        {s.status === 'GRADED' ? t('Change the grade') : t('Grade')}
      </h2>
      <label className="flex flex-col gap-1">
        <span className="text-label">{t('Points (0 to {points})', { points: a.points })}</span>
        <input type="number" min={0} max={a.points} step={1} className={`${field} max-w-32`} value={score} onChange={(e) => setScore(e.target.value)} />
        <span className="text-caption text-text-secondary">
          {valid ? (passes(n!, a.points, a.pass) ? 'Passes' : 'Doesn’t pass') + ' · ' : ''}{t('The pass mark is {pass}% ({ceil} points)', { pass: a.pass, ceil: Math.ceil((a.pass * a.points) / 100) })}
        </span>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-label">{t('Feedback')}</span>
        <textarea
          className={`${field} min-h-40`}
          maxLength={SUBMISSION_LIMITS.feedback}
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder={t('What works well, and what would make it better')}
        />
      </label>
      {error && (
        <p role="alert" className="text-body-sm text-danger-600">
          {error}
        </p>
      )}
      {done && (
        <p role="status" className="text-body-sm text-success-600">
          {done}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primaryButton} disabled={!!busy || !valid}>
          {busy === 'grade' ? t('Saving…') : s.status === 'GRADED' ? t('Save the grade') : t('Give this grade')}
        </button>
        <button
          type="button"
          className="inline-flex h-10 items-center rounded-md border border-border px-4 text-body-sm font-semibold hover:bg-bg-muted disabled:opacity-60"
          disabled={!!busy}
          onClick={() => void act('return')}
          title={t('Write what to change in the feedback')}
        >
          {busy === 'return' ? t('Sending…') : t('Send back for changes')}
        </button>
      </div>
      <p className="text-caption text-text-secondary">{t('To send the work back, write what to change in the feedback.')}</p>
    </form>
  );
}
