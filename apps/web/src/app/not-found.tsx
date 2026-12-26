import { NotFoundPage } from '@/components/not-found-page';
import SiteLayout from './(site)/layout';
import { getT } from '@/lib/i18n';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Page not found') };
}

/** An address that matches no page: it has no layout of its own, so it borrows the site's. */
export default function NotFound() {
  return (
    <SiteLayout>
      <NotFoundPage />
    </SiteLayout>
  );
}
