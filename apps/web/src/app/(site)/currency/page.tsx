import Link from 'next/link';
import { CurrencySetting } from '@/components/account/preferences-form';
import { getCurrencyChoice } from '@/lib/currency';
import { getSessionUser } from '@/lib/session';
import { getT } from '@/lib/i18n';
import { rich } from '@/lib/rich';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Currency') };
}

/** The currency chooser the footer opens (FR-PAY-003), for guests as well as signed-in people. */
export default async function CurrencyPage() {
  const t = await getT();
  const [user, { chosen, automatic }] = await Promise.all([getSessionUser(), getCurrencyChoice()]);
  return (
    <section className="mx-auto flex max-w-page flex-col gap-6 px-4 py-8 md:px-6 md:py-12">
      <div>
        <h1 className="font-display text-h1">{t('Currency')}</h1>
        <p className="mt-2 max-w-2xl text-body-lg text-text-secondary">
          {t('See about how much courses cost in your own currency.')}{' '}
          {user ? (
            <>
              {rich(t, 'It’s saved with your account; you’ll also find it in {link}.', { link: <Link href="/account#preferences" className="text-primary underline underline-offset-2 hover:text-primary-hover">
                {t('Account preferences')}
              </Link> })}
            </>
          ) : (
            t('It’s saved on this device. Log in to keep it with your account.')
          )}
        </p>
      </div>
      <CurrencySetting initial={chosen} automatic={automatic} signedIn={!!user} />
    </section>
  );
}
