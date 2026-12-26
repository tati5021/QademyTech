'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { MODERATION_LIMITS, REPORT_REASON_LABEL, REPORT_REASONS, type ReportReason } from '@qademy/shared';
import { ApiError, apiSend } from '@/lib/api';
import { useT } from '@/components/language';

const quiet = 'inline-flex h-11 items-center rounded-md px-3 text-button text-text-secondary hover:bg-bg-subtle hover:text-text disabled:cursor-wait disabled:opacity-60';

/**
 * Report a review, question or answer as inappropriate (FR-COM-006): a Report button that opens a short form in place,
 * with the reason and optional details. Once sent, it says so; a moderator decides what happens (FR-ADM-005).
 */
export function ReportButton({ path, what }: { path: string; what: string }) {
  const t = useT();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field: 'reason' | 'details' | null; message: string } | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const first = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) first.current?.focus();
  }, [open]);

  if (done)
    return (
      <p role="status" className="py-2 text-body-sm text-text-secondary">
        {done}
      </p>
    );

  if (!open)
    return (
      <button ref={opener} type="button" className={quiet} onClick={() => setOpen(true)} aria-label={t('Report this {what}', { what: t(what) })}>
        {t('Report')}
      </button>
    );

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason) return setError({ field: 'reason', message: t('Choose why you are reporting it.') });
    if (reason === 'other' && details.trim().length < MODERATION_LIMITS.detailsMin)
      return setError({ field: 'details', message: t('Say what is wrong, in at least {detailsMin} characters.', { detailsMin: MODERATION_LIMITS.detailsMin }) });
    setBusy(true);
    setError(null);
    try {
      await apiSend('POST', path, { reason, details: details.trim() || null });
      setDone(t('Reported. Thanks: a moderator will look at it.'));
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) setDone(t(err.message));
      else
        setError({
          field: err instanceof ApiError ? (((err.body as { field?: string }).field as 'reason' | 'details' | undefined) ?? null) : null,
          message: err instanceof Error ? err.message : t('Something went wrong. Please try again.'),
        });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={send} noValidate className="my-2 w-full max-w-md rounded-md border border-border bg-bg p-3" aria-label={t('Report this {what}', { what: t(what) })}>
      <fieldset aria-describedby={error?.field === 'reason' ? `${id}-err` : undefined}>
        <legend className="text-label">{t('What’s wrong with this {what}?', { what: t(what) })}</legend>
        <div className="mt-1 flex flex-col">
          {REPORT_REASONS.map((r, i) => (
            <label key={r} className="flex min-h-8 items-center gap-2 text-body-sm">
              <input ref={i === 0 ? first : undefined} type="radio" name={`${id}-reason`} checked={reason === r} onChange={() => setReason(r)} className="accent-primary" />
              {t(REPORT_REASON_LABEL[r])}
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor={`${id}-details`} className="mt-2 block text-label">
        {t('Details')}{' '}{reason === 'other' ? '' : <span className="font-normal text-text-secondary">{t('(optional)')}</span>}
      </label>
      <textarea
        id={`${id}-details`}
        rows={2}
        maxLength={MODERATION_LIMITS.detailsMax}
        value={details}
        onChange={(e) => setDetails(e.target.value)}
        aria-invalid={error?.field === 'details'}
        aria-describedby={error?.field === 'details' ? `${id}-err` : undefined}
        className="mt-1 w-full rounded-md border border-border-strong bg-bg px-3 py-2 text-body-sm"
      />
      {error && (
        <p id={`${id}-err`} role="alert" className="mt-1 text-body-sm text-danger-600">
          {error.message}
        </p>
      )}
      <p className="mt-1 text-caption text-text-secondary">{t('Moderators see your report; the author isn’t told who sent it.')}</p>
      <div className="mt-2 flex gap-2">
        <button type="submit" disabled={busy} aria-busy={busy} className="inline-flex h-11 items-center rounded-md bg-primary px-4 text-button text-on-primary hover:bg-primary-hover disabled:cursor-wait disabled:opacity-70">
          {busy ? t('Sending…') : t('Send report')}
        </button>
        <button
          type="button"
          className={quiet}
          onClick={() => {
            setOpen(false);
            setError(null);
            setTimeout(() => opener.current?.focus(), 0);
          }}
        >
          {t('Cancel')}
        </button>
      </div>
    </form>
  );
}
