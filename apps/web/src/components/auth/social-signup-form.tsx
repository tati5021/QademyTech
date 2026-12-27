'use client';

import Link from 'next/link';
import { useId, useMemo, useState } from 'react';
import { COUNTRY_CODES, type SessionUser, type SocialSignupPending } from '@qademy/shared';
import { ApiError, apiPost } from '@/lib/api';
import { ArrowRightIcon } from '../icons';
import { AlertNote, ErrorText, inputBase, primaryButton, StatusNote } from './form-parts';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';

type Field = 'firstName' | 'lastName' | 'terms';

/**
 * The last step for someone new who signed in with Google, LinkedIn or GitHub (FR-ACC-002): confirm the name, choose
 * a country and accept the Terms, as in email sign-up (FR-ACC-001). The email comes from the provider, already verified.
 */
export function SocialSignupForm({ pending }: { pending: SocialSignupPending }) {
  const t = useT();
  const uid = useId();
  const [firstName, setFirstName] = useState(pending.firstName);
  const [lastName, setLastName] = useState(pending.lastName);
  const [country, setCountry] = useState('IN');
  const [offers, setOffers] = useState(false);
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const countries = useMemo(() => {
    const names = new Intl.DisplayNames(['en'], { type: 'region' });
    return COUNTRY_CODES.map((code) => ({ code, name: names.of(code) ?? code })).sort((a, b) => a.name.localeCompare(b.name));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found: Partial<Record<Field, string>> = {};
    if (!firstName.trim()) found.firstName = 'Enter your first name.';
    if (!lastName.trim()) found.lastName = 'Enter your last name.';
    if (!terms) found.terms = 'Agree to the Terms of Use to create your account.';
    setErrors(found);
    setProblem(null);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const res = await apiPost<{ user: SessionUser; next: string }>('/auth/oauth/complete', {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        country,
        marketingOptIn: offers,
        termsAccepted: true,
      });
      setDone(t('Welcome to Qademy, {firstName}! Your account is ready.', { firstName: firstName.trim() }));
      window.location.assign(res.next);
    } catch (err) {
      setProblem(err instanceof ApiError || err instanceof Error ? t(err.message) : t('Something went wrong. Please try again.'));
      setBusy(false);
    }
  };

  const field = (id: 'firstName' | 'lastName', label: string, value: string, set: (v: string) => void, auto: string) => (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${uid}-${id}`} className="text-label">
        {label}
      </label>
      <input
        id={`${uid}-${id}`}
        value={value}
        onChange={(e) => set(e.target.value)}
        autoComplete={auto}
        maxLength={60}
        aria-invalid={!!errors[id]}
        aria-describedby={errors[id] ? `${uid}-${id}-error` : undefined}
        className={`${inputBase} ${errors[id] ? 'border-danger-600' : 'border-border-strong'}`}
      />
      {errors[id] && <ErrorText id={`${uid}-${id}-error`}>{errors[id]}</ErrorText>}
    </div>
  );

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-5">
      {problem && <AlertNote>{problem}</AlertNote>}
      <div className="rounded-md border border-border bg-bg px-4 py-3">
        <p className="text-caption text-text-secondary">{t('Email, verified by {providerName}', { providerName: pending.providerName })}</p>
        <p className="text-body font-semibold break-all">{pending.email}</p>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        {field('firstName', 'First name', firstName, setFirstName, 'given-name')}
        {field('lastName', 'Last name', lastName, setLastName, 'family-name')}
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${uid}-country`} className="text-label">
          {t('Country or region')}
        </label>
        <select id={`${uid}-country`} autoComplete="country" value={country} onChange={(e) => setCountry(e.target.value)} className={`${inputBase} border-border-strong cursor-pointer`}>
          {countries.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <p className="text-body-sm text-text-secondary">
        {rich(t, 'Qademy uses your details to create and manage your account, keep your progress and certificates, and contact you about your courses. You can read how we handle your data in our {link}.', { link: <Link href="/privacy" target="_blank" className="text-primary underline underline-offset-2 hover:text-primary-hover">
          {t('Privacy Policy')}
        </Link> })}
      </p>
      <label className="flex cursor-pointer items-start gap-3 text-body-sm">
        <input type="checkbox" checked={offers} onChange={(e) => setOffers(e.target.checked)} className="mt-0.5 size-4.5 shrink-0 cursor-pointer accent-primary" />
        {t('Email me special offers, course recommendations and learning tips. You can unsubscribe at any time.')}
      </label>
      <div className="flex flex-col gap-1.5">
        <label className="flex cursor-pointer items-start gap-3 text-body-sm">
          <input
            type="checkbox"
            checked={terms}
            onChange={(e) => setTerms(e.target.checked)}
            aria-invalid={!!errors.terms}
            aria-describedby={errors.terms ? `${uid}-terms-error` : undefined}
            className="mt-0.5 size-4.5 shrink-0 cursor-pointer accent-primary"
          />
          <span>
            {rich(t, 'I agree to the Qademy {link}.', { link: <Link href="/terms" target="_blank" className="text-primary underline underline-offset-2 hover:text-primary-hover">
              {t('Terms of Use')}
            </Link> })}
          </span>
        </label>
        {errors.terms && <ErrorText id={`${uid}-terms-error`}>{errors.terms}</ErrorText>}
      </div>
      {done && <StatusNote tone="success">{done}</StatusNote>}
      <button type="submit" disabled={busy} className={`${primaryButton} disabled:cursor-wait disabled:opacity-70`}>
        {busy ? t('Creating your account…') : t('Create account')}
        <ArrowRightIcon />
      </button>
    </form>
  );
}
