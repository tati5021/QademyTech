import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SocialSignupForm } from '@/components/auth/social-signup-form';
import { getPendingSocialSignup } from '@/lib/oauth';
import { getSessionUser } from '@/lib/session';

export const metadata = { title: 'Finish signing up' };

/** After signing in with Google, LinkedIn or GitHub for the first time (FR-ACC-002). */
export default async function SocialSignupPage() {
  if (await getSessionUser()) redirect('/my-learning');
  const pending = await getPendingSocialSignup();
  return (
    <section className="flex-1 bg-bg-subtle px-4 py-10 md:px-12 md:py-14">
      <div className="mx-auto w-full max-w-[520px]">
        {pending ? (
          <>
            <h1 className="font-display text-h2 md:text-h1">Finish creating your account</h1>
            <p className="mt-2 text-body text-text-secondary">
              You signed in with {pending.providerName}. Check your details and accept the Terms to create your Qademy account.
            </p>
            <div className="mt-8">
              <SocialSignupForm pending={pending} />
            </div>
          </>
        ) : (
          <>
            <h1 className="font-display text-h2 md:text-h1">Your sign-in has expired</h1>
            <p className="mt-2 text-body text-text-secondary">It took too long, or was started in another browser. Please start again.</p>
            <p className="mt-6 flex gap-4">
              <Link href="/signup" className="font-bold text-primary underline underline-offset-2 hover:text-primary-hover">
                Sign up
              </Link>
              <Link href="/login" className="font-bold text-primary underline underline-offset-2 hover:text-primary-hover">
                Log in
              </Link>
            </p>
          </>
        )}
      </div>
    </section>
  );
}
