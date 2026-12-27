'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { formatInZone, SUBSCRIPTION_PLAN_LABEL, subscriptionTitle, type CheckoutReply, type SubscriptionOffer, type SubscriptionPlan } from '@qademy/shared';
import { primaryBtn, secondaryBtn } from '@/components/builder/ui';
import { apiPost } from '@/lib/api';
import { money } from '@/lib/money';
import { messageOf, studioRequest } from '@/lib/studio-client';
import { useCheckout } from './checkout';
import { NoRefunds } from './no-refunds';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';
import { dated } from '@/lib/counts';

/** The learner's subscription with Cancel and Resume (FR-PAY-009), and the plans to pay for (FR-PAY-008). */
export function SubscriptionPanel({ initial, timeZone }: { initial: SubscriptionOffer; timeZone: string }) {
  const t = useT();
  const router = useRouter();
  const [offer, setOffer] = useState(initial);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const day = (iso: string) => dated(t, formatInZone(iso, 'longDate', timeZone));
  const { pay, busy, error, dialog } = useCheckout({
    onPaid: (r) => {
      setNotice({ text: r.subscribedUntil ? t('Thank you. Your subscription is paid for until {subscribedUntil}.', { subscribedUntil: day(r.subscribedUntil) }) : t('Thank you. Your subscription is paid for.') });
      studioRequest<SubscriptionOffer>('GET', '/subscription').then(setOffer, () => undefined);
      router.refresh(); // the courses' and header's own state
    },
  });

  const { mine } = offer;
  const change = async (action: 'cancel' | 'resume') => {
    setSaving(true);
    setNotice(null);
    try {
      const next = await studioRequest<SubscriptionOffer>('POST', `/subscription/${action}`);
      setOffer(next);
      setNotice({ text: action === 'cancel' ? t('Cancelled. Your courses stay open until {accessUntil}.', { accessUntil: day(next.mine!.accessUntil) }) : t('Your subscription is no longer cancelled. We’ll remind you before it ends.') });
    } catch (err) {
      setNotice({ text: t(messageOf(err)), error: true });
    } finally {
      setSaving(false);
      setAsking(false);
    }
  };
  const subscribe = (plan: SubscriptionPlan, priceMinor: number) => {
    setNotice(null);
    void pay(() => apiPost<CheckoutReply>('/subscription/checkout', { plan, priceMinor }));
  };

  const monthly = offer.plans.find((p) => p.plan === 'MONTHLY')!.priceMinor;
  return (
    <>
      <p role={notice?.error ? 'alert' : 'status'} className={`mt-4 min-h-6 text-body-sm ${notice?.error ? 'text-danger-600' : 'text-success-600'}`}>
        {notice?.text}
      </p>

      {mine && (
        <section aria-labelledby="mine" className="mt-2 max-w-3xl rounded-lg border border-primary bg-bg-subtle p-5">
          <h2 id="mine" className="font-display text-h4">
            {t('Your subscription')}
          </h2>
          {mine.active ? (
            <>
              <p className="mt-2 text-body">
                <b>{t(subscriptionTitle(mine.plan))}</b>, {mine.cancelled ? t('cancelled') : t('paid for')}{rich(t, '. Your courses are open until {b}.', { b: <b>{day(mine.accessUntil)}</b> })}
              </p>
              <p className="mt-1 text-body-sm text-text-secondary">
                {mine.cancelled
                  ? t('You won’t be reminded to renew. Your progress is kept after that day.')
                  : t('It doesn’t renew by itself. We’ll remind you before it ends, and nothing is charged unless you pay again.')}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {mine.cancelled ? (
                  <button type="button" className={secondaryBtn} disabled={saving} onClick={() => void change('resume')}>
                    {t('Keep my subscription')}
                  </button>
                ) : asking ? (
                  <>
                    <span className="text-body-sm">{t('Cancel? Your courses stay open until {accessUntil}.', { accessUntil: day(mine.accessUntil) })}</span>
                    <button type="button" className={primaryBtn} disabled={saving} autoFocus onClick={() => void change('cancel')}>
                      {t('Yes, cancel')}
                    </button>
                    <button type="button" className={secondaryBtn} disabled={saving} onClick={() => setAsking(false)}>
                      {t('No, keep it')}
                    </button>
                  </>
                ) : (
                  <button type="button" className={secondaryBtn} onClick={() => setAsking(true)}>
                    {t('Cancel subscription')}
                  </button>
                )}
                <Link href="/purchases" className="text-body-sm text-primary underline underline-offset-2">
                  {t('Receipts')}
                </Link>
              </div>
            </>
          ) : (
            <p className="mt-2 text-body">
              {t('Your subscription ended on {accessUntil}. Your progress is kept: subscribe again to carry on where you left off.', { accessUntil: day(mine.accessUntil) })}
            </p>
          )}
        </section>
      )}

      {!offer.open ? (
        <p className="mt-6 max-w-3xl rounded-lg border border-border bg-bg-subtle p-5 text-body">
          {mine?.active ? t('The next period can’t be paid just now.') : t('Subscriptions aren’t on sale yet.')}{' '}{rich(t, 'You can {link} and keep them for good.', { link: <Link href="/courses" className="font-semibold text-primary underline underline-offset-2">
            {t('buy single courses')}
          </Link> })}
        </p>
      ) : mine && !mine.canPay ? (
        <p className="mt-6 text-body-sm text-text-secondary">{t('You can pay for the next period from {day}.', { day: day(mine.payFrom!) })}</p>
      ) : (
        <>
          {mine?.active && <h2 className="mt-8 font-display text-h4">{t('Pay for the next period, from {accessUntil}', { accessUntil: day(mine.accessUntil) })}</h2>}
          <ul className="mt-6 grid max-w-3xl gap-4 sm:grid-cols-2" aria-label={t('Plans')}>
            {offer.plans.map((p) => {
              const saved = p.plan === 'ANNUAL' ? Math.round((1 - p.priceMinor / (monthly * 12)) * 100) : 0;
              return (
                <li key={p.plan} className="flex flex-col rounded-lg border border-border p-5">
                  <h2 className="font-display text-h4">{t(SUBSCRIPTION_PLAN_LABEL[p.plan])}</h2>
                  <p className="mt-2 text-price">
                    {money(p.priceMinor, offer.currency)} <span className="text-body-sm font-normal text-text-secondary">{p.plan === 'ANNUAL' ? t('for a year') : t('for a month')}{t(', GST included')}</span>
                  </p>
                  <p className="mt-1 min-h-5 text-body-sm text-success-600">{saved > 0 && t('{saved}% less than paying monthly', { saved })}</p>
                  <div className="mt-4">
                    {offer.signedIn ? (
                      <button type="button" className={`${primaryBtn} w-full`} disabled={busy} aria-busy={busy} aria-describedby="subscribe-refunds" onClick={() => subscribe(p.plan, p.priceMinor)}>
                        {t('{action} {period}', { action: mine?.active ? t('Renew') : t('Subscribe'), period: p.plan === 'ANNUAL' ? t('for a year') : t('for a month') })}
                      </button>
                    ) : (
                      <Link href="/login?next=/subscribe" className={`${primaryBtn} w-full`}>
                        {t('Log in to subscribe {period}', { period: p.plan === 'ANNUAL' ? t('for a year') : t('for a month') })}
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 max-w-3xl text-caption text-text-secondary">
            {offer.gateway === 'SANDBOX' ? t('Test mode: no real payment is taken.') + ' ' : t('Pay securely through Razorpay.') + ' '}
            {t('You can cancel at any time and keep your courses open until the paid time ends. Certificates you earn, and courses you buy, stay yours.')}{' '}
            <NoRefunds id="subscribe-refunds" />
          </p>
        </>
      )}
      {error && (
        <p role="alert" className="mt-3 text-body-sm text-danger-600">
          {error}
        </p>
      )}
      {dialog}
    </>
  );
}
