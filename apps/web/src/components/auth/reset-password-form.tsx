'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { failedPasswordRules, PasswordErrorCode } from '@qademy/shared';
import { ApiError, apiPost } from '@/lib/api';
import { ArrowRightIcon, CheckIcon, EyeIcon, EyeOffIcon } from '../icons';
import { ErrorText, inputBase, PasswordRulesList, textLink } from './form-parts';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';

const fullButton =
  'flex h-12 w-full items-center justify-between rounded-md bg-primary px-4 text-button text-on-primary transition-colors hover:bg-primary-hover disabled:cursor-wait disabled:opacity-70';

type Phase = 'checking' | 'invalid' | 'form' | 'done';

/** Step 2 of resetting a password: check the emailed link, then choose a new password that meets every rule. */
export function ResetPasswordForm({ token }: { token: string }) {
  const t = useT();
  const uid = useId();
  const [phase, setPhase] = useState<Phase>(token ? 'checking' : 'invalid');
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<{ field: 'password' | 'confirm' | 'form'; message: string } | null>(null);
  const [serverFailed, setServerFailed] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const pwRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    apiPost<{ valid: boolean; email?: string }>('/auth/password/reset/check', { token })
      .then((r) => {
        if (cancelled) return;
        setAccount(r.email ?? '');
        setPhase(r.valid ? 'form' : 'invalid');
      })
      .catch(() => !cancelled && setPhase('invalid'));
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (phase === 'form') pwRef.current?.focus();
    if (phase === 'done') doneRef.current?.focus();
  }, [phase]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (failedPasswordRules(password).length) {
      setError({ field: 'password', message: t('Your new password doesn’t meet all the rules below yet.') });
      return pwRef.current?.focus();
    }
    if (confirm !== password) {
      setError({ field: 'confirm', message: t('The passwords don’t match.') });
      return confirmRef.current?.focus();
    }
    setError(null);
    setBusy(true);
    try {
      await apiPost('/auth/password/reset', { token, password });
      setPhase('done');
    } catch (err) {
      if (err instanceof ApiError && err.body.code === PasswordErrorCode.TOKEN_INVALID) {
        setPhase('invalid');
      } else if (err instanceof ApiError && (err.body.code === PasswordErrorCode.REUSED || err.body.code === PasswordErrorCode.RULES)) {
        setServerFailed(err.body.failed ?? []);
        setError({ field: 'password', message: err.message });
        pwRef.current?.focus();
      } else {
        setError({ field: 'form', message: err instanceof Error ? t(err.message) : t('Something went wrong. Please try again.') });
      }
    } finally {
      setBusy(false);
    }
  };

  if (phase === 'checking') {
    return (
      <p role="status" className="text-body text-text-secondary">
        {t('Checking your reset link…')}
      </p>
    );
  }

  if (phase === 'invalid') {
    return (
      <div className="flex flex-col gap-5">
        <div role="alert" className="rounded-lg border border-danger-600/30 bg-danger-50 p-5">
          <p className="font-display text-h4">{t('This link has expired or was already used')}</p>
          <p className="mt-2 text-body text-text">{t('Reset links work once and expire after 30 minutes. Request a new one to continue.')}</p>
        </div>
        <Link href="/forgot-password" className="inline-flex h-12 items-center justify-center rounded-md bg-primary px-6 text-button text-on-primary hover:bg-primary-hover">
          {t('Request a new link')}
        </Link>
        <Link href="/login" className={`text-body font-bold ${textLink}`}>
          {t('Back to log in')}
        </Link>
      </div>
    );
  }

  if (phase === 'done') {
    return (
      <div className="flex flex-col gap-5">
        <div className="rounded-lg border border-success-600/30 bg-success-50 p-5">
          <p className="flex items-center gap-2">
            <span className="grid size-6 place-items-center rounded-full bg-success-600 text-bg" aria-hidden="true">
              <CheckIcon size={14} strokeWidth={3} />
            </span>
            <span ref={doneRef} tabIndex={-1} className="font-display text-h4 outline-none">
              {t('Your password has been changed')}
            </span>
          </p>
          <p className="mt-2 text-body text-text">{t('You’ve been signed out on all devices. Log in with your new password to continue learning.')}</p>
        </div>
        <Link href="/login" className="inline-flex h-12 items-center justify-center rounded-md bg-primary px-6 text-button text-on-primary hover:bg-primary-hover">
          {t('Log in')}
        </Link>
      </div>
    );
  }

  const pwError = error?.field === 'password' ? error.message : null;
  const confirmError = error?.field === 'confirm' ? error.message : null;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {account && (
        <p className="rounded-md bg-bg-muted px-4 py-3 text-body-sm text-text-secondary">
          {rich(t, 'Resetting the password for {strong}', { strong: <strong className="text-text">{account}</strong> })}
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${uid}-password`} className="text-label">
          {t('New password')}
        </label>
        <div className="relative">
          <input
            ref={pwRef}
            id={`${uid}-password`}
            name="new-password"
            type={show ? 'text' : 'password'}
            autoComplete="new-password"
            maxLength={40}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setServerFailed([]);
              if (error?.field !== 'confirm') setError(null);
            }}
            aria-invalid={pwError ? true : undefined}
            aria-describedby={[`${uid}-rules`, pwError ? `${uid}-password-error` : ''].filter(Boolean).join(' ')}
            className={`${inputBase} ${pwError ? 'border-danger-600' : 'border-border-strong'} pr-12`}
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? t('Hide passwords') : t('Show passwords')}
            aria-pressed={show}
            className="absolute top-1/2 right-1 grid size-9 -translate-y-1/2 place-items-center rounded-md text-text-secondary transition-colors hover:bg-bg-muted hover:text-text"
          >
            {show ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
          </button>
        </div>
        {pwError && <ErrorText id={`${uid}-password-error`}>{pwError}</ErrorText>}
        <div className="mt-1">
          <PasswordRulesList id={`${uid}-rules`} password={password} serverFailed={serverFailed} />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${uid}-confirm`} className="text-label">
          {t('Confirm new password')}
        </label>
        <input
          ref={confirmRef}
          id={`${uid}-confirm`}
          name="confirm-password"
          type={show ? 'text' : 'password'}
          autoComplete="new-password"
          maxLength={40}
          value={confirm}
          onChange={(e) => {
            setConfirm(e.target.value);
            if (error?.field === 'confirm') setError(null);
          }}
          aria-invalid={confirmError ? true : undefined}
          aria-describedby={confirmError ? `${uid}-confirm-error` : undefined}
          className={`${inputBase} ${confirmError ? 'border-danger-600' : 'border-border-strong'}`}
        />
        {confirmError && <ErrorText id={`${uid}-confirm-error`}>{confirmError}</ErrorText>}
      </div>

      <button type="submit" disabled={busy} className={fullButton}>
        {busy ? t('Saving…') : t('Save new password')}
        <ArrowRightIcon size={18} />
      </button>
      {error?.field === 'form' && <ErrorText id={`${uid}-form-error`}>{error.message}</ErrorText>}
    </form>
  );
}
