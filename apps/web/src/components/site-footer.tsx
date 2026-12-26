import Image from 'next/image';
import Link from 'next/link';
import logoReversed from '@qademy/brand/logos/qademy-logo-reversed.svg';
import { languageList } from '@qademy/shared';
import { businessBand, footerColumns, footerSkillGroups, partners } from '@/content/home';
import { getCurrencyChoice } from '@/lib/currency';
import { getT } from '@/lib/i18n';
import { getCourseLanguages } from '@/lib/preferences';
import { GlobeIcon } from './icons';
import { LanguageSwitch } from './language';
import { ThemeSwitch } from './theme-switch';

const footLink = 'text-body-sm text-gray-300 transition-colors hover:text-white hover:underline';

export async function SiteFooter() {
  const [t, languages, { chosen, automatic }] = await Promise.all([getT(), getCourseLanguages(), getCurrencyChoice()]);
  return (
    <footer className="bg-bg-inverse text-white">
      {/* Business band: one line of copy plus partner logos (SAMPLE placeholders until real logos are approved). */}
      <div className="bg-teal-900">
        <div className="mx-auto flex max-w-page flex-col gap-4 px-4 py-6 md:flex-row md:items-center md:justify-between md:px-6">
          <p className="text-body">
            {t(businessBand.text)}{' '}
            <Link href={businessBand.href} className="font-bold text-teal-300 underline-offset-2 hover:underline">
              {t(businessBand.linkLabel)}
            </Link>
          </p>
          <ul className="flex flex-wrap gap-3" aria-label={t('Partner companies')}>
            {partners.slice(0, 4).map((p) => (
              <li
                key={p}
                className="grid h-9 w-24 place-items-center rounded-sm border border-dashed border-teal-300/50 text-caption text-teal-200"
              >
                {p}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Explore top skills and certifications */}
      <div className="mx-auto max-w-page px-4 pt-12 pb-8 md:px-6">
        <h2 className="font-display text-h4">{t('Explore top skills and certifications')}</h2>
        <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-4">
          {footerSkillGroups.map((group) => (
            <div key={group.title}>
              <h3 className="text-label text-white">{t(group.title)}</h3>
              <ul className="mt-3 flex flex-col gap-2">
                {group.links.map((l) => (
                  <li key={l.label}>
                    <Link href={l.href} className={footLink}>
                      {t(l.label)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* Company link columns */}
      <div className="border-t border-gray-700">
        <div className="mx-auto grid max-w-page grid-cols-2 gap-x-6 gap-y-8 px-4 py-10 md:grid-cols-4 md:px-6">
          {footerColumns.map((col) => (
            <div key={col.title}>
              <h2 className="text-label text-white">{t(col.title)}</h2>
              <ul className="mt-3 flex flex-col gap-2">
                {col.links.map((l) => (
                  <li key={l.label}>
                    <Link href={l.href} className={footLink}>
                      {t(l.label)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom row: logo, copyright, cookie settings, language */}
      <div className="border-t border-gray-700">
        <div className="mx-auto flex max-w-page flex-col gap-4 px-4 py-6 sm:flex-row sm:items-center sm:justify-between md:px-6">
          <div className="flex items-center gap-4">
            <Image src={logoReversed} alt="Qademy" className="h-7 w-auto" />
            <p className="text-caption text-gray-300">© {new Date().getFullYear()} Qademy</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/cookies" className="text-body-sm text-gray-300 hover:text-white hover:underline">
              {t('Cookie settings')}
            </Link>
            {/* The languages the person learns in (FR-ACC-007). */}
            <Link
              href="/course-languages"
              className="inline-flex h-10 items-center gap-2 rounded-md border border-gray-300 px-3 text-body-sm text-white hover:bg-gray-700"
            >
              <GlobeIcon size={18} />
              <span>
                <span className="sr-only">{t('Course languages:')} </span>
                {languages.length ? languageList(languages) : t('All languages')}
              </span>
            </Link>
            {/* The currency shown beside rupee prices (FR-PAY-003). */}
            <Link href="/currency" className="inline-flex h-10 items-center rounded-md border border-gray-300 px-3 text-body-sm text-white hover:bg-gray-700">
              <span className="sr-only">{t('Currency:')}&nbsp;</span>
              {chosen ?? automatic}
            </Link>
            <LanguageSwitch variant="footer" />
            <ThemeSwitch variant="footer" />
          </div>
        </div>
      </div>
    </footer>
  );
}
