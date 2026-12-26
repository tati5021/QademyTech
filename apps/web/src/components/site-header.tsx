import Image from 'next/image';
import Link from 'next/link';
import logo from '@qademy/brand/logos/qademy-logo.svg';
import logoReversed from '@qademy/brand/logos/qademy-logo-reversed.svg';
import { getT } from '@/lib/i18n';
import { getSessionUser } from '@/lib/session';
import { getCategories } from '@/lib/catalog';
import { getCart, getUnreadCount } from '@/lib/learning';
import { AccountMenu, BusinessMenu, CartMenu, ExploreMenu, NotificationsMenu, TeachMenu } from './header-menus';
import { headerIconItem as iconButton, headerItem } from './header-styles';
import { GlobeIcon, HeartIcon, SearchIcon } from './icons';
import { ThemeSwitch } from './theme-switch';

const button = 'h-10 items-center rounded-md px-4 text-button transition-colors';

export async function SiteHeader() {
  // The live categories go into the Explore menu; without the API the menu keeps its built-in entries.
  const [t, user, categories, cart, unread] = await Promise.all([getT(), getSessionUser(), getCategories().catch(() => []), getCart(), getUnreadCount()]);
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg">
      <nav aria-label={t('Main')} className="mx-auto flex h-16 max-w-page items-center gap-2 px-4 max-[339px]:gap-1 max-[339px]:px-2 sm:gap-3 md:h-18 md:px-6">
        <Link href="/" className="shrink-0" aria-label={t('Qademy home')}>
          <Image src={logo} alt="Qademy" className="h-7 w-auto md:h-8 dark:hidden" priority />
          <Image src={logoReversed} alt="Qademy" className="hidden h-7 w-auto md:h-8 dark:block" priority />
        </Link>

        {/* Hover menus, as on large course marketplaces: Explore opens a cascading category menu. */}
        <ExploreMenu categories={categories} />

        <Link href="/subscribe" className={`${headerItem} hidden lg:flex`}>
          {t('Subscribe')}
        </Link>

        <form action="/courses" role="search" aria-label={t('Courses')} className="hidden min-w-0 flex-1 md:block">
          <label className="flex h-11 items-center gap-2 rounded-full border border-border-strong bg-bg px-4 text-text-secondary focus-within:border-focus focus-within:outline-2 focus-within:outline-focus">
            <SearchIcon size={18} />
            <span className="sr-only">{t('Search courses')}</span>
            <input
              type="search"
              name="q"
              placeholder={t('What do you want to learn?')}
              className="min-w-0 flex-1 bg-transparent text-body-sm text-text outline-none placeholder:text-text-secondary"
            />
          </label>
        </form>

        {/* Tight on phones, so a signed-in header (search, cart, bell, account) fits in 320 px, also with a scrollbar in it. */}
        <div className="ml-auto flex items-center gap-0.5 max-[339px]:gap-0 sm:gap-2 md:ml-0">
          <BusinessMenu />
          <TeachMenu />
          <Link href="/courses" className={`${iconButton} md:hidden`} aria-label={t('Search courses')}>
            <SearchIcon />
          </Link>
          {/* The wishlist (FR-DSC-006); on phones it is in the account menu, so the header still fits 320 px. */}
          {user && (
            <Link href="/wishlist" className={`${iconButton} hidden sm:grid`} aria-label={t('Wishlist')} title={t('Wishlist')}>
              <HeartIcon />
            </Link>
          )}
          <CartMenu cart={cart} />
          {user && <NotificationsMenu initialUnread={unread?.unread ?? 0} />}
          {user ? (
            <AccountMenu user={user} />
          ) : (
            <>
              <Link href="/login" className={`${button} ml-1 hidden border border-text text-text hover:bg-bg-muted sm:inline-flex`}>
                {t('Log in')}
              </Link>
              <Link href="/signup" className={`${button} ml-1 inline-flex bg-primary text-on-primary hover:bg-primary-hover`}>
                {t('Sign up')}
              </Link>
            </>
          )}
          <ThemeSwitch className="hidden sm:block" />
          <Link
            href="/course-languages"
            className={`${iconButton} ml-1 hidden border border-text md:grid`}
            aria-label={t('Languages')}
            title={t('Languages')}
          >
            <GlobeIcon />
          </Link>
        </div>
      </nav>
    </header>
  );
}
