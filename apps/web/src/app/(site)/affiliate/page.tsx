import Link from 'next/link';
import { redirect } from 'next/navigation';
import { commissionOf, formatInZone } from '@qademy/shared';
import { JoinForm, LinkBuilder } from '@/components/affiliate/affiliate-home';
import { money } from '@/lib/money';
import { getSessionUser } from '@/lib/session';
import { getAffiliateHome } from '@/lib/studio';

export const metadata = { title: 'Affiliate program' };

const link = 'text-primary underline underline-offset-2';

/** The affiliate program (FR-PAY-011): joining it, and an affiliate's links and what they earned. */
export default async function AffiliatePage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/affiliate');
  const home = await getAffiliateHome();
  const a = home?.affiliate;

  return (
    <section className="mx-auto max-w-4xl px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h1">Affiliate program</h1>
      {!home ? (
        <p className="mt-4 text-body text-text-secondary">We couldn’t load the affiliate program just now. Please try again in a moment.</p>
      ) : (
        <>
          <p className="mt-2 max-w-3xl text-body text-text-secondary">
            Share links to Qademy and earn {home.program.commissionPct}% of what people pay for courses, without GST, when they buy within {home.program.windowDays === 1 ? 'a day' : `${home.program.windowDays} days`} of following
            your link. For example, a course sold at {money(118000, 'INR')} with 18% GST earns you {money(commissionOf(118000, 18000, home.program.commissionPct), 'INR')}.
          </p>

          {a?.suspended && (
            <div role="status" className="mt-6 rounded-lg border border-danger-600/30 bg-danger-50 px-4 py-3 text-body-sm text-danger-600">
              <b>Your links are suspended</b> since {formatInZone(a.suspended.at, 'longDate', user.timeZone)}: sales from them earn no commission. Why: {a.suspended.reason} What you earned before stays in your balance. Contact Qademy support if you have questions.
            </div>
          )}

          {a && (
            <>
              <dl className="mt-8 grid gap-4 sm:grid-cols-3">
                {[
                  { name: 'Clicks', value: a.clicks.toLocaleString('en-IN'), help: 'In the last 30 days' },
                  { name: 'Courses sold', value: a.sales.toLocaleString('en-IN'), help: 'Through your links so far' },
                  { name: 'Commission earned', value: money(a.commissionMinor, 'INR'), help: 'Before TDS' },
                ].map(({ name, value, help }) => (
                  <div key={name} className="flex flex-col rounded-lg border border-border p-5">
                    <dt className="text-label text-text-secondary">{name}</dt>
                    <dd className="mt-1 font-display text-h2 tabular-nums">{value}</dd>
                    <dd className="mt-1 text-caption text-text-secondary">{help}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-body-sm">
                <Link href="/instructor/earnings#commissions" className={link}>
                  Your commissions, balance, payouts and statements
                </Link>
              </p>
              {a.termsCurrent && !a.suspended && <LinkBuilder site={home.site} code={a.code} />}
            </>
          )}

          {home.canJoin ? <JoinForm again={!!a} /> : !a && <p className="mt-8 rounded-lg border border-border bg-bg-subtle p-5 text-body">{home.why}</p>}

          {a && (
            <>
              <h2 className="mt-10 font-display text-h3">Getting paid</h2>
              <p className="mt-2 max-w-3xl text-body-sm text-text-secondary">
                Commission joins your balance and is paid monthly. Before the first payout Qademy needs your{' '}
                <Link href="/instructor/payout" className={link}>
                  payout details
                </Link>{' '}
                and your{' '}
                <Link href="/instructor/verification" className={link}>
                  identity and tax details
                </Link>
                .
              </p>
              <h2 className="mt-8 font-display text-h3">What to remember</h2>
              <ul className="mt-2 max-w-3xl list-disc space-y-1 pl-5 text-body-sm text-text-secondary">
                <li>If someone followed several affiliates’ links, the last one counts.</li>
                <li>Sales count only when the buyer allows cookies for partner links.</li>
                <li>There is no commission on your own purchases, courses you teach, courses bought with an instructor’s own coupon, or subscriptions.</li>
                <li>Tell people, next to the link, that you earn from it.</li>
                <li>
                  The rules are in the{' '}
                  <Link href="/affiliate/terms" className={link}>
                    Affiliate Terms
                  </Link>
                  .
                </li>
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
