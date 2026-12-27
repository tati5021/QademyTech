'use client';

import Link from 'next/link';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AuthErrorCode, COUNTRY_CODES, failedPasswordRules, PasswordErrorCode, type OAuthProviderInfo } from '@qademy/shared';
import { ApiError, apiPost } from '@/lib/api';
import { afterAuthDestination } from '@/lib/next-path';
import { ArrowRightIcon, CheckIcon, EyeIcon, EyeOffIcon } from '../icons';
import { ErrorText, inputBase, OrDivider, PasswordRulesList, primaryButton, SocialButtons, StatusNote } from './form-parts';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';

/**
 * Step-by-step sign-up: account (email, then password) -> verify email -> personal details -> account notice.
 * Finished steps collapse to a one-line summary with an Edit button.
 * Finishing the account step emails a 6-digit code; the right code returns a one-time proof that the final
 * step sends with the rest of the details to create the account (which also signs the person in).
 */

type StepId = 'account' | 'verify' | 'personal' | 'notice';
const steps: { id: StepId; title: string }[] = [
  { id: 'account', title: 'Account information' },
  { id: 'verify', title: 'Verify email' },
  { id: 'personal', title: 'Personal information' },
  { id: 'notice', title: 'Account notice' },
];

interface Data {
  email: string;
  password: string;
  code: string;
  firstName: string;
  lastName: string;
  country: string;
  offers: boolean;
  terms: boolean;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// ---------------------------------------------------------------- validation

const errors = {
  email: (d: Data) => (!d.email.trim() ? 'Enter your email address.' : !EMAIL.test(d.email.trim()) ? 'Enter an email address like name@example.com.' : null),
  password: (d: Data) =>
    !d.password
      ? 'Create a password.'
      : failedPasswordRules(d.password).length
        ? 'Your password doesn’t meet all the rules below yet.'
        : d.password.toLowerCase() === d.email.trim().toLowerCase()
          ? 'Choose a password that is different from your email.'
          : null,
  code: (d: Data) => (!/^\d{6}$/.test(d.code) ? 'Enter the 6-digit code.' : null),
  firstName: (d: Data) => (!d.firstName.trim() ? 'Enter your first name.' : null),
  lastName: (d: Data) => (!d.lastName.trim() ? 'Enter your last name.' : null),
  country: (d: Data) => (!d.country ? 'Choose your country or region.' : null),
  terms: (d: Data) => (!d.terms ? 'Agree to the Terms of Use to create your account.' : null),
};
type FieldKey = keyof typeof errors;

const stepFields: Record<StepId, FieldKey[]> = {
  account: ['email', 'password'],
  verify: ['code'],
  personal: ['firstName', 'lastName', 'country'],
  notice: ['terms'],
};

// ---------------------------------------------------------------- small building blocks

function StepMarker({ state }: { state: 'done' | 'active' | 'upcoming' }) {
  if (state === 'done')
    return (
      <span className="grid size-6 place-items-center rounded-full bg-primary text-on-primary">
        <CheckIcon size={14} strokeWidth={3} />
      </span>
    );
  if (state === 'active')
    return (
      <span className="grid size-6 place-items-center rounded-full border-2 border-primary bg-bg">
        <span className="size-2.5 rounded-full bg-primary" />
      </span>
    );
  return <span className="block size-6 rounded-full border-2 border-dashed border-border-strong bg-bg" />;
}

// ---------------------------------------------------------------- the wizard

export function SignupWizard({ providers, next }: { providers: OAuthProviderInfo[]; next: string | null }) {
  const t = useT();
  const uid = useId();
  const [data, setData] = useState<Data>({ email: '', password: '', code: '', firstName: '', lastName: '', country: 'IN', offers: false, terms: false });
  const [active, setActive] = useState<StepId>('account');
  const [done, setDone] = useState<Set<StepId>>(new Set());
  const [shown, setShown] = useState<Set<FieldKey>>(new Set()); // fields whose errors are visible
  const [passwordOpen, setPasswordOpen] = useState(false); // the password field appears after the email is entered
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null); // email the current code was sent to
  const [proof, setProof] = useState<string | null>(null); // returned once the code is confirmed
  const inputs = useRef<Partial<Record<FieldKey, HTMLInputElement | HTMLSelectElement | null>>>({});
  const focusNext = useRef<FieldKey | null>(null);

  const countries = useMemo(() => {
    const names = new Intl.DisplayNames(['en'], { type: 'region' });
    return COUNTRY_CODES.map((code) => ({ code, name: names.of(code) ?? code })).sort((a, b) => a.name.localeCompare(b.name));
  }, []);

  // Move focus after a step or field appears.
  useEffect(() => {
    if (focusNext.current) {
      inputs.current[focusNext.current]?.focus();
      focusNext.current = null;
    }
  });

  const set = <K extends keyof Data>(key: K, value: Data[K]) => {
    setData((d) => ({ ...d, [key]: value }));
    setStatus(null);
    setFormError(null);
    setServerErrors((e) => (key in e ? { ...e, [key]: undefined } : e));
    if (key === 'email') {
      // A new email address must be verified again.
      setProof(null);
      setCodeSentTo(null);
      if (done.has('verify')) setDone((s) => new Set([...s].filter((x) => x !== 'verify')));
    }
  };
  const errorOf = (f: FieldKey) => serverErrors[f] ?? (shown.has(f) ? errors[f](data) : null);
  const serverError = (f: FieldKey, message: string) => {
    setServerErrors((e) => ({ ...e, [f]: message }));
    focusNext.current = f;
  };
  const message = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Please try again.');

  /** Email a new code. Returns false (and shows why) if it couldn't be sent. */
  const sendCode = async (email: string) => {
    try {
      await apiPost('/auth/signup/code', { email });
      setCodeSentTo(email);
      setData((d) => ({ ...d, code: '' }));
      return true;
    } catch (err) {
      setFormError(message(err));
      return false;
    }
  };
  const reveal = (...f: FieldKey[]) => setShown((s) => new Set([...s, ...f]));

  /** Validate the given fields; focus the first invalid one. */
  const check = (fields: FieldKey[]) => {
    reveal(...fields);
    const bad = fields.find((f) => errors[f](data));
    if (bad) inputs.current[bad]?.focus();
    return !bad;
  };

  const completeStep = (id: StepId) => {
    const nextDone = new Set(done).add(id);
    setDone(nextDone);
    const next = steps.find((s) => !nextDone.has(s.id));
    if (next) {
      setActive(next.id);
      focusNext.current = stepFields[next.id][0];
    }
  };

  const submitEmail = () => {
    if (!check(['email'])) return;
    setPasswordOpen(true);
    focusNext.current = 'password';
  };

  const onStepSubmit = (id: StepId) => async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (id === 'account' && !passwordOpen) return submitEmail();
    if (!check(stepFields[id])) return;
    setFormError(null);
    const email = data.email.trim().toLowerCase();

    setBusy(true);
    try {
      if (id === 'account') {
        // Send a code unless this email is already verified or already has a code on its way.
        if (!proof && codeSentTo !== email && !(await sendCode(email))) return;
        completeStep(id);
      } else if (id === 'verify') {
        const r = await apiPost<{ proof: string }>('/auth/signup/verify', { email, code: data.code });
        setProof(r.proof);
        completeStep(id);
      } else if (id === 'notice') {
        await createAccount();
      } else {
        completeStep(id);
      }
    } catch (err) {
      if (id === 'verify' && err instanceof ApiError) serverError('code', err.message);
      else setFormError(message(err));
    } finally {
      setBusy(false);
    }
  };

  const createAccount = async () => {
    try {
      await apiPost('/auth/signup', {
        proof,
        password: data.password,
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        country: data.country,
        marketingOptIn: data.offers,
        termsAccepted: data.terms,
      });
      setFinished(true);
      setStatus(t('Welcome to Qademy, {firstName}! Your account is ready. Taking you to My learning…', { firstName: data.firstName.trim() }));
      // Full navigation so the header shows the new session.
      setTimeout(() => window.location.assign(afterAuthDestination()), 1200);
    } catch (err) {
      const code = err instanceof ApiError ? err.body.code : undefined;
      /** Go back to `step`, marking it (and any listed steps) as not done; other finished steps stay finished. */
      const reopen = (step: StepId, alsoUndo: StepId[] = []) => {
        setDone((s) => new Set([...s].filter((x) => x !== step && !alsoUndo.includes(x))));
        setActive(step);
      };
      if (code === AuthErrorCode.VERIFICATION_REQUIRED) {
        // The proof expired: get a new code.
        setProof(null);
        setCodeSentTo(null);
        reopen('verify');
        setFormError(`${message(err)} Use “send a new code” below.`);
      } else if (code === AuthErrorCode.EMAIL_TAKEN) {
        reopen('account', ['verify']); // a different email needs a new code
        setPasswordOpen(true);
        serverError('email', message(err));
      } else if (code === PasswordErrorCode.RULES) {
        reopen('account'); // the email stays verified
        setPasswordOpen(true);
        serverError('password', message(err));
      } else {
        setFormError(message(err));
      }
    }
  };

  const fieldProps = (f: FieldKey, describedBy?: string) => {
    const error = errorOf(f);
    return {
      id: `${uid}-${f}`,
      ref: (el: HTMLInputElement | HTMLSelectElement | null) => {
        inputs.current[f] = el;
      },
      'aria-invalid': error ? true : undefined,
      'aria-describedby': [describedBy, error ? `${uid}-${f}-error` : ''].filter(Boolean).join(' ') || undefined,
      onBlur: () => (data[f as keyof Data] ? reveal(f) : undefined),
    };
  };
  const border = (f: FieldKey) => (errorOf(f) ? 'border-danger-600' : 'border-border-strong');

  const textField = (f: Extract<FieldKey, 'firstName' | 'lastName'>, label: string, autoComplete: string) => (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${uid}-${f}`} className="text-label">
        {label}
      </label>
      <input type="text" autoComplete={autoComplete} value={data[f]} onChange={(e) => set(f, e.target.value)} className={`${inputBase} ${border(f)}`} {...fieldProps(f)} />
      {errorOf(f) && <ErrorText id={`${uid}-${f}-error`}>{errorOf(f)}</ErrorText>}
    </div>
  );

  // ---------------------------------------------------------------- step bodies

  const body: Record<StepId, React.ReactNode> = {
    account: (
      <>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}-email`} className="text-label">
            {t('Email')}
          </label>
          <div className="relative">
            <input
              type="email"
              autoComplete="email"
              inputMode="email"
              spellCheck={false}
              value={data.email}
              onChange={(e) => set('email', e.target.value)}
              className={`${inputBase} ${border('email')} pr-12`}
              {...fieldProps('email')}
            />
            {!passwordOpen && (
              <button
                type="button"
                onClick={submitEmail}
                aria-label={t('Continue with this email')}
                className="absolute top-1/2 right-1 grid size-9 -translate-y-1/2 place-items-center rounded-md text-primary transition-colors hover:bg-teal-50"
              >
                <ArrowRightIcon size={18} />
              </button>
            )}
          </div>
          {errorOf('email') && <ErrorText id={`${uid}-email-error`}>{errorOf('email')}</ErrorText>}
        </div>

        <div className={`flex flex-col gap-1.5 ${passwordOpen ? '' : 'pointer-events-none'}`} aria-hidden={!passwordOpen}>
          <label htmlFor={`${uid}-password`} className="text-label">
            {t('Password')}
          </label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={data.password}
              onChange={(e) => set('password', e.target.value)}
              disabled={!passwordOpen}
              className={`${inputBase} ${border('password')} pr-12 disabled:bg-bg-muted`}
              {...fieldProps('password', `${uid}-password-hint`)}
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              disabled={!passwordOpen}
              aria-label={showPassword ? t('Hide password') : t('Show password')}
              aria-pressed={showPassword}
              className="absolute top-1/2 right-1 grid size-9 -translate-y-1/2 place-items-center rounded-md text-text-secondary transition-colors hover:bg-bg-muted hover:text-text"
            >
              {showPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
            </button>
          </div>
          {errorOf('password') && <ErrorText id={`${uid}-password-error`}>{errorOf('password')}</ErrorText>}
          <div className="mt-1">
            {/* A new account has no password history, so that rule isn't listed here. */}
            <PasswordRulesList id={`${uid}-password-hint`} password={data.password} include={['length', 'lowercase', 'uppercase', 'special', 'allowed']} />
          </div>
        </div>

        {providers.length > 0 && <OrDivider />}

        <SocialButtons verb="Sign up with" providers={providers} next={next} from="signup" />
      </>
    ),

    verify: (
      <>
        <p className="text-body text-text-secondary">
          {rich(t, 'We sent a 6-digit code to {strong}. Enter it below to confirm it’s your email address. The code expires in 10 minutes. (If you already have an account, we emailed you a link to log in instead.)', { strong: <strong className="text-text">{data.email.trim()}</strong> })}
        </p>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}-code`} className="text-label">
            {t('Verification code')}
          </label>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={data.code}
            onChange={(e) => set('code', e.target.value.replace(/\D/g, '').slice(0, 6))}
            className={`${inputBase} ${border('code')} max-w-[200px] text-center font-display text-h4 tracking-[0.4em]`}
            {...fieldProps('code')}
          />
          {errorOf('code') && <ErrorText id={`${uid}-code-error`}>{errorOf('code')}</ErrorText>}
        </div>
        <p className="text-body-sm text-text-secondary">
          {rich(t, 'Didn’t get it? Check your spam folder or {button}.', { button: <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setStatus(null);
              setFormError(null);
              setServerErrors((e) => ({ ...e, code: undefined }));
              setBusy(true);
              const email = data.email.trim().toLowerCase();
              if (await sendCode(email)) {
                setStatus(t('We sent a new code to {email}. Only the newest code works.', { email }));
                inputs.current.code?.focus();
              }
              setBusy(false);
            }}
            className="font-bold text-primary underline underline-offset-2 hover:text-primary-hover disabled:cursor-wait"
          >
            {t('send a new code')}
          </button> })}
        </p>
      </>
    ),

    personal: (
      <>
        <div className="grid gap-5 sm:grid-cols-2">
          {textField('firstName', 'First name', 'given-name')}
          {textField('lastName', 'Last name', 'family-name')}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}-country`} className="text-label">
            {t('Country or region')}
          </label>
          <select
            autoComplete="country"
            value={data.country}
            onChange={(e) => set('country', e.target.value)}
            className={`${inputBase} ${border('country')} cursor-pointer`}
            {...fieldProps('country')}
          >
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
          {errorOf('country') && <ErrorText id={`${uid}-country-error`}>{errorOf('country')}</ErrorText>}
        </div>
      </>
    ),

    notice: (
      <>
        <p className="text-body text-text-secondary">
          {rich(t, 'Qademy uses your details to create and manage your account, keep your progress and certificates, and contact you about your courses. You can read how we handle your data in our {link}.', { link: <Link href="/privacy" target="_blank" className="text-primary underline underline-offset-2 hover:text-primary-hover">
            {t('Privacy Policy')}
          </Link> })}
        </p>
        <label className="flex cursor-pointer items-start gap-3 text-body-sm">
          <input type="checkbox" checked={data.offers} onChange={(e) => set('offers', e.target.checked)} className="mt-0.5 size-4.5 shrink-0 cursor-pointer accent-primary" />
          {t('Email me special offers, course recommendations and learning tips. You can unsubscribe at any time.')}
        </label>
        <div className="flex flex-col gap-1.5">
          <label className="flex cursor-pointer items-start gap-3 text-body-sm">
            <input
              type="checkbox"
              checked={data.terms}
              onChange={(e) => set('terms', e.target.checked)}
              className="mt-0.5 size-4.5 shrink-0 cursor-pointer accent-primary"
              {...(fieldProps('terms') as React.InputHTMLAttributes<HTMLInputElement>)}
            />
            <span>
              {rich(t, 'I agree to the Qademy {link}.', { link: <Link href="/terms" target="_blank" className="text-primary underline underline-offset-2 hover:text-primary-hover">
                {t('Terms of Use')}
              </Link> })}
            </span>
          </label>
          {errorOf('terms') && <ErrorText id={`${uid}-terms-error`}>{errorOf('terms')}</ErrorText>}
        </div>
      </>
    ),
  };

  const summary: Record<StepId, string> = {
    account: data.email.trim(),
    verify: 'Email verified',
    personal: [`${data.firstName.trim()} ${data.lastName.trim()}`.trim(), countries.find((c) => c.code === data.country)?.name].filter(Boolean).join(', '),
    notice: data.terms ? 'Terms accepted' : '',
  };

  return (
    <div className="flex flex-col gap-6">
      <ol className="flex flex-col">
        {steps.map((step, i) => {
          const state = step.id === active ? 'active' : done.has(step.id) ? 'done' : 'upcoming';
          const headingId = `${uid}-${step.id}-title`;
          return (
            <li
              key={step.id}
              className={`relative border-l-2 pb-8 pl-8 last:pb-0 ${state === 'active' ? 'border-primary' : done.has(step.id) ? 'border-teal-300' : 'border-border'}`}
              aria-current={state === 'active' ? 'step' : undefined}
            >
              <span className="absolute top-0 -left-[13px]">
                <StepMarker state={state} />
              </span>
              <div className="flex min-h-6 items-center justify-between gap-3">
                <h2 id={headingId} className={`text-label ${state === 'upcoming' ? 'text-text-secondary' : 'text-text'}`}>
                  <span className="sr-only">
                    {t('Step {n} of {steps}:', { n: i + 1, steps: steps.length })}{' '}
                  </span>
                  {t(step.title)}
                  {state === 'done' && <span className="sr-only">{' '}{t('(complete)')}</span>}
                </h2>
                {state === 'done' && !finished && (
                  <button
                    type="button"
                    onClick={() => {
                      setActive(step.id);
                      focusNext.current = stepFields[step.id][0];
                    }}
                    className="text-body-sm font-bold text-primary underline underline-offset-2 hover:text-primary-hover"
                    aria-label={t('Edit {title}', { title: step.title.toLowerCase() })}
                  >
                    {t('Edit')}
                  </button>
                )}
              </div>

              {state === 'done' && summary[step.id] && <p className="mt-1 truncate text-body-sm text-text-secondary">{summary[step.id]}</p>}

              {state === 'active' && (
                <form onSubmit={onStepSubmit(step.id)} noValidate aria-labelledby={headingId} className="mt-4 flex flex-col gap-5">
                  {body[step.id]}
                  {status && !finished && <StatusNote>{status}</StatusNote>}
                  {formError && <ErrorText id={`${uid}-form-error`}>{formError}</ErrorText>}
                  <div>
                    {step.id === 'notice' ? (
                      <button type="submit" className={`${primaryButton} disabled:cursor-wait disabled:opacity-70`} disabled={finished || busy}>
                        {busy || finished ? t('Creating account…') : t('Create account')}
                      </button>
                    ) : (
                      <button type="submit" className={`${primaryButton} disabled:cursor-wait disabled:opacity-70`} disabled={busy}>
                        {busy ? (step.id === 'account' ? t('Sending code…') : step.id === 'verify' ? t('Checking…') : t('Next')) : step.id === 'account' && !passwordOpen ? t('Continue') : t('Next')}
                        <ArrowRightIcon size={18} />
                      </button>
                    )}
                  </div>
                </form>
              )}
            </li>
          );
        })}
      </ol>

      {finished && status && (
        <StatusNote tone="success">{status}</StatusNote>
      )}
    </div>
  );
}
