'use client';

import Link from 'next/link';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertIcon, ArrowRightIcon, CheckIcon, EyeIcon, EyeOffIcon, GitHubMark, GoogleMark } from '../icons';

/**
 * Step-by-step sign-up: account (email, then password) -> verify email -> personal details -> account notice.
 * Finished steps collapse to a one-line summary with an Edit button.
 * TODO(FR-ACC-001): send the code and create the account through the API once the auth service exists.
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
const COUNTRY_CODES = ['IN', 'US', 'GB', 'CA', 'AU', 'NZ', 'IE', 'SG', 'MY', 'AE', 'SA', 'QA', 'DE', 'FR', 'NL', 'ES', 'IT', 'SE', 'CH', 'ZA', 'NG', 'KE', 'BD', 'LK', 'NP', 'PK', 'PH', 'ID', 'JP', 'KR', 'BR', 'MX'];

// ---------------------------------------------------------------- validation

function passwordStrength(p: string) {
  const checks = [p.length >= 8, p.length >= 12, /[a-z]/.test(p) && /[A-Z]/.test(p), /\d/.test(p), /[^a-z0-9]/i.test(p)];
  const score = Math.min(4, checks.filter(Boolean).length - (p.length < 8 ? 1 : 0));
  return { score: p ? Math.max(1, score) : 0, label: ['', 'Weak', 'Fair', 'Good', 'Strong'][p ? Math.max(1, score) : 0] };
}

const errors = {
  email: (d: Data) => (!d.email.trim() ? 'Enter your email address.' : !EMAIL.test(d.email.trim()) ? 'Enter an email address like name@example.com.' : null),
  password: (d: Data) =>
    !d.password
      ? 'Create a password.'
      : d.password.length < 8 || !/[a-z]/i.test(d.password) || !/\d/.test(d.password)
        ? 'Use at least 8 characters, with a letter and a number.'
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

const inputBase =
  'h-11 w-full rounded-md border bg-bg px-3 text-body text-text transition-colors placeholder:text-text-secondary hover:border-gray-600 focus:border-focus focus:outline-2 focus:outline-focus';
const primaryButton =
  'inline-flex h-11 items-center justify-center gap-2 rounded-md bg-primary px-6 text-button text-on-primary transition-colors hover:bg-primary-hover';

function ErrorText({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <p id={id} className="flex items-start gap-1.5 text-body-sm text-danger-600">
      <AlertIcon size={16} className="mt-0.5 shrink-0" />
      {children}
    </p>
  );
}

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
  return <span className="block size-6 rounded-full border-2 border-dashed border-gray-400 bg-bg" />;
}

// ---------------------------------------------------------------- the wizard

export function SignupWizard() {
  const uid = useId();
  const [data, setData] = useState<Data>({ email: '', password: '', code: '', firstName: '', lastName: '', country: 'IN', offers: false, terms: false });
  const [active, setActive] = useState<StepId>('account');
  const [done, setDone] = useState<Set<StepId>>(new Set());
  const [shown, setShown] = useState<Set<FieldKey>>(new Set()); // fields whose errors are visible
  const [passwordOpen, setPasswordOpen] = useState(false); // the password field appears after the email is entered
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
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
    if (key === 'email' && done.has('verify')) {
      // A new email address must be verified again.
      setDone((s) => new Set([...s].filter((x) => x !== 'verify')));
    }
  };
  const errorOf = (f: FieldKey) => (shown.has(f) ? errors[f](data) : null);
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

  const onStepSubmit = (id: StepId) => (e: React.FormEvent) => {
    e.preventDefault();
    if (id === 'account' && !passwordOpen) return submitEmail();
    if (!check(stepFields[id])) return;
    if (id === 'notice') {
      setFinished(true);
      setStatus(
        `Everything is ready for ${data.firstName.trim()}. Account creation will start working once the sign-up service is connected; nothing has been saved yet.`,
      );
      return;
    }
    completeStep(id);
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

  const strength = passwordStrength(data.password);
  const strengthColor = ['bg-gray-300', 'bg-danger-600', 'bg-warning-700', 'bg-teal-500', 'bg-success-600'][strength.score];

  // ---------------------------------------------------------------- step bodies

  const body: Record<StepId, React.ReactNode> = {
    account: (
      <>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}-email`} className="text-label">
            Email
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
                aria-label="Continue with this email"
                className="absolute top-1/2 right-1 grid size-9 -translate-y-1/2 place-items-center rounded-md text-primary transition-colors hover:bg-teal-50"
              >
                <ArrowRightIcon size={18} />
              </button>
            )}
          </div>
          {errorOf('email') && <ErrorText id={`${uid}-email-error`}>{errorOf('email')}</ErrorText>}
        </div>

        <div className={`flex flex-col gap-1.5 ${passwordOpen ? '' : 'pointer-events-none opacity-50'}`} aria-hidden={!passwordOpen}>
          <label htmlFor={`${uid}-password`} className="text-label">
            Password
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
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              className="absolute top-1/2 right-1 grid size-9 -translate-y-1/2 place-items-center rounded-md text-text-secondary transition-colors hover:bg-bg-muted hover:text-text"
            >
              {showPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1" aria-hidden="true">
            {[1, 2, 3, 4].map((i) => (
              <span key={i} className={`h-1 rounded-full transition-colors ${i <= strength.score ? strengthColor : 'bg-gray-200'}`} />
            ))}
          </div>
          <p id={`${uid}-password-hint`} className="flex justify-between gap-3 text-body-sm text-text-secondary">
            <span>At least 8 characters, with a letter and a number.</span>
            {strength.label && (
              <span className="shrink-0 font-bold text-text" aria-live="polite">
                {strength.label}
              </span>
            )}
          </p>
          {errorOf('password') && <ErrorText id={`${uid}-password-error`}>{errorOf('password')}</ErrorText>}
        </div>

        <div className="flex items-center gap-3 text-caption font-bold tracking-wider text-text-secondary">
          <span className="h-px flex-1 bg-border" />
          OR
          <span className="h-px flex-1 bg-border" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          {[
            { name: 'Google', Mark: GoogleMark },
            { name: 'GitHub', Mark: GitHubMark },
          ].map(({ name, Mark }) => (
            <button
              key={name}
              type="button"
              onClick={() => setStatus(`Sign up with ${name} will be available soon.`)}
              aria-label={`Sign up with ${name}`}
              className="flex h-12 items-center justify-center gap-2 rounded-md border border-border-strong bg-bg px-3 text-label text-text transition-colors hover:border-primary hover:bg-teal-50"
            >
              <Mark />
              <span aria-hidden="true">
                <span className="hidden sm:inline">Sign up with </span>
                {name}
              </span>
            </button>
          ))}
        </div>
      </>
    ),

    verify: (
      <>
        <p className="text-body text-text-secondary">
          We sent a 6-digit code to <strong className="text-text">{data.email.trim()}</strong>. Enter it below to confirm it&apos;s your email address.
        </p>
        <p className="rounded-md border border-info-600/30 bg-info-50 px-3 py-2 text-body-sm text-text">
          Email sending isn&apos;t connected yet, so enter any 6 digits to continue.
        </p>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}-code`} className="text-label">
            Verification code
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
          Didn&apos;t get it? Check your spam folder or{' '}
          <button type="button" onClick={() => setStatus(`We sent a new code to ${data.email.trim()}.`)} className="font-bold text-primary underline underline-offset-2 hover:text-primary-hover">
            send a new code
          </button>
          .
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
            Country or region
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
          Qademy uses your details to create and manage your account, keep your progress and certificates, and contact you about your courses. You can read
          how we handle your data in our{' '}
          <Link href="#" className="text-primary underline underline-offset-2 hover:text-primary-hover">
            Privacy Policy
          </Link>
          .
        </p>
        <label className="flex cursor-pointer items-start gap-3 text-body-sm">
          <input type="checkbox" checked={data.offers} onChange={(e) => set('offers', e.target.checked)} className="mt-0.5 size-4.5 shrink-0 cursor-pointer accent-primary" />
          Email me special offers, course recommendations and learning tips. You can unsubscribe at any time.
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
              I agree to the Qademy{' '}
              <Link href="#" className="text-primary underline underline-offset-2 hover:text-primary-hover">
                Terms of Use
              </Link>
              .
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
              className={`relative border-l-2 pb-8 pl-8 last:pb-0 ${state === 'active' ? 'border-primary' : done.has(step.id) ? 'border-teal-300' : 'border-gray-200'}`}
              aria-current={state === 'active' ? 'step' : undefined}
            >
              <span className="absolute top-0 -left-[13px]">
                <StepMarker state={state} />
              </span>
              <div className="flex min-h-6 items-center justify-between gap-3">
                <h2 id={headingId} className={`text-label ${state === 'upcoming' ? 'text-text-secondary' : 'text-text'}`}>
                  <span className="sr-only">
                    Step {i + 1} of {steps.length}:{' '}
                  </span>
                  {step.title}
                  {state === 'done' && <span className="sr-only"> (complete)</span>}
                </h2>
                {state === 'done' && !finished && (
                  <button
                    type="button"
                    onClick={() => {
                      setActive(step.id);
                      focusNext.current = stepFields[step.id][0];
                    }}
                    className="text-body-sm font-bold text-primary underline underline-offset-2 hover:text-primary-hover"
                    aria-label={`Edit ${step.title.toLowerCase()}`}
                  >
                    Edit
                  </button>
                )}
              </div>

              {state === 'done' && summary[step.id] && <p className="mt-1 truncate text-body-sm text-text-secondary">{summary[step.id]}</p>}

              {state === 'active' && (
                <form onSubmit={onStepSubmit(step.id)} noValidate aria-labelledby={headingId} className="mt-4 flex flex-col gap-5">
                  {body[step.id]}
                  {status && !finished && (
                    <p role="status" className="rounded-md border border-info-600/30 bg-info-50 px-3 py-2 text-body-sm text-text">
                      {status}
                    </p>
                  )}
                  <div>
                    {step.id === 'notice' ? (
                      <button type="submit" className={primaryButton} disabled={finished}>
                        Create account
                      </button>
                    ) : (
                      <button type="submit" className={primaryButton}>
                        {step.id === 'account' && !passwordOpen ? 'Continue' : 'Next'}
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
        <p role="status" className="rounded-md border border-success-600/30 bg-success-50 px-4 py-3 text-body-sm text-text">
          {status}
        </p>
      )}
    </div>
  );
}
