import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/session';
import { oauthErrorMessage } from '@qademy/shared';
import { AlertNote } from '@/components/auth/form-parts';
import { nextQuery, safeNextPath } from '@/lib/next-path';
import { getOAuthProviders } from '@/lib/oauth';
import Link from 'next/link';
import { SignupWizard } from '@/components/auth/signup-wizard';
import { SignupIllustration } from '@/components/auth/signup-illustration';
import { getT } from '@/lib/i18n';
import { rich } from '@/lib/rich';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Sign up') };
}

export default async function SignupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const t = await getT();
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const oauthError = oauthErrorMessage(params.oauth_error);
  // Already signed in: nothing to do here.
  if (await getSessionUser()) redirect(next ?? '/my-learning');
  const providers = await getOAuthProviders();
  return (
    <div className="grid flex-1 lg:grid-cols-2">
      {/* Form side: on the right from lg up */}
      <section className="bg-bg-subtle px-4 py-10 md:px-12 md:py-14 lg:order-2">
        <div className="mx-auto w-full max-w-[520px]">
          <h1 className="font-display text-h2 md:text-h1">{t('Create your Qademy account')}</h1>
          <p className="mt-2 text-body text-text-secondary">
            {rich(t, 'Already have an account? {link}', { link: <Link href={`/login${nextQuery(next)}`} className="font-bold text-primary underline underline-offset-2 hover:text-primary-hover">
              {t('Log in')}
            </Link> })}
          </p>
          <div className="mt-10">
            {oauthError && (
            <div className="mb-6">
              <AlertNote>{oauthError}</AlertNote>
            </div>
          )}
          <SignupWizard providers={providers} next={next} />
          </div>
          <p className="mt-12 text-caption text-text-secondary">{t('© {getFullYear} Qademy. All rights reserved.', { getFullYear: new Date().getFullYear() })}</p>
        </div>
      </section>

      {/* Illustration side: on the left, hidden on small screens */}
      <aside className="hidden items-center justify-center bg-bg px-12 py-14 lg:order-1 lg:flex">
        <SignupIllustration className="dark-ink h-auto w-full max-w-[560px]" />
      </aside>
    </div>
  );
}
