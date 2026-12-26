'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { GiftAccepted } from '@qademy/shared';
import { apiPost } from '@/lib/api';
import { useT } from '@/components/language';

/** Accept a gift and open its course (FR-PAY-010). */
export function AcceptGift({ token }: { token: string }) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const accept = async () => {
    setBusy(true);
    setError('');
    try {
      const { slug } = await apiPost<GiftAccepted>(`/gifts/open/${encodeURIComponent(token)}`, {});
      router.push(`/learn/${slug}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? t(err.message) : t('Something went wrong. Please try again.'));
      setBusy(false);
    }
  };
  return (
    <div>
      <button type="button" onClick={() => void accept()} disabled={busy} aria-busy={busy} className="inline-flex h-11 items-center justify-center rounded-md bg-primary px-6 text-button text-on-primary hover:bg-primary-hover disabled:opacity-70">
        {t('Accept the gift')}
      </button>
      {error && (
        <p role="alert" className="mt-3 text-body-sm text-danger-600">
          {error}
        </p>
      )}
    </div>
  );
}
