import { NotFoundPage } from '@/components/not-found-page';
import SiteLayout from './(site)/layout';

export const metadata = { title: 'Page not found' };

/** An address that matches no page: it has no layout of its own, so it borrows the site's. */
export default function NotFound() {
  return (
    <SiteLayout>
      <NotFoundPage />
    </SiteLayout>
  );
}
