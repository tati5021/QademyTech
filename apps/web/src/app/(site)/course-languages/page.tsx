import Link from 'next/link';
import { CourseLanguagesSetting } from '@/components/account/preferences-form';
import { LanguageSwitch } from '@/components/language';
import { getT } from '@/lib/i18n';
import { getCourseLanguageChoices, getCourseLanguages } from '@/lib/preferences';
import { getSessionUser } from '@/lib/session';

export const generateMetadata = async () => ({ title: (await getT())('Languages') });

/**
 * The language chooser the header and footer globe open (FR-ACC-007), for guests as well as signed-in people: the
 * languages someone learns in, which the catalog and search start filtered to.
 */
export default async function CourseLanguagesPage() {
  const [t, user, chosen] = await Promise.all([getT(), getSessionUser(), getCourseLanguages()]);
  const offered = await getCourseLanguageChoices(chosen);
  return (
    <section className="mx-auto flex max-w-page flex-col gap-6 px-4 py-8 md:px-6 md:py-12">
      <div>
        <h1 className="font-display text-h1">{t('Languages')}</h1>
        <h2 className="mt-6 font-display text-h3">{t('Site language')}</h2>
        <p className="mt-1 mb-3 text-body text-text-secondary">{t('The language of Qademy’s own pages, kept on this device. Courses stay in the language they are taught in.')}</p>
        <LanguageSwitch />
        <h2 className="mt-10 font-display text-h3">{t('Course languages')}</h2>
        <p className="mt-2 max-w-2xl text-body-lg text-text-secondary">
          Choose the languages you want to learn in.{' '}
          {user ? (
            <>
              They’re saved with your account; you’ll also find them, with your time zone, in{' '}
              <Link href="/account#preferences" className="text-primary underline underline-offset-2 hover:text-primary-hover">
                Account preferences
              </Link>
              .
            </>
          ) : (
            'They’re saved on this device. Log in to keep them with your account.'
          )}
        </p>
      </div>
      <CourseLanguagesSetting initial={chosen} offered={offered} signedIn={!!user} afterSave="/courses" />
    </section>
  );
}
