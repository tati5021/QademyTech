import { UnsubscribePanel } from '@/components/account/unsubscribe-panel';
import { getT } from '@/lib/i18n';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Unsubscribe'), robots: { index: false } };
}

/**
 * Where the unsubscribe link at the bottom of an optional email leads (FR-NOT-007). No log-in: the signed token in the
 * link says whose emails, and which kind, to turn off.
 */
export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return (
    <section className="mx-auto flex max-w-2xl flex-col items-start gap-4 px-4 py-16 md:px-6">
      <UnsubscribePanel token={token ?? ''} />
    </section>
  );
}
