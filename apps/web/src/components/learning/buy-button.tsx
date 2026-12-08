'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { CARD_TYPES, NETBANKING_BANKS, UPI_APPS, type CheckoutReply, type PaymentResult, type SandboxPayment } from '@qademy/shared';
import { ApiError, apiPost } from '@/lib/api';

/** The parts of Razorpay Checkout (https://checkout.razorpay.com/v1/checkout.js) this button uses. */
interface RazorpayResponse {
  razorpay_order_id: string;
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

const money = (minor: number, currency: string) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, minimumFractionDigits: minor % 100 ? 2 : 0 }).format(minor / 100);

/**
 * Buy a paid course: starts a checkout on the API, collects the payment in Razorpay Checkout (or, in development,
 * the sandbox test checkout), and opens the course once the API has confirmed the payment and enrolled the learner.
 */
export function BuyButton({ slug, className = '', children }: { slug: string; className?: string; children: React.ReactNode }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sandbox, setSandbox] = useState<CheckoutReply | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [how, setHow] = useState<SandboxPayment>({ method: 'upi', upiApp: 'google_pay', cardType: 'credit', bank: 'SBIN' });

  const done = (result: PaymentResult) => {
    if (result.status === 'PAID') {
      router.push(`/learn/${result.courseSlug || slug}`);
      router.refresh();
    } else {
      setError('The payment did not go through, and you have not been charged. Please try again.');
      setBusy(false);
    }
  };
  const fail = (err: unknown) => {
    if (err instanceof ApiError && err.status === 401) {
      router.push(`/login?next=${encodeURIComponent(`/courses/${slug}`)}`);
      return;
    }
    if (err instanceof ApiError && err.body.code === 'ALREADY_ENROLLED') {
      router.push(`/learn/${slug}`);
      router.refresh();
      return;
    }
    setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    setBusy(false);
  };

  async function buy() {
    setBusy(true);
    setError('');
    try {
      const checkout = await apiPost<CheckoutReply>('/payments/checkout', { slug });
      if (checkout.gateway === 'SANDBOX') {
        setSandbox(checkout);
        dialog.current?.showModal();
        return;
      }
      const Razorpay = await loadRazorpay();
      const rzp = new Razorpay({
        key: checkout.razorpay!.keyId,
        order_id: checkout.razorpay!.orderId,
        amount: checkout.amountMinor,
        currency: checkout.currency,
        name: 'Qademy',
        description: checkout.course.title,
        prefill: checkout.prefill,
        theme: { color: '#0D6B63' },
        handler: (r: RazorpayResponse) => {
          apiPost<PaymentResult>('/payments/verify', {
            orderId: checkout.orderId,
            razorpayOrderId: r.razorpay_order_id,
            razorpayPaymentId: r.razorpay_payment_id,
            razorpaySignature: r.razorpay_signature,
          }).then(done, fail);
        },
        modal: { ondismiss: () => setBusy(false) },
      });
      // Razorpay keeps its window open after a declined payment so the learner can try another way to pay.
      rzp.on('payment.failed', (r) => setError(r.error?.description ? `The payment was declined: ${r.error.description}` : 'The payment was declined.'));
      rzp.open();
    } catch (err) {
      fail(err);
    }
  }

  async function finishSandbox(outcome: 'paid' | 'failed') {
    if (!sandbox) return;
    dialog.current?.close();
    try {
      done(await apiPost<PaymentResult>('/payments/sandbox/complete', { orderId: sandbox.orderId, outcome, ...how }));
    } catch (err) {
      fail(err);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={buy}
        disabled={busy}
        aria-busy={busy}
        className={`rounded-md bg-primary px-4 py-3 text-button text-on-primary transition-colors hover:bg-primary-hover disabled:cursor-wait disabled:opacity-70 ${className}`}
      >
        {busy ? 'Opening checkout…' : children}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-body-sm text-danger-600">
          {error}
        </p>
      )}
      <dialog
        ref={dialog}
        aria-labelledby="sandbox-title"
        onClose={() => setBusy(false)}
        className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-lg border border-border bg-bg p-0 text-text shadow-lg backdrop:bg-gray-900/40"
      >
        {sandbox && (
          <div className="p-6">
            <span className="rounded-sm bg-amber-100 px-2 py-0.5 text-caption font-bold text-amber-900">Test checkout</span>
            <h2 id="sandbox-title" className="mt-3 font-display text-h4">
              {sandbox.course.title}
            </h2>
            <p className="mt-1 text-price">{money(sandbox.amountMinor, sandbox.currency)}</p>
            <p className="mt-3 text-body-sm text-text-secondary">
              This site is in test mode: no real payment is taken. Choose what the payment should do.
            </p>
            <fieldset className="mt-4">
              <legend className="text-label">Pay with</legend>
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
                aria-label={how.method === 'upi' ? 'UPI app' : how.method === 'card' ? 'Card type' : 'Bank'}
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
                Pay {money(sandbox.amountMinor, sandbox.currency)} (test)
              </button>
              <button type="button" onClick={() => finishSandbox('failed')} className="rounded-md border border-text px-4 py-3 text-button text-text hover:bg-bg-muted">
                Simulate a failed payment
              </button>
              <button type="button" onClick={() => dialog.current?.close()} className="px-4 py-2 text-button text-primary hover:underline">
                Cancel
              </button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
