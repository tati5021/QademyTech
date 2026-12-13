import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PayoutForm } from '@/components/instructor/payout-form';
import { getSessionUser } from '@/lib/session';
import { getInstructorStatus } from '@/lib/studio';

export const metadata = { title: 'Apply to teach' };

/** Apply to become an instructor (FR-INS-001): accept the Instructor Terms and give payout details. */
export default async function ApplyPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/instructor/apply');
  const status = await getInstructorStatus();
  if (status?.instructor) redirect('/instructor');

  return (
    <section className="mx-auto max-w-3xl px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h1">Apply to teach on Qademy</h1>
      <p className="mt-3 text-body-lg text-text-secondary">
        Accept the Instructor Terms and tell us where to send your earnings. Your account becomes an instructor account straight away, and you can start
        building courses. Every course is reviewed before it is published.
      </p>
      <div className="mt-8">
        {status === null ? (
          <p className="text-body text-text-secondary">We couldn’t load your account just now. Please try again in a moment.</p>
        ) : !status.canApply ? (
          <div className="rounded-lg border border-border bg-bg-subtle p-6">
            <p className="font-semibold">You can’t apply yet.</p>
            <p className="mt-1 text-body-sm text-text-secondary">{status.why}</p>
            <Link href="/account" className="mt-3 inline-block text-primary hover:underline">
              Go to your account
            </Link>
          </div>
        ) : (
          <PayoutForm mode="apply" termsNeeded />
        )}
      </div>
    </section>
  );
}
