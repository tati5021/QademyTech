import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/session';
import { nextQuery, safeNextPath } from '@/lib/next-path';
import Image from 'next/image';
import Link from 'next/link';
import mark from '@qademy/brand/logos/qademy-mark.svg';
import { LoginForm } from '@/components/auth/login-form';
import { LoginShowcase } from '@/components/auth/login-showcase';

export const metadata = { title: 'Log in' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const next = safeNextPath((await searchParams).next);
  // Already signed in: nothing to do here.
  if (await getSessionUser()) redirect(next ?? '/my-learning');
  return (
    <div className="mx-auto grid w-full max-w-page flex-1 gap-10 px-4 py-10 md:px-6 md:py-14 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-16">
      <section className="mx-auto flex w-full max-w-[460px] flex-col lg:order-2 lg:pt-8">
        <Image src={mark} alt="" className="size-12" priority />
        <h1 className="mt-6 font-display text-h2 font-normal md:text-h1 md:font-normal">
          Log in to <strong className="font-extrabold">Qademy</strong>
        </h1>
        <p className="mt-2 text-body text-text-secondary">
          Don&apos;t have an account?{' '}
          <Link href={`/signup${nextQuery(next)}`} className="font-bold text-primary underline underline-offset-2 hover:text-primary-hover">
            Create an account
          </Link>
        </p>

        <div className="mt-10">
          <LoginForm />
        </div>

        <p className="mt-12 text-caption text-text-secondary">
          © {new Date().getFullYear()} Qademy. All rights reserved.{' '}
          <Link href="#" className="underline underline-offset-2 hover:text-text">
            Privacy
          </Link>
        </p>
      </section>

      <aside className="hidden lg:order-1 lg:block">
        <LoginShowcase />
      </aside>
    </div>
  );
}
