'use client';

import { useState } from 'react';
import { apiPost } from '@/lib/api';
import { useT } from '@/components/language';

/** Agree to sign the app in as the person signed in here, and go back to it. */
export function ConnectApp({ challenge, state, back, name, email }: { challenge: string; state: string; back: string; name: string; email: string }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const connect = async () => {
    setBusy(true);
    setError('');
    try {
      const { code } = await apiPost<{ code: string }>('/app/authorize', { challenge });
      window.location.href = `${back}${back.includes('?') ? '&' : '?'}${new URLSearchParams({ code, state })}`;
    } catch (err) {
      setError(err instanceof Error ? t(err.message) : t('Something went wrong. Please try again.'));
    }
    setBusy(false);
  };
  return (
    <>
      <p className="mt-3 text-body-lg break-words text-text-secondary">{t('You are logged in as {name} ({email}). The app gets the same account.', { name, email })}</p>
      <button type="button" onClick={() => void connect()} disabled={busy} aria-busy={busy} className="mt-6 inline-flex h-11 items-center justify-center rounded-md bg-primary px-6 text-button text-on-primary hover:bg-primary-hover disabled:opacity-70">
        {t('Continue in the app')}
      </button>
      <p className="mt-4 text-body-sm text-text-secondary">{t('Didn’t open this from the app yourself? Close this page.')}</p>
      {error && (
        <p role="alert" className="mt-3 text-body-sm text-danger-600">
          {error}
        </p>
      )}
    </>
  );
}
