'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { Cart, CheckoutGateway, CheckoutReply, CouponCheck, PaymentResult } from '@qademy/shared';
import { LocalPrice, LocalPriceNote } from '@/components/local-price';
import { CourseImage } from '@/components/catalog/course-image';
import { ApiError, apiPost, apiSend } from '@/lib/api';
import { useCheckout } from './checkout';
import { NoRefunds } from './no-refunds';
import { CouponField } from './coupon-field';
import { money } from '@/lib/money';
import { useT } from '@/components/language';
import { count } from '@/lib/counts';
import { rich } from '@/lib/rich';

const button = 'inline-flex h-11 items-center rounded-md px-6 text-button transition-colors';

/**
 * The learner's cart (FR-PAY-001): remove courses, then pay for all of them at once. `add` is a course chosen before
 * logging in, put in the cart on arrival.
 */
export function CartView({ initial, gateway, add }: { initial: Cart; gateway: CheckoutGateway | null; add: string | null }) {
  const t = useT();
  const router = useRouter();
  const [cart, setCart] = useState(initial);
  const [removing, setRemoving] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [bought, setBought] = useState<PaymentResult | null>(null);
  const [coupon, setCoupon] = useState<CouponCheck | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  // The page was refreshed from the server (after a change, or coming back to it): show that cart.
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setCart(initial);
  }

  const toLogin = () => router.push('/login?next=/cart');
  const show = (next: Cart) => {
    setCart(next);
    router.refresh(); // the header counts the courses too
  };

  const arrived = useRef(false);
  useEffect(() => {
    if (!add || arrived.current) return;
    arrived.current = true;
    apiPost<Cart>('/cart', { slug: add })
      .then((next) => {
        setCart(next);
        setStatus(t('Added “{n}” to your cart.', { n: next.items.find((i) => i.slug === add)?.title ?? 'the course' }));
      })
      .catch((err) => setError(err instanceof Error ? t(err.message) : t('The course could not be added.')))
      .finally(() => {
        // Without ?add, so reloading doesn't put back a course removed since.
        router.replace('/cart', { scroll: false });
        router.refresh();
      });
  }, [add, router]);

  const checkout = useCheckout({
    onPaid: (result) => {
      setBought(result);
      router.refresh();
      heading.current?.focus();
      window.scrollTo({ top: 0 });
    },
    onError: (err) => {
      if (!(err instanceof ApiError)) return false;
      if (err.status === 401) {
        toLogin();
        return true;
      }
      if ((err.body.code ?? '').startsWith('COUPON_')) setCoupon(null);
      if (['CART_CHANGED', 'CART_EMPTY', 'ALREADY_ENROLLED', 'COURSE_NOT_FOUND', 'FREE_COURSE'].includes(err.body.code ?? '')) {
        apiSend<Cart>('GET', '/cart').then(show, () => undefined);
      }
      return false; // and say why
    },
  });

  async function remove(slug: string, title: string) {
    setRemoving(slug);
    setError('');
    setStatus('');
    checkout.setError('');
    try {
      show(await apiSend<Cart>('DELETE', `/cart/${slug}`));
      setStatus(t('Removed “{title}” from your cart.', { title }));
      heading.current?.focus(); // the button that had the focus is gone
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return toLogin();
      setError(err instanceof Error ? t(err.message) : t('Something went wrong. Please try again.'));
    } finally {
      setRemoving(null);
    }
  }

  const title = (text: string) => (
    <h1 ref={heading} tabIndex={-1} className="font-display text-h1 outline-none">
      {text}
    </h1>
  );

  if (bought) {
    return (
      <>
        {title('Thank you for your purchase')}
        <p role="status" className="mt-2 text-body-lg text-text-secondary">
          {bought.courses.length === 1 ? t('You are enrolled in your course. Your receipt is on its way by email.') : t('You are enrolled in all {n} courses. Your receipt is on its way by email.', { n: bought.courses.length })}
        </p>
        <ul className="mt-6 divide-y divide-border rounded-lg border border-border">
          {bought.courses.map((c) => (
            <li key={c.slug} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <span className="font-semibold">{c.title}</span>
              <Link href={`/learn/${c.slug}`} aria-label={t('Start learning: {title}', { title: c.title })} className="font-semibold text-primary underline underline-offset-3 hover:text-primary-hover">
                {t('Start learning')}
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/my-learning" className={`${button} bg-primary text-on-primary hover:bg-primary-hover`}>
            {t('My learning')}
          </Link>
          <Link href="/purchases" className={`${button} border border-border-strong text-text hover:bg-bg-muted`}>
            {t('See your purchases')}
          </Link>
        </div>
      </>
    );
  }

  const buy = cart.items.filter((i) => i.state === 'buy');
  // A coupon checked for exactly these courses at these full prices (a sale's price is in the check too).
  const withCoupon =
    coupon &&
    coupon.courses.map((c) => c.slug).sort().join() === buy.map((i) => i.slug).sort().join() &&
    coupon.courses.reduce((n, c) => n + c.priceMinor, 0) === buy.reduce((n, i) => n + i.priceMinor, 0)
      ? coupon
      : null;
  const message = (
    <>
      <p role="status" className={status ? 'mt-3 text-body-sm text-success-600' : 'sr-only'}>
        {status}
      </p>
      {error && (
        <p role="alert" className="mt-3 text-body-sm text-danger-600">
          {error}
        </p>
      )}
    </>
  );

  if (!cart.items.length) {
    return (
      <>
        {title('Cart')}
        {message}
        <div className="mt-8 rounded-xl border border-border bg-bg-subtle p-8 text-center">
          <p className="font-display text-h4">{t('Your cart is empty')}</p>
          <p className="mt-2 text-body text-text-secondary">{t('Add courses from their pages, then buy them all in one payment.')}</p>
          <Link href="/courses" className={`${button} mt-5 bg-primary text-on-primary hover:bg-primary-hover`}>
            {t('Browse courses')}
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      {title('Cart')}
      <p className="mt-2 text-body-lg text-text-secondary">{t('{count} in your cart', { count: count(t, cart.count, '{n} course', '{n} courses') })}</p>
      {message}
      <div className="mt-6 grid items-start gap-8 lg:grid-cols-[1fr_340px]">
        <ul aria-label={t('Courses in your cart')} className="divide-y divide-border border-y border-border">
          {cart.items.map((i) => (
            <li key={i.slug} className="flex gap-4 py-4">
              <div className="aspect-video w-28 shrink-0 self-start overflow-hidden rounded-md border border-border sm:w-40">
                <CourseImage sizes="160px" thumbnailUrl={i.thumbnailUrl} subcategory={i.subcategory ?? undefined} />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:justify-between sm:gap-4">
                <div className="min-w-0">
                  <h2 className="text-body font-semibold">
                    {i.state === 'unavailable' ? (
                      i.title
                    ) : (
                      <Link href={`/courses/${i.slug}`} className="hover:underline">
                        {i.title}
                      </Link>
                    )}
                  </h2>
                  <p className="text-body-sm text-text-secondary">{t('By {instructor}', { instructor: i.instructor })}</p>
                  {i.state === 'unavailable' && <p className="mt-1 text-body-sm text-danger-600">{t('No longer available. It is not part of your total.')}</p>}
                  {i.state === 'free' && <p className="mt-1 text-body-sm text-success-600">{t('This course is free now: open it to enrol, without paying.')}</p>}
                  {i.previousPriceMinor !== null && (
                    <p className="mt-1 text-body-sm text-text-secondary">
                      {t(i.priceMinor < i.previousPriceMinor ? 'The price has gone down from {price} since you added it.' : 'The price has gone up from {price} since you added it.', { price: money(i.previousPriceMinor, i.currency) })}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => remove(i.slug, i.title)}
                    disabled={removing !== null || checkout.busy}
                    aria-label={t('Remove {title}', { title: i.title })}
                    className="mt-1 min-h-6 text-body-sm font-semibold text-primary underline underline-offset-3 hover:text-primary-hover disabled:opacity-60"
                  >
                    {removing === i.slug ? t('Removing…') : t('Remove')}
                  </button>
                </div>
                {i.state === 'buy' && i.sale ? (
                  <div className="shrink-0 text-right">
                    <p className="font-semibold">
                      <span className="sr-only">{t('Sale price')}{' '}</span>
                      {money(i.sale.priceMinor, i.currency)}
                    </p>
                    <p className="text-body-sm text-text-secondary">
                      {rich(t, '{s} · {percentOff}% off in the {name}', { s: <s>
                        <span className="sr-only">{t('Full price')}{' '}</span>
                        {money(i.priceMinor, i.currency)}
                      </s>, percentOff: i.sale.percentOff, name: i.sale.name })}
                    </p>
                  </div>
                ) : (
                  <p className="shrink-0 font-semibold">{i.state === 'buy' ? money(i.priceMinor, i.currency) : i.state === 'free' ? t('Free') : '—'}</p>
                )}
              </div>
            </li>
          ))}
        </ul>

        <section aria-labelledby="summary" className="rounded-lg border border-border p-5 shadow-lg lg:sticky lg:top-24">
          <h2 id="summary" className="text-label text-text-secondary">
            {t('Total')}{buy.length !== cart.count ? t(' for {buy}', { buy: count(t, buy.length, '{n} course', '{n} courses') }) : ''}
          </h2>
          {/* The coupon's total only while it was worked out for these courses at these prices. */}
          {withCoupon ? (
            <>
              <p className="mt-1 text-h2 font-bold">{money(withCoupon.totalMinor, withCoupon.currency)}</p>
              <p className="text-body-sm text-text-secondary">
                {rich(t, '{s} with {code}', { s: <s>
                  <span className="sr-only">{t('Was')}{' '}</span>
                  {money(cart.totalMinor, cart.currency)}
                </s>, code: withCoupon.code })}
              </p>
            </>
          ) : (
            <p className="mt-1 text-h2 font-bold">{money(cart.totalMinor, cart.currency)}</p>
          )}
          <LocalPrice priceMinor={(withCoupon ?? cart).totalMinor} className="block text-body text-text-secondary" />
          <p className="text-caption text-text-secondary">{t('Including GST')}</p>
          <LocalPriceNote priceMinor={(withCoupon ?? cart).totalMinor} className="mt-1" />
          {gateway && buy.length > 0 && (
            <div className="mt-4">
              <CouponField slugs={buy.map((i) => i.slug)} disabled={checkout.busy} onChange={setCoupon} onUnauthorized={toLogin} />
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setStatus('');
              void checkout.pay(() =>
                apiPost<CheckoutReply>('/cart/checkout', {
                  slugs: buy.map((i) => i.slug),
                  totalMinor: withCoupon ? withCoupon.totalMinor : cart.totalMinor,
                  ...(withCoupon ? { coupon: withCoupon.code } : {}),
                }),
              );
            }}
            disabled={!gateway || !buy.length || checkout.busy || removing !== null}
            aria-busy={checkout.busy}
            aria-describedby="pay-note"
            className="mt-4 w-full rounded-md bg-primary px-4 py-3 text-button text-on-primary transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {checkout.busy ? t('Opening checkout…') : t('Buy {buy}', { buy: count(t, buy.length, '{n} course', '{n} courses') })}
          </button>
          {checkout.error && (
            <p role="alert" className="mt-2 text-body-sm text-danger-600">
              {checkout.error}
            </p>
          )}
          <p id="pay-note" className="mt-3 text-caption text-text-secondary">
            {!gateway
              ? t('Payments are not available right now. Please try again later.')
              : gateway === 'SANDBOX'
                ? t('Test mode: no real payment is taken.')
                : t('One secure payment through Razorpay: UPI (Google Pay, PhonePe, Paytm, BHIM), credit or debit card, or net banking.')}
            {gateway && (
              <>
                {' '}
                <NoRefunds />
              </>
            )}
          </p>
        </section>
      </div>
      {checkout.dialog}
    </>
  );
}
