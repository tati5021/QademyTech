import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BuySeats } from '@/components/business/buy-seats';
import { CompanyForm } from '@/components/business/company-form';
import { getBusiness, getPaymentsConfig } from '@/lib/learning';
import { getSessionUser } from '@/lib/session';

export const metadata = { title: 'Buy seats for your team', robots: { index: false } };

/** Buy seats (FR-PAY-012), starting with ?course= when they come from its page. */
export default async function BuySeatsPage({ searchParams }: { searchParams: Promise<{ course?: string | string[] }> }) {
  const { course } = await searchParams;
  const slug = typeof course === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(course) ? course : null;
  if (!(await getSessionUser())) redirect(`/login?next=${encodeURIComponent(`/business/buy${slug ? `?course=${slug}` : ''}`)}`);
  const [view, payments] = await Promise.all([getBusiness(), getPaymentsConfig()]);

  return (
    <section className="mx-auto max-w-3xl px-4 py-8 md:px-6 md:py-12">
      <Link href="/business" className="text-body-sm text-text-secondary hover:text-primary">
        ← {view?.company ? 'Your team' : 'Qademy Business'}
      </Link>
      <h1 className="mt-2 font-display text-h1">Buy seats for your team</h1>
      {!view ? (
        <p className="mt-6 text-body text-text-secondary">We couldn’t load this page just now. Please try again in a moment.</p>
      ) : !payments?.gateway ? (
        <p className="mt-6 text-body text-text-secondary">Payments are not available right now. Please try again later.</p>
      ) : !view.company ? (
        <>
          <p className="mt-2 text-body-lg text-text-secondary">First, who is buying? The invoice is made out to your company.</p>
          <CompanyForm company={null} />
        </>
      ) : (
        <BuySeats company={view.company} start={slug} testMode={payments.gateway === 'SANDBOX'} />
      )}
    </section>
  );
}
