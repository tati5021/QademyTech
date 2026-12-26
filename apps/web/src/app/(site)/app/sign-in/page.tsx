import Link from 'next/link';
import { APP_CHALLENGE, isAppReturn } from '@qademy/shared';
import { ConnectApp } from '@/components/account/connect-app';
import { getT } from '@/lib/i18n';
import { getSessionUser } from '@/lib/session';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Sign in to the app'), robots: { index: false } };
}

const button = 'inline-flex h-11 items-center justify-center rounded-md bg-primary px-6 text-button text-on-primary hover:bg-primary-hover';

/** The mobile app opens this page in the phone's browser to sign in (NFR-014): every way of signing in works here. */
export default async function AppSignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const t = await getT();
  const { challenge, state, back } = await searchParams;
  const asked =
    typeof challenge === 'string' && APP_CHALLENGE.test(challenge) && typeof state === 'string' && /^[\w-]{8,64}$/.test(state) && typeof back === 'string' && isAppReturn(back, process.env.NODE_ENV !== 'production')
      ? { challenge, state, back }
      : null;
  const user = asked ? await getSessionUser() : null;
  const here = asked ? `/app/sign-in?${new URLSearchParams(asked)}` : '';
  return (
    <section className="mx-auto max-w-2xl px-4 py-12 md:px-6">
      <h1 className="font-display text-h1">{t('Sign in to the app')}</h1>
      {!asked ? (
        <p className="mt-3 text-body-lg text-text-secondary">{t('Open this page from the Qademy app on your phone: press Log in there.')}</p>
      ) : user ? (
        <ConnectApp {...asked} name={user.name} email={user.email} />
      ) : (
        <>
          <p className="mt-3 text-body-lg text-text-secondary">{t('Log in here, and you go back to the app.')}</p>
          <Link href={`/login?next=${encodeURIComponent(here)}`} className={`${button} mt-6`}>
            {t('Log in')}
          </Link>
        </>
      )}
    </section>
  );
}
