'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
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
  const [autoRenew, setAutoRenew] = useState(false);
  /** The checkout that is open is for turning automatic renewal on, not for paying. */
  const turningOn = useRef(false);
  const day = (iso: string) => dated(t, formatInZone(iso, 'longDate', timeZone));
  const { pay, busy, error, dialog } = useCheckout({
    onPaid: (r) => {
      if (turningOn.current) setNotice({ text: t('Automatic renewal is on. Nothing was charged now.') });
      else setNotice({ text: r.subscribedUntil ? t('Thank you. Your subscription is paid for until {subscribedUntil}.', { subscribedUntil: day(r.subscribedUntil) }) : t('Thank you. Your subscription is paid for.') });
      studioRequest<SubscriptionOffer>('GET', '/subscription').then(setOffer, () => undefined);
      router.refresh(); // the courses' and header's own state
    },
  });

  const { mine } = offer;
  const renewal = mine?.renewal ?? null;
  const change = async (action: 'cancel' | 'resume') => {
    setSaving(true);
    setNotice(null);
    try {
      const next = await studioRequest<SubscriptionOffer>('POST', `/subscription/${action}`);
      setOffer(next);
      setNotice({ text: action === 'cancel' ? (!next.mine!.active ? t('Cancelled. Nothing more is charged.') : renewal ? t('Cancelled. Nothing more is charged, and your courses stay open until {accessUntil}.', { accessUntil: day(next.mine!.accessUntil) }) : t('Cancelled. Your courses stay open until {accessUntil}.', { accessUntil: day(next.mine!.accessUntil) })) : t('Your subscription is no longer cancelled. We’ll remind you before it ends.') });
    } catch (err) {
      setNotice({ text: t(messageOf(err)), error: true });
    } finally {
      setSaving(false);
      setAsking(false);
    }
  };
  const subscribe = (plan: SubscriptionPlan, priceMinor: number) => {
    setNotice(null);
    turningOn.current = false;
    void pay(() => apiPost<CheckoutReply>('/subscription/checkout', { plan, priceMinor, ...(offerRenewal && autoRenew ? { autoRenew } : {}) }));
  };
  const turnOn = (priceMinor: number) => {
    setNotice(null);
    turningOn.current = true;
    void pay(() => apiPost<CheckoutReply>('/subscription/auto-renew', { priceMinor }));
  };

  // Chosen with the first payment; a running subscription turns it on by itself, above.
  const offerRenewal = offer.autoRenewal && !mine?.active;
  const myPrice = offer.plans.find((p) => p.plan === mine?.plan)?.priceMinor ?? 0;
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
                <b>{t(subscriptionTitle(mine.plan))}</b>, {mine.cancelled ? t('cancelled') : t('paid for')}{rich(t, '. Your courses are open until {b}.', { b: <b>{day(renewal?.failed ? renewal.openUntil : mine.accessUntil)}</b> })}
              </p>
              <p className="mt-1 text-body-sm text-text-secondary">
                {renewal
                  ? renewal.failed
                    ? t('Your last automatic payment of {price} didn’t go through. We’re trying again over the next days.', { price: money(renewal.priceMinor, offer.currency) })
                    : t(mine.plan === 'ANNUAL' ? 'It renews automatically: {price} is charged on {chargeOn}, and then each year, until you cancel. We’ll email you before each charge.' : 'It renews automatically: {price} is charged on {chargeOn}, and then each month, until you cancel. We’ll email you before each charge.', { price: money(renewal.priceMinor, offer.currency), chargeOn: day(renewal.chargeOn) })
                  : mine.cancelled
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
                    <span className="text-body-sm">{renewal?.failed ? t('Cancel? Your courses close now.') : t('Cancel? Your courses stay open until {accessUntil}.', { accessUntil: day(mine.accessUntil) })}</span>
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
              {offer.open && mine.canTurnOnRenewal && (
                <div className="mt-4 border-t border-border pt-4">
                  <p id="auto-renew-help" className="text-body-sm text-text-secondary">
                    {t(mine.plan === 'ANNUAL' ? 'Prefer not to pay by hand? With automatic renewal, {price} is charged on {chargeOn} and then each year, until you cancel. Nothing is paid now.' : 'Prefer not to pay by hand? With automatic renewal, {price} is charged on {chargeOn} and then each month, until you cancel. Nothing is paid now.', { price: money(myPrice, offer.currency), chargeOn: day(mine.accessUntil) })}
                    {offer.gateway === 'RAZORPAY' && ' ' + t('Razorpay may take a few rupees to check your account, and gives them back.')}
                  </p>
                  <button type="button" className={`${secondaryBtn} mt-3`} disabled={busy || saving} aria-describedby="auto-renew-help" onClick={() => turnOn(myPrice)}>
                    {t('Turn on automatic renewal')}
                  </button>
                </div>
              )}
            </>
          ) : (
            <p className="mt-2 text-body">
              {t('Your subscription ended on {accessUntil}. Your progress is kept: subscribe again to carry on where you left off.', { accessUntil: day(mine.accessUntil) })}
            </p>
          )}
        </section>
      )}

      {renewal ? null : !offer.open ? (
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
          {offerRenewal && offer.signedIn && (
            <div className="mt-4 max-w-3xl rounded-lg border border-border p-4">
              <label className="flex items-center gap-2 text-body font-semibold">
                <input type="checkbox" className="size-5 accent-primary" checked={autoRenew} disabled={busy} aria-describedby="auto-renew-choice" onChange={(e) => setAutoRenew(e.target.checked)} />
                {t('Renew automatically')}
              </label>
              <p id="auto-renew-choice" className="mt-1 text-body-sm text-text-secondary">
                {t('The same price is charged again each time the month or year ends, until you cancel. We’ll email you before each charge. If you leave this off, nothing is charged unless you pay again.')}
              </p>
            </div>
          )}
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
