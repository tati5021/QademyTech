'use client';

import { useRouter } from 'next/navigation';
import type { CheckoutReply } from '@qademy/shared';
import { ApiError, apiPost } from '@/lib/api';
import { useCheckout } from './checkout';

/** Buy one paid course straight away: collects the payment, then opens the course. */
export function BuyButton({ slug, className = '', children }: { slug: string; className?: string; children: React.ReactNode }) {
  const router = useRouter();
  const open = () => {
    router.push(`/learn/${slug}`);
    router.refresh();
  };
  const { pay, busy, error, dialog } = useCheckout({
    onPaid: open,
    onError: (err) => {
      if (!(err instanceof ApiError)) return false;
      if (err.status === 401) router.push(`/login?next=${encodeURIComponent(`/courses/${slug}`)}`);
      else if (err.body.code === 'ALREADY_ENROLLED') open();
      else return false;
      return true;
    },
  });

  return (
    <>
      <button
        type="button"
        onClick={() => pay(() => apiPost<CheckoutReply>('/payments/checkout', { slug }))}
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
      {dialog}
    </>
  );
}
