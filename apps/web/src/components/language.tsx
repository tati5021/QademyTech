'use client';

import { useRouter } from 'next/navigation';
import { createContext, useContext, useMemo, useTransition } from 'react';
import { DEFAULT_SITE_LANGUAGE, localeOf, SITE_LANGUAGE_COOKIE, SITE_LANGUAGES, translator, type Messages, type SiteLanguage, type Translate } from '@qademy/shared';

const LanguageContext = createContext<{ language: SiteLanguage; t: Translate }>({ language: DEFAULT_SITE_LANGUAGE, t: translator({}) });

/** Gives client components the page's language (FR-ADV-008); English needs no messages. */
export function LanguageProvider({ language, messages, children }: { language: SiteLanguage; messages: Messages; children: React.ReactNode }) {
  const value = useMemo(() => ({ language, t: translator(messages) }), [language, messages]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export const useT = (): Translate => useContext(LanguageContext).t;
export const useLocale = (): string => localeOf(useContext(LanguageContext).language);

/** One button for each language, each in its own language. The choice is kept on this device for a year. */
export function LanguageSwitch({ variant = 'page' }: { variant?: 'page' | 'footer' }) {
  const { language, t } = useContext(LanguageContext);
  const router = useRouter();
  const [busy, start] = useTransition();
  const look = {
    page: 'h-11 rounded-md border border-border-strong px-5 text-button text-text hover:bg-bg-muted aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary',
    footer: 'h-10 rounded-md border border-gray-300 px-3 text-body-sm text-white hover:bg-gray-700 aria-pressed:bg-white aria-pressed:text-gray-900',
  }[variant];
  return (
    <div role="group" aria-label={t('Site language')} className="flex flex-wrap gap-2">
      {SITE_LANGUAGES.map(({ code, name }) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-pressed={code === language}
          disabled={busy}
          className={`${look} disabled:cursor-wait`}
          onClick={() => {
            if (code === language) return;
            document.cookie = `${SITE_LANGUAGE_COOKIE}=${code}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
            start(() => router.refresh());
          }}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
