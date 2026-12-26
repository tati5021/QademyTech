'use client';

import { useEffect, useState } from 'react';
import { SITE_LANGUAGE_COOKIE } from '@qademy/shared';
import { reportError } from '@/lib/report-error';

/** Shown when even the page's outermost frame failed, so it brings its own look and words and needs nothing else. */
const WORDS = {
  en: { title: 'Something went wrong', text: 'This page could not be shown. Please try again.', again: 'Try again' },
  hi: { title: 'कुछ गड़बड़ हो गई', text: 'यह पेज नहीं दिखाया जा सका। कृपया फिर कोशिश करें।', again: 'फिर कोशिश करें' },
};

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const [language, setLanguage] = useState<'en' | 'hi'>('en');
  useEffect(() => {
    if (document.cookie.split('; ').includes(`${SITE_LANGUAGE_COOKIE}=hi`)) setLanguage('hi');
    if (!(error as { digest?: string } | null)?.digest) reportError(error);
  }, [error]);
  const words = WORDS[language];
  return (
    <html lang={language}>
      <body style={{ margin: 0, minHeight: '100vh', display: 'grid', placeItems: 'center', fontFamily: 'system-ui, sans-serif', background: '#fff', color: '#1f2937', textAlign: 'center' }}>
        <main role="alert" style={{ padding: 16 }}>
          <title>{words.title}</title>
          <h1>{words.title}</h1>
          <p>{words.text}</p>
          <button type="button" onClick={() => retry()} style={{ minHeight: 44, padding: '0 20px', font: 'inherit', cursor: 'pointer' }}>
            {words.again}
          </button>
        </main>
      </body>
    </html>
  );
}
