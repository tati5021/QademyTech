'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { UnsubscribeStatus } from '@qademy/shared';
import { ApiError, apiSend } from '@/lib/api';
import { primaryButton } from '../auth/form-parts';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';

const secondaryButton =
  'inline-flex h-11 items-center rounded-md border border-border-strong px-5 text-button text-text hover:bg-bg-subtle disabled:cursor-wait disabled:opacity-60';

/**
 * One click from the email is enough: opening the page turns the emails off, and the page offers to undo it. This
 * happens in the browser, after the page loads, so mail scanners that only fetch the link change nothing.
 */
export function UnsubscribePanel({ token }: { token: string }) {
  const t = useT();
  const [status, setStatus] = useState<UnsubscribeStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const started = useRef(false);

  const send = async (subscribed: boolean) => {
    setBusy(true);
    setError(null);
    try {
      setStatus(
        await apiSend<UnsubscribeStatus>('POST', '/notifications/unsubscribe', {
          token,
          subscribed,
        }),
      );
    } catch (err) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : t('Something went wrong. Please try again.'),
      );
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!token) {
      setBusy(false);
      setError(
        t('This unsubscribe link is not complete. Open it again from the email, or choose what you get in Account › Notifications.'),
      );
      return;
    }
    void send(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!status && busy) {
    return (
      <p role="status" className="text-body-lg text-text-secondary">
        {t('Unsubscribing…')}
      </p>
    );
  }

  if (!status) {
    return (
      <>
        <h1 className="font-display text-h1">{t('We couldn’t unsubscribe you')}</h1>
        <p role="alert" className="text-body-lg text-text-secondary">
          {error}
        </p>
        <div className="mt-2 flex flex-wrap gap-3">
          {token && (
            <button type="button" className={secondaryButton} onClick={() => send(false)}>
              {t('Try again')}
            </button>
          )}
          <Link href="/account#notifications" className={`${primaryButton} w-fit px-5`}>
            {t('Choose your notifications')}
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <h1 className="font-display text-h1">
        {status.subscribed ? t('You’re subscribed again') : t('You’re unsubscribed')}
      </h1>
      <p role="status" className="text-body-lg text-text-secondary">
        {status.subscribed ? (
          <>
            {rich(t, '{b} gets “{label}” emails again.', { b: <b className="text-text">{status.email}</b>, label: t(status.label) })}
          </>
        ) : (
          <>
            {rich(t, '{b} no longer gets “{label}” emails. Emails you need for your account, such as receipts and password resets, still come.', { b: <b className="text-text">{status.email}</b>, label: t(status.label) })}
          </>
        )}
      </p>
      {error && (
        <p role="alert" className="text-body text-danger-600">
          {error}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-3">
        <button
          type="button"
          className={secondaryButton}
          disabled={busy}
          onClick={() => send(!status.subscribed)}
        >
          {status.subscribed ? t('Unsubscribe') : t('Undo: keep getting these emails')}
        </button>
        <Link
          href="/account#notifications"
          className="inline-flex h-11 items-center rounded-md px-5 text-button text-primary hover:bg-bg-subtle"
        >
          {t('Choose all your notifications')}
        </Link>
      </div>
    </>
  );
}
