'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { primaryBtn } from '@/components/builder/ui';
import { apiPost } from '@/lib/api';
import { useT } from '@/components/language';

/** Join a company's team and get its courses (FR-PAY-012). */
export function JoinTeam({ token }: { token: string }) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const join = async () => {
    setBusy(true);
    setError('');
    try {
      await apiPost(`/business/join/${encodeURIComponent(token)}`, {});
      router.push('/my-learning');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Something went wrong. Please try again.'));
      setBusy(false);
    }
  };
  return (
    <div>
      <button type="button" onClick={() => void join()} disabled={busy} aria-busy={busy} className={primaryBtn}>
        {t('Join and get the courses')}
      </button>
      {error && (
        <p role="alert" className="mt-3 text-body-sm text-danger-600">
          {error}
        </p>
      )}
    </div>
  );
}
