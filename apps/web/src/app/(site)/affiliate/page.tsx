import Link from 'next/link';
import { redirect } from 'next/navigation';
import { commissionOf, formatInZone } from '@qademy/shared';
import { JoinForm, LinkBuilder } from '@/components/affiliate/affiliate-home';
import { money } from '@/lib/money';
import { getSessionUser } from '@/lib/session';
import { getAffiliateHome } from '@/lib/studio';
import { getT } from '@/lib/i18n';
import { rich } from '@/lib/rich';
import { dated } from '@/lib/counts';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Affiliate program') };
}

const link = 'text-primary underline underline-offset-2';

/** The affiliate program (FR-PAY-011): joining it, and an affiliate's links and what they earned. */
export default async function AffiliatePage() {
  const t = await getT();
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/affiliate');
  const home = await getAffiliateHome();
  const a = home?.affiliate;

  return (
    <section className="mx-auto max-w-4xl px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h1">{t('Affiliate program')}</h1>
      {!home ? (
        <p className="mt-4 text-body text-text-secondary">{t('We couldn’t load the affiliate program just now. Please try again in a moment.')}</p>
      ) : (
        <>
          <p className="mt-2 max-w-3xl text-body text-text-secondary">
            {t('Share links to Qademy and earn {commissionPct}% of what people pay for courses, without GST, when they buy within', { commissionPct: home.program.commissionPct })}{' '}{home.program.windowDays === 1 ? t('a day') : t('{windowDays} days', { windowDays: home.program.windowDays })}{' '}{t('of following your link. For example, a course sold at {money} with 18% GST earns you {money2}.', { money: money(118000, 'INR'), money2: money(commissionOf(118000, 18000, home.program.commissionPct), 'INR') })}
          </p>

          {a?.suspended && (
            <div role="status" className="mt-6 rounded-lg border border-danger-600/30 bg-danger-50 px-4 py-3 text-body-sm text-danger-600">
              {rich(t, '{b} since {at}: sales from them earn no commission. Why: {reason} What you earned before stays in your balance. Contact Qademy support if you have questions.', { b: <b>{t('Your links are suspended')}</b>, at: dated(t, formatInZone(a.suspended.at, 'longDate', user.timeZone)), reason: a.suspended.reason })}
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
                    <dt className="text-label text-text-secondary">{t(name)}</dt>
                    <dd className="mt-1 font-display text-h2 tabular-nums">{value}</dd>
                    <dd className="mt-1 text-caption text-text-secondary">{t(help)}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-body-sm">
                <Link href="/instructor/earnings#commissions" className={link}>
                  {t('Your commissions, balance, payouts and statements')}
                </Link>
              </p>
              {a.termsCurrent && !a.suspended && <LinkBuilder site={home.site} code={a.code} />}
            </>
          )}

          {home.canJoin ? <JoinForm again={!!a} /> : !a && <p className="mt-8 rounded-lg border border-border bg-bg-subtle p-5 text-body">{home.why}</p>}

          {a && (
            <>
              <h2 className="mt-10 font-display text-h3">{t('Getting paid')}</h2>
              <p className="mt-2 max-w-3xl text-body-sm text-text-secondary">
                {rich(t, 'Commission joins your balance and is paid monthly. Before the first payout Qademy needs your {link} and your {link2}.', { link: <Link href="/instructor/payout" className={link}>
                  {t('payout details')}
                </Link>, link2: <Link href="/instructor/verification" className={link}>
                  {t('identity and tax details')}
                </Link> })}
              </p>
              <h2 className="mt-8 font-display text-h3">{t('What to remember')}</h2>
              <ul className="mt-2 max-w-3xl list-disc space-y-1 pl-5 text-body-sm text-text-secondary">
                <li>{t('If someone followed several affiliates’ links, the last one counts.')}</li>
                <li>{t('Sales count only when the buyer allows cookies for partner links.')}</li>
                <li>{t('There is no commission on your own purchases, courses you teach, courses bought with an instructor’s own coupon, or subscriptions.')}</li>
                <li>{t('Tell people, next to the link, that you earn from it.')}</li>
                <li>
                  {rich(t, 'The rules are in the {link}.', { link: <Link href="/affiliate/terms" className={link}>
                    {t('Affiliate Terms')}
                  </Link> })}
                </li>
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
