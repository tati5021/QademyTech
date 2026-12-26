import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { homePathFor } from '@qademy/shared';
import mark from '@qademy/brand/logos/qademy-mark.svg';
import { TwoStepForm } from '@/components/auth/two-step-form';
import { AlertNote } from '@/components/auth/form-parts';
import { nextQuery, safeNextPath } from '@/lib/next-path';
import { getSessionUser } from '@/lib/session';
import { getPendingSignIn } from '@/lib/two-step';
import { getT } from '@/lib/i18n';
import { rich } from '@/lib/rich';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Enter your sign-in code') };
}

/**
 * The second step of signing in (FR-ACC-006): the 6-digit code emailed after the password (or Google, LinkedIn or
 * GitHub), or a backup code.
 */
export default async function TwoStepPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const t = await getT();
  const next = safeNextPath((await searchParams).next);
  const user = await getSessionUser();
  if (user) redirect(next ?? homePathFor(user));
  const pending = await getPendingSignIn();
  return (
    <div className="mx-auto flex w-full max-w-[460px] flex-1 flex-col px-4 py-10 md:py-14">
      <Image src={mark} alt="" className="size-12" priority />
      <h1 className="mt-6 font-display text-h2 font-normal md:text-h1 md:font-normal">{t('Check your email')}</h1>
      {pending ? (
        <>
          <p className="mt-2 text-body text-text-secondary">
            {rich(t, 'Two-step sign-in is on for this account. We sent a 6-digit code to {strong}.', { strong: <strong className="text-text">{pending.email}</strong> })}
          </p>
          <div className="mt-8">
            <TwoStepForm next={next} resendInSeconds={pending.resendInSeconds} />
          </div>
        </>
      ) : (
        <div className="mt-6 flex flex-col gap-4">
          <AlertNote>{t('Your sign-in has expired. Log in again to get a new code.')}</AlertNote>
          <Link href={`/login${nextQuery(next)}`} className="inline-flex h-11 w-fit items-center justify-center rounded-md bg-primary px-6 text-button text-on-primary hover:bg-primary-hover">
            {t('Log in again')}
          </Link>
        </div>
      )}
    </div>
  );
}
