'use client';

import { useRef, useState } from 'react';
import { seatCount, CARD_TYPES, NETBANKING_BANKS, UPI_APPS, type CheckoutReply, type PaymentResult, type SandboxPayment } from '@qademy/shared';
import { apiPost } from '@/lib/api';
import { money } from '@/lib/money';
import { useT } from '@/components/language';

/** The parts of Razorpay Checkout (https://checkout.razorpay.com/v1/checkout.js) this button uses. */
interface RazorpayResponse {
  razorpay_order_id?: string;
  /** Instead of the order when automatic renewal is agreed to. */
  razorpay_subscription_id?: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}
interface RazorpayCheckout {
  open(): void;
  on(event: 'payment.failed', handler: (r: { error?: { description?: string } }) => void): void;
}
type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayCheckout;

const RAZORPAY_SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';
let razorpayLoading: Promise<RazorpayConstructor> | undefined;

function loadRazorpay(): Promise<RazorpayConstructor> {
  const existing = (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
  if (existing) return Promise.resolve(existing);
  razorpayLoading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = RAZORPAY_SCRIPT;
    script.async = true;
    script.onload = () => resolve((window as unknown as { Razorpay: RazorpayConstructor }).Razorpay);
    script.onerror = () => {
      razorpayLoading = undefined;
      reject(new Error("We couldn't open the payment window. Check your connection and try again."));
    };
    document.body.appendChild(script);
  });
  return razorpayLoading;
}

/** "Python Essentials 1", "Python Essentials 1, a gift" or ", 10 seats", "3 courses" or "Monthly subscription". */
const whatIsBought = (c: CheckoutReply) => c.subscription ?? (c.courses.length === 1 ? `${c.courses[0].title}${c.giftTo ? ', a gift' : c.courses[0].seats ? `, ${seatCount(c.courses[0].seats)}` : ''}` : `${c.courses.length} courses`);


/**
 * Collects a payment: `pay` starts a checkout on the API (for one course or a cart), takes the payment in Razorpay
 * Checkout (or, in development, the sandbox test checkout), and calls `onPaid` once the API has confirmed it and
 * enrolled the learner. Put `dialog` on the page. `onError` may deal with an error itself by returning true.
 */
export function useCheckout({ onPaid, onError }: { onPaid: (result: PaymentResult) => void; onError?: (err: unknown) => boolean }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sandbox, setSandbox] = useState<CheckoutReply | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [how, setHow] = useState<SandboxPayment>({ method: 'upi', upiApp: 'google_pay', cardType: 'credit', bank: 'SBIN' });

  const done = (result: PaymentResult) => {
    if (result.status === 'PAID') return onPaid(result);
    setError(t('The payment did not go through, and you have not been charged. Please try again.'));
    setBusy(false);
  };
  const fail = (err: unknown) => {
    if (onError?.(err)) return;
    setError(err instanceof Error ? t(err.message) : t('Something went wrong. Please try again.'));
    setBusy(false);
  };

  async function pay(start: () => Promise<CheckoutReply>) {
    setBusy(true);
    setError('');
    try {
      const checkout = await start();
      if (checkout.gateway === 'SANDBOX') {
        setSandbox(checkout);
        dialogRef.current?.showModal();
        return;
      }
      const Razorpay = await loadRazorpay();
      const rzp = new Razorpay({
        key: checkout.razorpay!.keyId,
        ...(checkout.razorpay!.subscriptionId
          ? { subscription_id: checkout.razorpay!.subscriptionId }
          : { order_id: checkout.razorpay!.orderId, amount: checkout.amountMinor, currency: checkout.currency }),
        name: 'Qademy',
        description: whatIsBought(checkout),
        prefill: checkout.prefill,
        theme: { color: '#0D6B63' },
        handler: (r: RazorpayResponse) => {
          const paid = { razorpayPaymentId: r.razorpay_payment_id, razorpaySignature: r.razorpay_signature };
          (checkout.renewal?.from
            ? apiPost<PaymentResult>('/subscription/auto-renew/confirm', { mandateId: checkout.renewal.mandateId, ...paid })
            : apiPost<PaymentResult>('/payments/verify', { orderId: checkout.orderId, razorpayOrderId: r.razorpay_order_id, razorpaySubscriptionId: r.razorpay_subscription_id, ...paid })
          ).then(done, fail);
        },
        modal: { ondismiss: () => setBusy(false) },
      });
      // Razorpay keeps its window open after a declined payment so the learner can try another way to pay.
      rzp.on('payment.failed', (r) => setError(r.error?.description ? t('The payment was declined: {description}', { description: r.error.description }) : t('The payment was declined.')));
      rzp.open();
    } catch (err) {
      fail(err);
    }
  }

  async function finishSandbox(outcome: 'paid' | 'failed') {
    if (!sandbox) return;
    dialogRef.current?.close();
    try {
      done(
        sandbox.renewal?.from
          ? await apiPost<PaymentResult>('/subscription/auto-renew/confirm', { mandateId: sandbox.renewal.mandateId, outcome })
          : await apiPost<PaymentResult>('/payments/sandbox/complete', { orderId: sandbox.orderId, outcome, ...how }),
      );
    } catch (err) {
      fail(err);
    }
  }

  const dialog = (
    <dialog
      ref={dialogRef}
      aria-labelledby="sandbox-title"
      onClose={() => setBusy(false)}
      className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-lg border border-border bg-bg p-0 text-text shadow-lg backdrop:bg-gray-900/40"
    >
      {sandbox && (
        <div className="p-6">
          <span className="rounded-sm bg-amber-100 px-2 py-0.5 text-caption font-bold text-amber-900">{t('Test checkout')}</span>
          <h2 id="sandbox-title" className="mt-3 font-display text-h4">
            {whatIsBought(sandbox)}
          </h2>
          {sandbox.courses.length > 1 && (
            <ul className="mt-2 max-h-40 list-disc overflow-auto pl-5 text-body-sm">
              {sandbox.courses.map((c) => (
                <li key={c.slug}>{c.title}</li>
              ))}
            </ul>
          )}
          <p className="mt-1 text-price">{money(sandbox.amountMinor, sandbox.currency)}</p>
          {sandbox.renewal && (
            <p className="mt-1 text-body-sm">
              {t(sandbox.renewal.plan === 'ANNUAL' ? 'Renews automatically: {price} each year, until you cancel.' : 'Renews automatically: {price} each month, until you cancel.', { price: money(sandbox.renewal.priceMinor, sandbox.currency) })}
            </p>
          )}
          <p className="mt-3 text-body-sm text-text-secondary">
            {t('This site is in test mode: no real payment is taken. Choose what the payment should do.')}
          </p>
          <fieldset className="mt-4">
            <legend className="text-label">{t('Pay with')}</legend>
            {(
              [
                ['upi', 'UPI: Google Pay, PhonePe, Paytm, BHIM'],
                ['card', 'Credit or debit card'],
                ['netbanking', 'Net banking'],
              ] as const
            ).map(([id, label]) => (
              <label key={id} className="mt-2 flex items-center gap-2 text-body-sm">
                <input type="radio" name="sandbox-method" checked={how.method === id} onChange={() => setHow({ ...how, method: id })} className="accent-primary" />
                {label}
              </label>
            ))}
            <select
              aria-label={how.method === 'upi' ? t('UPI app') : how.method === 'card' ? t('Card type') : t('Bank')}
              value={how.method === 'upi' ? how.upiApp : how.method === 'card' ? how.cardType : how.bank}
              onChange={(e) =>
                setHow(
                  how.method === 'upi'
                    ? { ...how, upiApp: e.target.value as SandboxPayment['upiApp'] }
                    : how.method === 'card'
                      ? { ...how, cardType: e.target.value as SandboxPayment['cardType'] }
                      : { ...how, bank: e.target.value as SandboxPayment['bank'] },
                )
              }
              className="mt-3 h-11 w-full rounded-md border border-border-strong bg-bg px-3 text-body-sm"
            >
              {(how.method === 'upi'
                ? UPI_APPS.map((a) => [a.id, a.label])
                : how.method === 'card'
                  ? CARD_TYPES.map((c) => [c.id, c.label])
                  : NETBANKING_BANKS.map((b) => [b.code, b.label])
              ).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </fieldset>
          <div className="mt-5 flex flex-col gap-2">
            <button type="button" onClick={() => finishSandbox('paid')} className="rounded-md bg-primary px-4 py-3 text-button text-on-primary hover:bg-primary-hover">
              {sandbox.renewal?.from ? t('Agree (test)') : t('Pay {amountMinor} (test)', { amountMinor: money(sandbox.amountMinor, sandbox.currency) })}
            </button>
            <button type="button" onClick={() => finishSandbox('failed')} className="rounded-md border border-text px-4 py-3 text-button text-text hover:bg-bg-muted">
              {t('Simulate a failed payment')}
            </button>
            <button type="button" onClick={() => dialogRef.current?.close()} className="px-4 py-2 text-button text-primary hover:underline">
              {t('Cancel')}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );

  return { pay, busy, error, setError, dialog };
}
