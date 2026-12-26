'use client';

import { useEffect } from 'react';
import { reportError } from '@/lib/report-error';
import { useT } from './language';

/** What a page shows instead of itself when it fails, with ways on (NFR-012, NFR-016). */
export function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useT();
  useEffect(() => {
    // One with a digest failed on the web server, which has reported it.
    if (!(error as { digest?: string } | null)?.digest) reportError(error);
  }, [error]);
  return (
    <section id="main" role="alert" className="mx-auto max-w-page px-4 py-16 text-center md:px-6">
      <h1 className="font-display text-h1">{t('Something went wrong')}</h1>
      <p className="mt-3 text-body-lg text-text-secondary">{t('This page could not be shown. We have been told about it. Please try again.')}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={() => retry()} className="inline-flex h-11 items-center rounded-md bg-primary px-5 text-button text-on-primary hover:bg-primary-hover">
          {t('Try again')}
        </button>
        {/* A full load, not a link: what failed may still be in this page. */}
        <a href="/" className="inline-flex h-11 items-center rounded-md border border-border-strong px-5 text-button text-text hover:bg-bg-subtle">
          {t('Go to the home page')}
        </a>
      </div>
    </section>
  );
}
