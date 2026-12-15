import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { TimeZoneProvider } from '@/components/time-zone';
import { getTimeZone } from '@/lib/session';

/** The main site chrome: header with menus, and footer. Dates and times show in the person's time zone (FR-ACC-007). */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <TimeZoneProvider timeZone={await getTimeZone()}>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">{children}</main>
      <SiteFooter />
    </TimeZoneProvider>
  );
}
