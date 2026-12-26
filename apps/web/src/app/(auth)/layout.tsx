import Image from 'next/image';
import Link from 'next/link';
import logo from '@qademy/brand/logos/qademy-logo.svg';
import logoReversed from '@qademy/brand/logos/qademy-logo-reversed.svg';
import { CookieBanner } from '@/components/cookies/cookie-banner';
import { ThemeSwitch } from '@/components/theme-switch';
import { getT } from '@/lib/i18n';

const barLink = 'rounded-md px-3 py-2 text-body-sm text-text transition-colors hover:bg-teal-100 hover:text-teal-800';

/** Focused layout for sign-up and log-in: a slim top bar instead of the full site header and footer. */
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const t = await getT();
  return (
    <>
      <CookieBanner />
      <header className="border-b border-border bg-bg">
        <div className="flex h-14 items-center justify-between gap-4 px-4 md:px-6">
          <Link href="/" aria-label={t('Qademy home')} className="shrink-0">
            <Image src={logo} alt={t('Qademy')} className="h-6 w-auto dark:hidden" priority />
            <Image src={logoReversed} alt={t('Qademy')} className="hidden h-6 w-auto dark:block" priority />
          </Link>
          <nav aria-label={t('Quick links')} className="flex items-center gap-1">
            <Link href="/courses" className={barLink}>
              {t('Explore courses')}
            </Link>
            <Link href="/instructor" className={`${barLink} hidden sm:block`}>
              {t('Teach on Qademy')}
            </Link>
            <ThemeSwitch />
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">{children}</main>
    </>
  );
}
