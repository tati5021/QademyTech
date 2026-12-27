import type { Metadata } from 'next';
import { TERMS, TERMS_DRAFT, TERMS_VERSION } from '@qademy/shared';
import { LegalPage } from '@/components/legal/legal-page';
import { getT } from '@/lib/i18n';
import { canonical } from '@/lib/site-url';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t('Terms of Use'), ...(TERMS_DRAFT ? { robots: { index: false } } : canonical('/terms')) };
}

/** The Terms of Use accepted at sign-up, open to everyone. Their text is in packages/shared/src/terms.ts, in English only. */
export default async function TermsPage() {
  const t = await getT();
  return (
    <LegalPage
      title={t('Terms of Use')}
      version={TERMS_VERSION}
      draft={TERMS_DRAFT}
      sections={TERMS}
      links={{
        agreement: [
          { href: '/instructor/terms', label: t('Instructor Terms') },
          { href: '/affiliate/terms', label: t('Affiliate Terms') },
          { href: '/privacy', label: t('Privacy policy') },
        ],
      }}
    />
  );
}
