'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EXAM_LIMITS } from '@qademy/shared';
import { useT } from '@/components/language';
import { ApiError, apiSend } from '@/lib/api';
import { primaryButton } from '../auth/form-parts';

/** Accept an exam, or refuse it saying why (FR-ADV-005). */
export function ExamDecision({ id }: { id: string }) {
  const t = useT();
  const router = useRouter();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const decide = async (accept: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await apiSend('POST', `/studio/exams/${encodeURIComponent(id)}/decision`, { accept, note });
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiError ? t(e.message) : t('Something went wrong. Please try again.'));
      setBusy(false);
    }
  };
  return (
    <aside aria-labelledby="decide-h" className="flex h-fit flex-col gap-4 rounded-lg border border-border p-5">
      <h2 id="decide-h" className="font-display text-h3">
        {t('Your decision')}
      </h2>
      <p className="text-body-sm text-text-secondary">{t('Is the same person in every photo, alone and looking at the exam? Accepting completes the page for the learner.')}</p>
      <label className="flex flex-col gap-1">
        <span className="text-label">{t('Note to the learner (needed if you don’t accept)')}</span>
        <textarea className="min-h-28 w-full rounded-md border border-border-strong bg-bg px-3 py-2 text-body" maxLength={EXAM_LIMITS.note} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {error && (
        <p role="alert" className="text-body-sm text-danger-600">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primaryButton} disabled={busy} onClick={() => void decide(true)}>
          {t('Accept the exam')}
        </button>
        <button type="button" className="inline-flex h-10 items-center rounded-md border border-border px-4 text-body-sm font-semibold hover:bg-bg-muted disabled:opacity-60" disabled={busy} onClick={() => void decide(false)}>
          {t('Don’t accept')}
        </button>
      </div>
    </aside>
  );
}
