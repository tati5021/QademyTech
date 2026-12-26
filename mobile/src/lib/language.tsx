import { getLocales } from 'expo-localization';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { siteLanguage, translator, type SiteLanguage, type Translate } from '@shared/site-language';
import { HINDI } from '@/messages/hi';
import { readSecret, writeSecret } from './secrets';

const KEY = 'qademy.language';
const Context = createContext<{ language: SiteLanguage; choose: (l: SiteLanguage) => void; t: Translate } | null>(null);

/** The app's language: the phone's, or the one chosen under Account. English is written in the code, as on the site. */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<SiteLanguage>(() => siteLanguage(getLocales()[0]?.languageCode));
  useEffect(() => {
    readSecret(KEY).then((v) => v && setLanguage(siteLanguage(v)), () => {});
  }, []);
  const value = useMemo(
    () => ({
      language,
      t: translator(language === 'hi' ? HINDI : {}),
      choose: (l: SiteLanguage) => {
        setLanguage(l);
        writeSecret(KEY, l).catch(() => {});
      },
    }),
    [language],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export const useLanguage = () => useContext(Context)!;
export const useT = () => useLanguage().t;
