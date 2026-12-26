'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { apiPost } from '@/lib/api';
import { ArrowRightIcon } from '../icons';
import { ErrorText, inputBase, StatusNote, textLink } from './form-parts';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const fullButton =
  'flex h-12 w-full items-center justify-between rounded-md bg-primary px-4 text-button text-on-primary transition-colors hover:bg-primary-hover disabled:cursor-wait disabled:opacity-70';

/**
 * Step 1 of resetting a password: ask for the account email and send a reset link.
 * The confirmation is the same whether or not the email has an account, so the form can't be used to
 * find out who is registered.
 */
export function ForgotPasswordForm() {
  const t = useT();
  const uid = useId();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resent, setResent] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Prefill the email the person typed on the log-in page, if any (handed over in sessionStorage, not the URL).
  useEffect(() => {
    const handed = window.sessionStorage.getItem('qademy:forgot-email');
    if (handed) {
      setEmail(handed);
      window.sessionStorage.removeItem('qademy:forgot-email');
    }
    inputRef.current?.focus();
  }, []);

  const send = async (address: string) => {
    setBusy(true);
    try {
      await apiPost('/auth/password/forgot', { email: address });
      return true;
    } catch (err) {
      setError(err instanceof Error ? t(err.message) : t('Something went wrong. Please try again.'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = email.trim();
    if (!value) return fail('Enter the email address for your account.');
    if (!EMAIL.test(value)) return fail('Enter an email address like name@example.com.');
    setError(null);
    if (await send(value)) setSentTo(value);
  };

  const fail = (message: string) => {
    setError(message);
    inputRef.current?.focus();
  };

  if (sentTo) {
    return (
      <div className="flex flex-col gap-5" role="status">
        <div className="rounded-lg border border-success-600/30 bg-success-50 p-5">
          <p className="font-display text-h4">{t('Check your email')}</p>
          <p className="mt-2 text-body text-text">
            {rich(t, 'If an account exists for {strong}, we’ve sent a link to reset your password. It works once and expires in 30 minutes.', { strong: <strong>{sentTo}</strong> })}
          </p>
        </div>
        <p className="text-body-sm text-text-secondary">
          {rich(t, 'Didn’t get it? Check your spam folder, or {button}. You can also {button2}.', { button: <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setResent(false);
              if (await send(sentTo)) setResent(true);
            }}
            className={`font-bold ${textLink}`}
          >
            {t('send it again')}
          </button>, button2: <button
            type="button"
            onClick={() => {
              setSentTo(null);
              setResent(false);
              setTimeout(() => inputRef.current?.focus());
            }}
            className={`font-bold ${textLink}`}
          >
            {t('use a different email')}
          </button> })}
        </p>
        {resent && <StatusNote>{t('We’ve sent another link if the account exists. Only the newest link works.')}</StatusNote>}
        {error && <ErrorText id={`${uid}-resend-error`}>{error}</ErrorText>}
        <Link href="/login" className={`text-body font-bold ${textLink}`}>
          {t('Back to log in')}
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${uid}-email`} className="text-label">
          {t('Email')}
        </label>
        <input
          ref={inputRef}
          id={`${uid}-email`}
          name="email"
          type="email"
          autoComplete="username"
          inputMode="email"
          spellCheck={false}
          placeholder={t('name@example.com')}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${uid}-email-error` : undefined}
          className={`${inputBase} ${error ? 'border-danger-600' : 'border-border-strong'}`}
        />
        {error && <ErrorText id={`${uid}-email-error`}>{error}</ErrorText>}
      </div>
      <button type="submit" disabled={busy} className={fullButton}>
        {busy ? t('Sending…') : t('Send reset link')}
        <ArrowRightIcon size={18} />
      </button>
      <p className="text-body-sm text-text-secondary">
        {rich(t, 'Remembered it? {link}', { link: <Link href="/login" className={`font-bold ${textLink}`}>
          {t('Back to log in')}
        </Link> })}
      </p>
    </form>
  );
}
