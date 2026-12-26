'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { homePathFor, TwoStepErrorCode, type SessionUser } from '@qademy/shared';
import { ApiError, apiPost } from '@/lib/api';
import { nextQuery } from '@/lib/next-path';
import { ErrorText, inputBase, primaryButton, StatusNote, textLink } from './form-parts';
import { useT } from '@/components/language';

/**
 * Enter the emailed sign-in code (FR-ACC-006), or switch to a backup code. A new code can be sent after a minute. When
 * the sign-in has expired or had too many wrong codes, the form offers to log in again.
 */
export function TwoStepForm({ next, resendInSeconds }: { next: string | null; resendInSeconds: number }) {
  const tx = useT();
  const uid = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [backup, setBackup] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [dead, setDead] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(resendInSeconds);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const failed = (err: unknown) => {
    const e = err instanceof ApiError ? err : null;
    // Expired, or too many wrong codes or sends: this sign-in is over (waiting a minute to resend is not).
    if (e?.body.code === TwoStepErrorCode.EXPIRED || (e?.body.code === TwoStepErrorCode.TOO_MANY && /Log in again/.test(e.message))) setDead(true);
    setError(err instanceof Error ? tx(err.message) : tx('Something went wrong. Please try again.'));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = value.trim();
    if (!v) return setError(backup ? tx('Enter a backup code.') : tx('Enter the 6-digit code from the email.'));
    setError(null);
    setStatus(null);
    setBusy(true);
    try {
      const res = await apiPost<{ user: SessionUser | null; next: string | null }>('/auth/two-step', backup ? { backupCode: v } : { code: v });
      // Full navigation so the header and every server-rendered page pick up the new session.
      window.location.assign(next ?? res.next ?? homePathFor(res.user));
    } catch (err) {
      setBusy(false);
      setValue('');
      failed(err);
      setTimeout(() => inputRef.current?.focus());
    }
  };

  const resend = async () => {
    setError(null);
    setStatus(null);
    try {
      const res = await apiPost<{ email: string; resendInSeconds: number }>('/auth/two-step/resend', {});
      setWait(res.resendInSeconds);
      setStatus(tx('We sent a new code to {email}. Only the newest code works.', { email: res.email }));
    } catch (err) {
      if (err instanceof ApiError && typeof (err.body as { retryAfterSeconds?: number }).retryAfterSeconds === 'number') setWait((err.body as { retryAfterSeconds: number }).retryAfterSeconds);
      failed(err);
    }
  };

  if (dead) {
    return (
      <div className="flex flex-col gap-4">
        {error && <ErrorText id={`${uid}-dead`}>{error}</ErrorText>}
        <Link href={`/login${nextQuery(next)}`} className={`${primaryButton} w-fit`}>
          {tx('Log in again')}
        </Link>
      </div>
    );
  }

  const errId = `${uid}-error`;
  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${uid}-code`} className="text-label">
          {backup ? tx('Backup code') : tx('Sign-in code')}
        </label>
        <input
          ref={inputRef}
          id={`${uid}-code`}
          key={backup ? 'backup' : 'code'}
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          inputMode={backup ? 'text' : 'numeric'}
          autoComplete={backup ? 'off' : 'one-time-code'}
          autoCapitalize="none"
          spellCheck={false}
          maxLength={backup ? 12 : 7}
          placeholder={backup ? 'xxxxx-xxxxx' : '123456'}
          aria-invalid={!!error}
          aria-describedby={error ? errId : undefined}
          className={`${inputBase} ${backup ? '' : 'tracking-[0.3em]'} ${error ? 'border-danger-600' : 'border-border'}`}
        />
        {error && <ErrorText id={errId}>{error}</ErrorText>}
      </div>
      {status && <StatusNote tone="success">{status}</StatusNote>}
      <button type="submit" disabled={busy} className={`${primaryButton} w-full disabled:opacity-60`}>
        {busy ? tx('Checking…') : tx('Log in')}
      </button>
      <div className="flex flex-wrap items-center justify-between gap-3 text-body-sm">
        {backup ? (
          <span className="text-text-secondary">{tx('Each backup code works once.')}</span>
        ) : wait > 0 ? (
          <span className="text-text-secondary" aria-live="polite">
            {tx('Send a new code in {wait} s', { wait })}
          </span>
        ) : (
          <button type="button" onClick={() => void resend()} className={`font-bold ${textLink}`}>
            {tx('Send a new code')}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setBackup((b) => !b);
            setValue('');
            setError(null);
            setStatus(null);
          }}
          className={`font-bold ${textLink}`}
        >
          {backup ? tx('Use the emailed code') : tx('Use a backup code')}
        </button>
      </div>
      <p className="text-caption text-text-secondary">
        {tx('Can’t reach your email and have no backup codes? Contact Qademy support: after checking it’s you, they can turn off two-step sign-in.')}
      </p>
    </form>
  );
}
