import Link from 'next/link';
import { AFFILIATE_TERMS, AFFILIATE_TERMS_VERSION } from '@qademy/shared';
import { getT } from '@/lib/i18n';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Affiliate Terms') };
}

/** The Qademy Affiliate Terms (FR-PAY-011), open to everyone. */
export default async function AffiliateTermsPage() {
  const tx = await getT();
  return (
    <section className="mx-auto max-w-3xl px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h1">{tx('Qademy Affiliate Terms')}</h1>
      <p className="mt-2 text-body text-text-secondary">{tx('Version {value}. Affiliates accept these terms when they join the affiliate program.', { value: AFFILIATE_TERMS_VERSION })}</p>
      <ol className="mt-8 space-y-6">
        {AFFILIATE_TERMS.map((t, i) => (
          <li key={t.heading}>
            <h2 className="font-display text-h4">{`${i + 1}. ${t.heading}`}</h2>
            <p className="mt-2 text-body">{t.text}</p>
          </li>
        ))}
      </ol>
      <p className="mt-10">
        <Link href="/affiliate" className="text-primary underline underline-offset-2">
          {tx('The affiliate program')}
        </Link>
      </p>
    </section>
  );
}
