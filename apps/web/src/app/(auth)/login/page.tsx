import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/session';
import { homePathFor, oauthErrorMessage } from '@qademy/shared';
import { AlertNote } from '@/components/auth/form-parts';
import { nextQuery, safeNextPath } from '@/lib/next-path';
import { getOAuthProviders } from '@/lib/oauth';
import Image from 'next/image';
import Link from 'next/link';
import mark from '@qademy/brand/logos/qademy-mark.svg';
import { LoginForm } from '@/components/auth/login-form';
import { LoginShowcase } from '@/components/auth/login-showcase';
import { getT } from '@/lib/i18n';
import { rich } from '@/lib/rich';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Log in') };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const t = await getT();
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const oauthError = oauthErrorMessage(params.oauth_error);
  // Already signed in: nothing to do here.
  const user = await getSessionUser();
  if (user) redirect(next ?? homePathFor(user));
  const providers = await getOAuthProviders();
  return (
    <div className="mx-auto grid w-full max-w-page flex-1 gap-10 px-4 py-10 md:px-6 md:py-14 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-16">
      <section className="mx-auto flex w-full max-w-[460px] flex-col lg:order-2 lg:pt-8">
        <Image src={mark} alt="" className="size-12" priority />
        <h1 className="mt-6 font-display text-h2 font-normal md:text-h1 md:font-normal">
          {rich(t, 'Log in to {strong}', { strong: <strong className="font-extrabold">{t('Qademy')}</strong> })}
        </h1>
        <p className="mt-2 text-body text-text-secondary">
          {rich(t, 'Don’t have an account? {link}', { link: <Link href={`/signup${nextQuery(next)}`} className="font-bold text-primary underline underline-offset-2 hover:text-primary-hover">
            {t('Create an account')}
          </Link> })}
        </p>

        <div className="mt-10">
          {oauthError && (
            <div className="mb-6">
              <AlertNote>{oauthError}</AlertNote>
            </div>
          )}
          <LoginForm providers={providers} next={next} />
        </div>

        <p className="mt-12 text-caption text-text-secondary">
          {rich(t, '© {getFullYear} Qademy. All rights reserved. {link}', { getFullYear: new Date().getFullYear(), link: <Link href="/privacy" className="underline underline-offset-2 hover:text-text">
            {t('Privacy')}
          </Link> })}
        </p>
      </section>

      <aside className="hidden lg:order-1 lg:block">
        <LoginShowcase />
      </aside>
    </div>
  );
}
