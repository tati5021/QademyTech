import { CookieBanner } from '@/components/cookies/cookie-banner';
import { WishlistProvider } from '@/components/catalog/wishlist';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { LocalRateProvider } from '@/components/local-price';
import { TimeZoneProvider } from '@/components/time-zone';
import { getLocalRate } from '@/lib/currency';
import { getWishlistSlugs } from '@/lib/learning';
import { getSessionUser, getTimeZone } from '@/lib/session';

/**
 * The main site chrome: header with menus, and footer. Dates and times show in the person's time zone (FR-ACC-007);
 * prices show about how much they are in the person's currency (FR-PAY-003);
 * the hearts on course cards know the signed-in person's wishlist (FR-DSC-006).
 */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [timeZone, user, wishlist, rate] = await Promise.all([getTimeZone(), getSessionUser(), getWishlistSlugs(), getLocalRate()]);
  return (
    <TimeZoneProvider timeZone={timeZone}>
      <WishlistProvider initial={wishlist?.slugs ?? []} signedIn={!!user}>
        <LocalRateProvider rate={rate}>
          <CookieBanner />
          <SiteHeader />
          <main id="main" tabIndex={-1} className="flex-1 outline-none">{children}</main>
          <SiteFooter />
        </LocalRateProvider>
      </WishlistProvider>
    </TimeZoneProvider>
  );
}
