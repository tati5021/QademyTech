'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { AuthErrorCode, homePathFor, type OAuthProviderInfo, type SessionUser } from '@qademy/shared';
import { ApiError, apiPost } from '@/lib/api';
import { nextInAddress, nextQuery } from '@/lib/next-path';
import { ArrowRightIcon, EyeIcon, EyeOffIcon } from '../icons';
import { ErrorText, inputBase, OrDivider, SocialButtons, StatusNote, textLink } from './form-parts';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';

/**
 * Two-step log-in: choose how to sign in and enter an email (or a company domain for business SSO),
 * then enter the password. "Remember my email" keeps the address on this device.
 * On success the API sets the session cookie and the page reloads at `?next=` (a same-site path), or on Admin for super admins and My learning for others.
 * Below the form, log in with Google, LinkedIn or GitHub (FR-ACC-002).
 * TODO: Qademy Business SSO needs its identity provider set up first.
 */

type Method = 'email' | 'sso';
const REMEMBER_KEY = 'qademy:remembered-email';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

const fullButton =
  'flex h-12 w-full items-center justify-between rounded-md bg-primary px-4 text-button text-on-primary transition-colors hover:bg-primary-hover disabled:cursor-wait disabled:opacity-70';

export function LoginForm({ providers, next }: { providers: OAuthProviderInfo[]; next: string | null }) {
  const t = useT();
  const uid = useId();
  const [method, setMethod] = useState<Method>('email');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [step, setStep] = useState<'identify' | 'password'>('identify');
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<{ field: 'identifier' | 'password'; message: string } | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const idRef = useRef<HTMLInputElement>(null);
  const pwRef = useRef<HTMLInputElement>(null);

  // Prefill a remembered email.
  useEffect(() => {
    const saved = window.localStorage.getItem(REMEMBER_KEY);
    if (saved) {
      setIdentifier(saved);
      setRemember(true);
    }
  }, []);

  useEffect(() => {
    if (step === 'password') pwRef.current?.focus();
  }, [step]);

  const fail = (field: 'identifier' | 'password', message: string) => {
    setError({ field, message });
    (field === 'identifier' ? idRef : pwRef).current?.focus();
  };

  const onIdentify = (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    const value = identifier.trim();
    if (method === 'email') {
      if (!value) return fail('identifier', 'Enter your email address.');
      if (!EMAIL.test(value)) return fail('identifier', 'Enter an email address like name@example.com.');
      if (remember) window.localStorage.setItem(REMEMBER_KEY, value);
      else window.localStorage.removeItem(REMEMBER_KEY);
      setError(null);
      setStep('password');
    } else {
      if (!value) return fail('identifier', 'Enter your company domain.');
      if (!DOMAIN.test(value)) return fail('identifier', 'Enter a domain like yourcompany.com.');
      setError(null);
      setStatus(t('Single sign-on for {value} will be available once Qademy Business sign-in is connected.', { value }));
    }
  };

  const onPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return fail('password', 'Enter your password.');
    setError(null);
    setStatus(null);
    setBusy(true);
    try {
      const res = await apiPost<{ twoStep?: boolean; user?: SessionUser }>('/auth/login', { email: identifier.trim(), password });
      // FR-ACC-006: with two-step sign-in on, the password alone doesn't sign in; the code page finishes it.
      if (res.twoStep) {
        window.location.assign(`/login/two-step${nextQuery(nextInAddress())}`);
        return;
      }
      // Full navigation so the header and every server-rendered page pick up the new session.
      window.location.assign(nextInAddress() ?? homePathFor(res.user));
    } catch (err) {
      setBusy(false);
      setPassword('');
      if (err instanceof ApiError && (err.body.code === AuthErrorCode.INVALID_CREDENTIALS || err.body.code === AuthErrorCode.TOO_MANY_ATTEMPTS)) {
        fail('password', err.message);
      } else {
        fail('password', err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      }
    }
  };

  const errorFor = (field: 'identifier' | 'password') => (error?.field === field ? error.message : null);

  if (step === 'password') {
    const pwError = errorFor('password');
    return (
      <form onSubmit={onPassword} noValidate className="flex flex-col gap-5">
        {/* Lets password managers pair the password with the account. */}
        <input type="email" name="username" autoComplete="username" value={identifier.trim()} readOnly hidden />
        <div className="flex items-center justify-between gap-3 rounded-md bg-bg-muted px-4 py-3">
          <p className="min-w-0 text-body-sm text-text-secondary">
            {rich(t, 'Logging in as {strong}', { strong: <strong className="block text-body [overflow-wrap:anywhere] text-text">{identifier.trim()}</strong> })}
          </p>
          <button
            type="button"
            onClick={() => {
              setStep('identify');
              setPassword('');
              setError(null);
              setStatus(null);
              setTimeout(() => idRef.current?.focus());
            }}
            className={`shrink-0 text-body-sm font-bold ${textLink}`}
          >
            {t('Change')}
          </button>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor={`${uid}-password`} className="text-label">
              {t('Password')}
            </label>
            <Link
              href="/forgot-password"
              // Hand the email to the next page without putting it in the URL (history, logs).
              onClick={() => window.sessionStorage.setItem('qademy:forgot-email', identifier.trim())}
              className={`text-body-sm ${textLink}`}
            >
              {t('Forgot password?')}
            </Link>
          </div>
          <div className="relative">
            <input
              ref={pwRef}
              id={`${uid}-password`}
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setStatus(null);
              }}
              aria-invalid={pwError ? true : undefined}
              aria-describedby={pwError ? `${uid}-password-error` : undefined}
              className={`${inputBase} ${pwError ? 'border-danger-600' : 'border-border-strong'} pr-12`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? t('Hide password') : t('Show password')}
              aria-pressed={showPassword}
              className="absolute top-1/2 right-1 grid size-9 -translate-y-1/2 place-items-center rounded-md text-text-secondary transition-colors hover:bg-bg-muted hover:text-text"
            >
              {showPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
            </button>
          </div>
          {pwError && <ErrorText id={`${uid}-password-error`}>{pwError}</ErrorText>}
        </div>

        <button type="submit" disabled={busy} className={fullButton}>
          {busy ? t('Logging in…') : t('Log in')}
          <ArrowRightIcon size={18} />
        </button>
        {status && <StatusNote>{status}</StatusNote>}
      </form>
    );
  }

  const idError = errorFor('identifier');
  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onIdentify} noValidate className="flex flex-col gap-5">
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-label">{t('Sign in with')}</legend>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,11.5rem)_minmax(0,1fr)]">
            <select
              aria-label={t('Sign-in method')}
              value={method}
              onChange={(e) => {
                const next = e.target.value as Method;
                setMethod(next);
                // Don't carry an email into the domain box (or back); restore a remembered email.
                setIdentifier(next === 'email' ? (window.localStorage.getItem(REMEMBER_KEY) ?? '') : '');
                setError(null);
                setStatus(null);
              }}
              className={`${inputBase} cursor-pointer border-border-strong`}
            >
              <option value="email">{t('Email')}</option>
              <option value="sso">{t('Qademy Business')}</option>
            </select>
            <input
              ref={idRef}
              id={`${uid}-identifier`}
              name={method === 'email' ? 'email' : 'domain'}
              type={method === 'email' ? 'email' : 'text'}
              inputMode={method === 'email' ? 'email' : 'url'}
              autoComplete={method === 'email' ? 'username' : 'off'}
              spellCheck={false}
              placeholder={method === 'email' ? t('name@example.com') : 'yourcompany.com'}
              aria-label={method === 'email' ? t('Email') : t('Company domain')}
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                setStatus(null);
              }}
              aria-invalid={idError ? true : undefined}
              aria-describedby={idError ? `${uid}-identifier-error` : undefined}
              className={`${inputBase} ${idError ? 'border-danger-600' : 'border-border-strong'}`}
            />
          </div>
          {idError && <ErrorText id={`${uid}-identifier-error`}>{idError}</ErrorText>}
        </fieldset>

        <button type="submit" className={fullButton}>
          {t('Continue')}
          <ArrowRightIcon size={18} />
        </button>

        <div className="flex items-center justify-between gap-4">
          <label className={`flex items-center gap-2 text-body-sm ${method === 'sso' ? 'cursor-not-allowed text-text-secondary' : 'cursor-pointer text-text'}`}>
            <input
              type="checkbox"
              checked={remember && method === 'email'}
              disabled={method === 'sso'}
              onChange={(e) => {
                setRemember(e.target.checked);
                if (!e.target.checked) window.localStorage.removeItem(REMEMBER_KEY);
              }}
              className="size-4.5 cursor-pointer accent-primary disabled:cursor-not-allowed"
            />
            {t('Remember my email')}
          </label>
          <Link href="#" className={`text-body-sm ${textLink}`}>
            {t('Forgot email?')}
          </Link>
        </div>

        {status && <StatusNote>{status}</StatusNote>}
      </form>

      {providers.length > 0 && <OrDivider label={t('Or')} />}
      <SocialButtons verb="Continue with" providers={providers} next={next} from="login" />
    </div>
  );
}
