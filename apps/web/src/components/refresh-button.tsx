'use client';

import { useEffect, useState } from 'react';
import { formatInZone } from '@qademy/shared';
import { RefreshIcon } from '@/components/icons';
import { useTimeZone } from '@/components/time-zone';
import { useT } from '@/components/language';
import { dated } from '@/lib/counts';

/**
 * Fired before a refresh. A screen with work not yet saved (the course builder) adds a promise to `detail.wait`, and
 * the page reloads once it has settled, so a refresh never loses a change.
 */
export const BEFORE_REFRESH = 'qademy:before-refresh';
export type BeforeRefreshDetail = { wait: Promise<unknown>[] };

/**
 * Reload the whole screen from the server: the latest courses, reviews and statuses, as others change them. A full
 * reload (not a soft refresh), so screens that keep what they were first given in their own state show the latest too.
 */
export function RefreshButton({ className = '' }: { className?: string }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [loadedAt, setLoadedAt] = useState<string | null>(null);
  const timeZone = useTimeZone();
  useEffect(() => setLoadedAt(dated(t, formatInZone(new Date(), 'time', timeZone))), [timeZone]);

  const refresh = async () => {
    setBusy(true);
    const detail: BeforeRefreshDetail = { wait: [] };
    window.dispatchEvent(new CustomEvent<BeforeRefreshDetail>(BEFORE_REFRESH, { detail }));
    await Promise.allSettled(detail.wait);
    window.location.reload();
  };

  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      {loadedAt && <span className="hidden text-caption text-text-secondary sm:inline">{t('Updated {loadedAt}', { loadedAt })}</span>}
      <button
        type="button"
        onClick={() => void refresh()}
        disabled={busy}
        title={t('Load the latest from the server')}
        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-bg px-3 text-body-sm font-semibold text-text hover:bg-bg-subtle disabled:opacity-60"
      >
        <RefreshIcon size={16} className={busy ? 'animate-spin' : undefined} />
        {busy ? t('Refreshing…') : t('Refresh')}
      </button>
    </span>
  );
}

/** A slim bar under the site header with the Refresh button, for every instructor and moderator screen. */
export function RefreshBar() {
  return (
    <div className="mx-auto flex max-w-page justify-end px-4 pt-3 md:px-6">
      <RefreshButton />
    </div>
  );
}
