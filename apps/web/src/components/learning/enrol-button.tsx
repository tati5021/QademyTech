'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ApiError, apiPost } from '@/lib/api';
import { useT } from '@/components/language';

/** Enrols the signed-in learner in a free course, then opens the course player. */
export function EnrolButton({ slug, className = '', children = 'Enrol for free' }: { slug: string; className?: string; children?: React.ReactNode }) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function enrol() {
    setBusy(true);
    setError('');
    try {
      await apiPost('/learning/enrollments', { slug });
      router.push(`/learn/${slug}`);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.push(`/login?next=${encodeURIComponent(`/courses/${slug}`)}`);
        return;
      }
      setError(err instanceof Error ? t(err.message) : t('Something went wrong. Please try again.'));
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={enrol}
        disabled={busy}
        aria-busy={busy}
        className={`rounded-md bg-primary px-4 py-3 text-button text-on-primary transition-colors hover:bg-primary-hover disabled:cursor-wait disabled:opacity-70 ${className}`}
      >
        {busy ? t('Enrolling…') : children}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-body-sm text-danger-600">
          {error}
        </p>
      )}
    </>
  );
}
