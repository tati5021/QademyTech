import Link from 'next/link';
import type { CheckoutGateway, CourseLearningState } from '@qademy/shared';
import { AddToCart } from './add-to-cart';
import { BuyButton } from './buy-button';
import { EnrolButton } from './enrol-button';

const primary = 'block w-full rounded-md bg-primary px-4 py-3 text-center text-button text-on-primary transition-colors hover:bg-primary-hover';
const secondary =
  'block w-full rounded-md border border-border-strong px-4 py-3 text-center text-button text-text transition-colors hover:bg-bg-muted';

/** A progress bar with its percentage, for an enrolled learner. */
export function ProgressBar({ pct, label = true }: { pct: number; label?: boolean }) {
  return (
    <div>
      <div className="h-2 overflow-hidden rounded-full bg-bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Course progress">
        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
      </div>
      {label && <p className="mt-1 text-caption text-text-secondary">{pct}% complete</p>}
    </div>
  );
}

/**
 * The course page's call to action, by enrolment state:
 * enrolled → Continue; free → Enrol (or Log in to enrol); paid → start with a subscription if the course is in it
 * (FR-PAY-008), Buy or Add to cart (or log in first). Everyone can preview.
 */
export function CourseActions({
  slug,
  state,
  priceLabel,
  gateway,
  inCart,
  coupon = '',
}: {
  slug: string;
  state: CourseLearningState | null;
  priceLabel: string;
  /** The site's checkout; null when payments are off. */
  gateway: CheckoutGateway | null;
  /** The learner has put it in their cart. */
  inCart: boolean;
  /** A coupon code from a shared link (?coupon=), applied at checkout (FR-PAY-005). */
  coupon?: string;
}) {
  const previews = state?.previewPageIds.length ?? 0;
  const preview = previews > 0 && (
    <Link href={`/learn/${slug}`} className={secondary}>
      Preview the course
    </Link>
  );

  // FR-PAY-010, FR-PAY-012: also for someone who has the course themselves.
  const gift = state?.free === false && state.published && gateway && (
    <div className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-body-sm font-semibold text-primary">
      <Link href={`/courses/${slug}/gift`} className="underline underline-offset-2">
        Buy as a gift
      </Link>
      <Link href={`/business/buy?course=${slug}`} className="underline underline-offset-2">
        Buy for a team
      </Link>
    </div>
  );

  if (state?.enrolled) {
    const started = state.progressPct > 0 || state.completedPageIds.length > 0;
    return (
      <div className="flex flex-col gap-3">
        <ProgressBar pct={state.progressPct} />
        <Link href={`/learn/${slug}`} className={primary}>
          {state.completedAt ? 'Review the course' : started ? 'Continue learning' : 'Start learning'}
        </Link>
        <p className="text-caption text-text-secondary">
          {state.completedAt ? 'You have completed this course.' : 'You are enrolled in this course.'}
          {state.subscription.using && ' It is open through your subscription. Buy it to keep it after your subscription ends.'}
        </p>
        <Link href={`/courses/${slug}/study-groups`} className={secondary}>
          Study groups
        </Link>
        {state.subscription.using && state.published && gateway && (
          <BuyButton slug={slug} className="w-full" coupons initialCoupon={coupon}>
            Buy to keep for {priceLabel}
          </BuyButton>
        )}
        {gift}
      </div>
    );
  }

  if (state?.free !== false) {
    return (
      <div className="flex flex-col gap-3">
        {state?.signedIn ? (
          <EnrolButton slug={slug} className="w-full" />
        ) : (
          <Link href={`/login?next=${encodeURIComponent(`/courses/${slug}`)}`} className={primary}>
            Log in to enrol for free
          </Link>
        )}
        {preview}
        {!state?.signedIn && (
          <p className="text-caption text-text-secondary">
            New to Qademy?{' '}
            <Link href={`/signup?next=${encodeURIComponent(`/courses/${slug}`)}`} className="font-semibold text-primary underline underline-offset-3">
              Create a free account
            </Link>
          </p>
        )}
      </div>
    );
  }

  const next = encodeURIComponent(`/courses/${slug}${coupon ? `?coupon=${encodeURIComponent(coupon)}` : ''}`);
  const subscription = state?.subscription;
  return (
    <div className="flex flex-col gap-3">
      {subscription?.ended && (
        <p role="status" className="rounded-md bg-amber-50 px-3 py-2 text-body-sm text-amber-900">
          Your subscription has ended, so this course is closed. Your progress is kept: subscribe again or buy the course to carry on.
        </p>
      )}
      {subscription?.included &&
        (subscription.active ? (
          <EnrolButton slug={slug} className="w-full">
            Start with your subscription
          </EnrolButton>
        ) : (
          <Link href="/subscribe" className={secondary}>
            {subscription.ended ? 'Subscribe again' : 'Included in the subscription'}
          </Link>
        ))}
      {!gateway ? (
        <button type="button" disabled aria-describedby="buy-note" className={`${primary} cursor-not-allowed opacity-60 hover:bg-primary`}>
          Buy for {priceLabel}
        </button>
      ) : state?.signedIn ? (
        <BuyButton slug={slug} className="w-full" coupons initialCoupon={coupon}>
          Buy for {priceLabel}
        </BuyButton>
      ) : (
        <Link href={`/login?next=${next}`} className={primary}>
          Log in to buy for {priceLabel}
        </Link>
      )}
      {gateway &&
        (state?.signedIn ? (
          <AddToCart slug={slug} inCart={inCart} className={secondary} />
        ) : (
          <Link href={`/login?next=${encodeURIComponent(`/cart?add=${slug}`)}`} className={secondary}>
            Add to cart
          </Link>
        ))}
      {preview}
      {gift}
      <p id="buy-note" className="text-caption text-text-secondary">
        {!gateway
          ? 'Payments are not available right now. Please try again later.'
          : gateway === 'SANDBOX'
            ? 'Test mode: no real payment is taken.'
            : 'Pay securely through Razorpay with UPI (Google Pay, PhonePe, Paytm, BHIM), credit or debit card, or net banking. One payment, yours to keep.'}
        {previews > 0 && ` You can read ${previews === 1 ? 'one page' : `${previews} pages`} for free first.`}
      </p>
      {!state?.signedIn && gateway && (
        <p className="text-caption text-text-secondary">
          New to Qademy?{' '}
          <Link href={`/signup?next=${next}`} className="font-semibold text-primary underline underline-offset-3">
            Create an account
          </Link>
        </p>
      )}
    </div>
  );
}
