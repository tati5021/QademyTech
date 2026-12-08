import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/session';
import { nextQuery, safeNextPath } from '@/lib/next-path';
import Link from 'next/link';
import { SignupWizard } from '@/components/auth/signup-wizard';
import { SignupIllustration } from '@/components/auth/signup-illustration';

export const metadata = { title: 'Sign up' };

export default async function SignupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const next = safeNextPath((await searchParams).next);
  // Already signed in: nothing to do here.
  if (await getSessionUser()) redirect(next ?? '/my-learning');
  return (
    <div className="grid flex-1 lg:grid-cols-2">
      {/* Form side: on the right from lg up */}
      <section className="bg-bg-subtle px-4 py-10 md:px-12 md:py-14 lg:order-2">
        <div className="mx-auto w-full max-w-[520px]">
          <h1 className="font-display text-h2 md:text-h1">Create your Qademy account</h1>
          <p className="mt-2 text-body text-text-secondary">
            Already have an account?{' '}
            <Link href={`/login${nextQuery(next)}`} className="font-bold text-primary underline underline-offset-2 hover:text-primary-hover">
              Log in
            </Link>
          </p>
          <div className="mt-10">
            <SignupWizard />
          </div>
          <p className="mt-12 text-caption text-text-secondary">© {new Date().getFullYear()} Qademy. All rights reserved.</p>
        </div>
      </section>

      {/* Illustration side: on the left, hidden on small screens */}
      <aside className="hidden items-center justify-center bg-bg px-12 py-14 lg:order-1 lg:flex">
        <SignupIllustration className="h-auto w-full max-w-[560px]" />
      </aside>
    </div>
  );
}
