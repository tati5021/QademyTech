'use client';

import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import type { CheckoutReply, CouponCheck } from '@qademy/shared';
import { ApiError, apiPost } from '@/lib/api';
import { money } from '@/lib/money';
import { useCheckout } from './checkout';
import { CouponField } from './coupon-field';
import { NoRefunds } from './no-refunds';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';

/**
 * Buy one paid course straight away: collects the payment, then opens the course. With `coupons`, the learner can
 * apply a coupon code first (FR-PAY-005); `initialCoupon` comes from a shared ?coupon= link. A page that shows the
 * note about refunds elsewhere gives its id as `noteId`.
 */
export function BuyButton({
  slug,
  className = '',
  children,
  coupons = false,
  initialCoupon = '',
  noteId,
}: {
  slug: string;
  className?: string;
  children: React.ReactNode;
  coupons?: boolean;
  initialCoupon?: string;
  noteId?: string;
}) {
  const t = useT();
  const router = useRouter();
  const ownNote = useId();
  const [coupon, setCoupon] = useState<CouponCheck | null>(null);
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
      {coupons && (
        <div className="mb-3">
          <CouponField
            slugs={[slug]}
            initialCode={initialCoupon}
            disabled={busy}
            onChange={setCoupon}
            onUnauthorized={() => router.push(`/login?next=${encodeURIComponent(`/courses/${slug}`)}`)}
          />
        </div>
      )}
      <button
        type="button"
        onClick={() => pay(() => apiPost<CheckoutReply>('/payments/checkout', { slug, ...(coupon ? { coupon: coupon.code } : {}) }))}
        disabled={busy}
        aria-busy={busy}
        aria-describedby={noteId ?? ownNote}
        className={`rounded-md bg-primary px-4 py-3 text-button text-on-primary transition-colors hover:bg-primary-hover disabled:cursor-wait disabled:opacity-70 ${className}`}
      >
        {busy ? (
          t('Opening checkout…')
        ) : coupon ? (
          <>
            {rich(t, 'Buy for {totalMinor} {s}', { totalMinor: money(coupon.totalMinor, coupon.currency), s: <s className="font-normal opacity-80">
              <span className="sr-only">{t('instead of')}{' '}</span>
              {money(coupon.totalMinor + coupon.discountMinor, coupon.currency)}
            </s> })}
          </>
        ) : (
          children
        )}
      </button>
      {!noteId && (
        <p className="text-caption text-text-secondary">
          <NoRefunds id={ownNote} />
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-body-sm text-danger-600">
          {error}
        </p>
      )}
      {dialog}
    </>
  );
}
