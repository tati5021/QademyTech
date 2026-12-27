import type { Metadata } from 'next';
import { PRIVACY_POLICY, PRIVACY_POLICY_DRAFT, PRIVACY_POLICY_VERSION } from '@qademy/shared';
import { LegalPage } from '@/components/legal/legal-page';
import { getT } from '@/lib/i18n';
import { canonical } from '@/lib/site-url';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t('Privacy policy'), ...(PRIVACY_POLICY_DRAFT ? { robots: { index: false } } : canonical('/privacy')) };
}

/** The privacy policy (NFR-005), open to everyone. Its text is in packages/shared/src/privacy.ts, in English only. */
export default async function PrivacyPage() {
  const t = await getT();
  return (
    <LegalPage
      title={t('Privacy policy')}
      version={PRIVACY_POLICY_VERSION}
      draft={PRIVACY_POLICY_DRAFT}
      sections={PRIVACY_POLICY}
      links={{
        cookies: [{ href: '/cookies', label: t('Cookie settings') }],
        'your-rights': [{ href: '/account', label: t('Account') }],
      }}
    />
  );
}
