import Link from 'next/link';
import { getT } from '@/lib/i18n';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Account deleted') };
}

/** Shown once an account has been deleted (FR-ACC-008). */
export default async function AccountDeletedPage() {
  const t = await getT();
  return (
    <section className="mx-auto flex max-w-2xl flex-col items-start gap-4 px-4 py-16 md:px-6">
      <h1 className="font-display text-h1">{t('Your account has been deleted')}</h1>
      <p className="text-body-lg text-text-secondary">
        {t('Your personal data has been removed and you have been signed out everywhere. We have sent a confirmation to your email address.')}
      </p>
      <p className="text-body text-text-secondary">{t('You are welcome back at any time.')}</p>
      <div className="mt-2 flex gap-3">
        <Link href="/" className="inline-flex h-11 items-center rounded-md bg-primary px-5 text-button text-on-primary hover:bg-primary-hover">
          {t('Go to the home page')}
        </Link>
        <Link href="/signup" className="inline-flex h-11 items-center rounded-md px-5 text-button text-primary hover:bg-bg-subtle">
          {t('Create a new account')}
        </Link>
      </div>
    </section>
  );
}
