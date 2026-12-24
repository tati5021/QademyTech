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

/** The learner's subscription with Cancel and Resume (FR-PAY-009), and the plans to pay for (FR-PAY-008). */
export function SubscriptionPanel({ initial, timeZone }: { initial: SubscriptionOffer; timeZone: string }) {
  const router = useRouter();
  const [offer, setOffer] = useState(initial);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const day = (iso: string) => formatInZone(iso, 'longDate', timeZone);
  const { pay, busy, error, dialog } = useCheckout({
    onPaid: (r) => {
      setNotice({ text: r.subscribedUntil ? `Thank you. Your subscription is paid for until ${day(r.subscribedUntil)}.` : 'Thank you. Your subscription is paid for.' });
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
      setNotice({ text: action === 'cancel' ? `Cancelled. Your courses stay open until ${day(next.mine!.accessUntil)}.` : 'Your subscription is no longer cancelled. We’ll remind you before it ends.' });
    } catch (err) {
      setNotice({ text: messageOf(err), error: true });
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
            Your subscription
          </h2>
          {mine.active ? (
            <>
              <p className="mt-2 text-body">
                <b>{subscriptionTitle(mine.plan)}</b>, {mine.cancelled ? 'cancelled' : 'paid for'}. Your courses are open until <b>{day(mine.accessUntil)}</b>.
              </p>
              <p className="mt-1 text-body-sm text-text-secondary">
                {mine.cancelled
                  ? 'You won’t be reminded to renew. Your progress is kept after that day.'
                  : 'It doesn’t renew by itself. We’ll remind you before it ends, and nothing is charged unless you pay again.'}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {mine.cancelled ? (
                  <button type="button" className={secondaryBtn} disabled={saving} onClick={() => void change('resume')}>
                    Keep my subscription
                  </button>
                ) : asking ? (
                  <>
                    <span className="text-body-sm">Cancel? Your courses stay open until {day(mine.accessUntil)}.</span>
                    <button type="button" className={primaryBtn} disabled={saving} autoFocus onClick={() => void change('cancel')}>
                      Yes, cancel
                    </button>
                    <button type="button" className={secondaryBtn} disabled={saving} onClick={() => setAsking(false)}>
                      No, keep it
                    </button>
                  </>
                ) : (
                  <button type="button" className={secondaryBtn} onClick={() => setAsking(true)}>
                    Cancel subscription
                  </button>
                )}
                <Link href="/purchases" className="text-body-sm text-primary underline underline-offset-2">
                  Receipts
                </Link>
              </div>
            </>
          ) : (
            <p className="mt-2 text-body">
              Your subscription ended on {day(mine.accessUntil)}. Your progress is kept: subscribe again to carry on where you left off.
            </p>
          )}
        </section>
      )}

      {!offer.open ? (
        <p className="mt-6 max-w-3xl rounded-lg border border-border bg-bg-subtle p-5 text-body">
          {mine?.active ? 'The next period can’t be paid just now.' : 'Subscriptions aren’t on sale yet.'} You can{' '}
          <Link href="/courses" className="font-semibold text-primary underline underline-offset-2">
            buy single courses
          </Link>{' '}
          and keep them for good.
        </p>
      ) : mine && !mine.canPay ? (
        <p className="mt-6 text-body-sm text-text-secondary">You can pay for the next period from {day(mine.payFrom!)}.</p>
      ) : (
        <>
          {mine?.active && <h2 className="mt-8 font-display text-h4">Pay for the next period, from {day(mine.accessUntil)}</h2>}
          <ul className="mt-6 grid max-w-3xl gap-4 sm:grid-cols-2" aria-label="Plans">
            {offer.plans.map((p) => {
              const saved = p.plan === 'ANNUAL' ? Math.round((1 - p.priceMinor / (monthly * 12)) * 100) : 0;
              return (
                <li key={p.plan} className="flex flex-col rounded-lg border border-border p-5">
                  <h3 className="font-display text-h4">{SUBSCRIPTION_PLAN_LABEL[p.plan]}</h3>
                  <p className="mt-2 text-price">
                    {money(p.priceMinor, offer.currency)} <span className="text-body-sm font-normal text-text-secondary">for {p.plan === 'ANNUAL' ? 'a year' : 'a month'}, GST included</span>
                  </p>
                  <p className="mt-1 min-h-5 text-body-sm text-success-600">{saved > 0 && `${saved}% less than paying monthly`}</p>
                  <div className="mt-4">
                    {offer.signedIn ? (
                      <button type="button" className={`${primaryBtn} w-full`} disabled={busy} aria-busy={busy} onClick={() => subscribe(p.plan, p.priceMinor)}>
                        {mine?.active ? 'Renew' : 'Subscribe'} for {p.plan === 'ANNUAL' ? 'a year' : 'a month'}
                      </button>
                    ) : (
                      <Link href="/login?next=/subscribe" className={`${primaryBtn} w-full`}>
                        Log in to subscribe for {p.plan === 'ANNUAL' ? 'a year' : 'a month'}
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 max-w-3xl text-caption text-text-secondary">
            {offer.gateway === 'SANDBOX' ? 'Test mode: no real payment is taken. ' : 'Pay securely through Razorpay. '}
            You can cancel at any time and keep your courses open until the paid time ends. Certificates you earn, and courses you buy, stay yours.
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
