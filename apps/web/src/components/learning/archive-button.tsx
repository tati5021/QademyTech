'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { ArchiveState } from '@qademy/shared';
import { ApiError, apiSend } from '@/lib/api';
import { useT } from '@/components/language';

const ARCHIVE_EVENT = 'qademy:archive';

/** Says what the last Archive or Move back did; the card itself leaves the list. */
export function ArchiveNotice() {
  const [said, setSaid] = useState('');
  useEffect(() => {
    const hear = (e: Event) => setSaid((e as CustomEvent<string>).detail);
    window.addEventListener(ARCHIVE_EVENT, hear);
    return () => window.removeEventListener(ARCHIVE_EVENT, hear);
  }, []);
  return (
    <p role="status" className={said ? 'mt-4 rounded-md border border-border bg-bg-subtle p-3 text-body-sm' : 'sr-only'}>
      {said}
    </p>
  );
}

/** Archive a course in My learning, or move an archived one back (FR-DSH-005). */
export function ArchiveButton({ slug, title, archived }: { slug: string; title: string; archived: boolean }) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiSend<ArchiveState>(archived ? 'DELETE' : 'POST', `/learning/courses/${encodeURIComponent(slug)}/archive`);
      window.dispatchEvent(new CustomEvent(ARCHIVE_EVENT, { detail: archived ? `Moved ${title} back to My learning.` : `Archived ${title}. It’s under Archived, with its progress kept.` }));
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : t('Something went wrong. Please try again.'));
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={go}
        disabled={busy}
        aria-label={archived ? t('Move back {title} to My learning', { title }) : t('Archive {title}', { title })}
        className="inline-flex h-10 items-center justify-center rounded-md px-3 text-button text-primary hover:bg-bg-subtle disabled:cursor-wait disabled:opacity-60"
      >
        {archived ? t('Move back') : t('Archive')}
      </button>
      {error && (
        <p role="alert" className="w-full text-caption text-danger-600">
          {error}
        </p>
      )}
    </>
  );
}
