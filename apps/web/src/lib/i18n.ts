import { cache } from 'react';
import { cookies } from 'next/headers';
import { SITE_LANGUAGE_COOKIE, siteLanguage, translator, type Messages, type SiteLanguage, type Translate } from '@qademy/shared';
import { MESSAGES } from '@/messages';

/** The language to show this request's page in (FR-ADV-008): the one chosen on this device, or English. */
export const getSiteLanguage = cache(async function getSiteLanguage(): Promise<SiteLanguage> {
  return siteLanguage((await cookies()).get(SITE_LANGUAGE_COOKIE)?.value);
});

export const messagesFor = (language: SiteLanguage): Messages => MESSAGES[language] ?? {};

/** t() for server components; client components, and those used in both, take useT() from components/language. */
export async function getT(): Promise<Translate> {
  return translator(messagesFor(await getSiteLanguage()));
}
