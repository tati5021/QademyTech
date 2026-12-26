'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useT } from '@/components/language';
import { noteAffiliateLink, saveConsent, useConsent } from '@/lib/consent';

// Accepting and refusing look the same and take one click each.
const button = 'inline-flex h-11 items-center justify-center rounded-md bg-primary px-5 text-button text-on-primary hover:bg-primary-hover disabled:cursor-wait disabled:opacity-60';

/** First in the page's order, so keyboards and screen readers meet it early; shown along the bottom, taking its own room. */
export function BannerPanel() {
  const t = useT();
  const router = useRouter();
  const path = usePathname();
  const chosen = useConsent();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(noteAffiliateLink, [path]);

  // The Cookie settings page asks the same itself.
  if (chosen || path === '/cookies') return null;

  const choose = async (all: boolean) => {
    setBusy(true);
    setError('');
    try {
      await saveConsent({ partners: all, videos: all, statistics: all });
      document.getElementById('main')?.focus({ preventScroll: true });
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="cookie-banner" className="sticky bottom-0 z-30 order-last border-t border-border bg-bg shadow-lg">
      <div className="mx-auto flex max-w-page flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:gap-8 md:px-6">
        <div className="flex-1">
          <h2 id="cookie-banner" className="text-body font-semibold">
            {t('Cookies on Qademy')}
          </h2>
          <p className="mt-1 text-body-sm text-text-secondary">
            {t('Some cookies are needed to run Qademy. If you agree, we also use cookies to remember a partner’s link you came by, show videos from YouTube and Vimeo, which can set their own, and count what people do, without names.')}{' '}
            <Link href="/cookies" className="text-primary underline underline-offset-2 hover:text-primary-hover">
              {t('Choose cookies')}
            </Link>
          </p>
          {error && (
            <p role="alert" className="mt-1 text-body-sm text-danger-600">
              {error}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" className={button} disabled={busy} onClick={() => void choose(false)}>
            {t('Only necessary')}
          </button>
          <button type="button" className={button} disabled={busy} onClick={() => void choose(true)}>
            {t('Accept all')}
          </button>
        </div>
      </div>
    </section>
  );
}
