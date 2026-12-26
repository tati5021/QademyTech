'use client';

import { useId, useState } from 'react';
import type { AccountSummary } from '@qademy/shared';
import { ApiError, apiPost } from '@/lib/api';
import { AlertNote, ErrorText, inputBase } from '../auth/form-parts';
import { useT } from '@/components/language';

/**
 * Delete the account (FR-ACC-008). The person confirms with their password, or, without one (Google, LinkedIn or
 * GitHub sign-in), by typing their email; and ticks that they understand it cannot be undone.
 */
export function DeleteAccountForm({ account }: { account: AccountSummary }) {
  const t = useT();
  const uid = useId();
  const [open, setOpen] = useState(false);
  const [secret, setSecret] = useState('');
  const [understood, setUnderstood] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (account.deleteBlockedReason) return <AlertNote>{account.deleteBlockedReason}</AlertNote>;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-11 w-fit items-center rounded-md border border-danger-600 px-5 text-button text-danger-600 hover:bg-danger-50"
      >
        {t('Delete my account…')}
      </button>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secret.trim()) return setError(account.hasPassword ? t('Enter your password.') : t('Type your email address.'));
    if (!understood) return setError(t('Tick the box to confirm you understand this cannot be undone.'));
    setError(null);
    setBusy(true);
    try {
      await apiPost('/account/delete', account.hasPassword ? { password: secret } : { confirmEmail: secret });
      window.location.assign('/account/deleted');
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : t('Something went wrong. Please try again.'));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="flex max-w-lg flex-col gap-4 rounded-lg border border-danger-600/40 bg-danger-50/40 p-5">
      <p className="text-body font-semibold">{t('This cannot be undone.')}</p>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${uid}-secret`} className="text-label">
          {account.hasPassword ? t('Your password') : t('Type your email ({email}) to confirm', { email: account.email })}
        </label>
        <input
          id={`${uid}-secret`}
          type={account.hasPassword ? 'password' : 'email'}
          autoComplete={account.hasPassword ? 'current-password' : 'off'}
          value={secret}
          onChange={(e) => setSecret(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? `${uid}-error` : undefined}
          className={`${inputBase} ${error ? 'border-danger-600' : 'border-border-strong'}`}
        />
      </div>
      <label className="flex cursor-pointer items-start gap-3 text-body-sm">
        <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} className="mt-0.5 size-4.5 shrink-0 cursor-pointer accent-danger-600" />
        {t('I understand that my progress, certificates and access to the courses I bought will be gone for good.')}
      </label>
      {error && <ErrorText id={`${uid}-error`}>{error}</ErrorText>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={busy} className="inline-flex h-11 items-center rounded-md bg-danger-600 px-5 text-button text-bg hover:opacity-90 disabled:cursor-wait disabled:opacity-60">
          {busy ? t('Deleting…') : t('Delete my account')}
        </button>
        <button type="button" onClick={() => setOpen(false)} disabled={busy} className="inline-flex h-11 items-center rounded-md px-5 text-button hover:bg-bg-subtle">
          {t('Keep my account')}
        </button>
      </div>
    </form>
  );
}
