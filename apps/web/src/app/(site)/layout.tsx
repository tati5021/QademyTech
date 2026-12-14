import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';

/** The main site chrome: header with menus, and footer. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">{children}</main>
      <SiteFooter />
    </>
  );
}
