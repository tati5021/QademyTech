import Link from 'next/link';
import { CartView } from '@/components/learning/cart-view';
import { getCart, getPaymentsConfig } from '@/lib/learning';
import { getSessionUser } from '@/lib/session';
import { getT } from '@/lib/i18n';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Cart') };
}

type Search = Promise<{ add?: string | string[] }>;

/** The learner's cart: several courses, one payment (FR-PAY-001). ?add=<course> is a course chosen before logging in. */
export default async function CartPage({ searchParams }: { searchParams: Search }) {
  const t = await getT();
  const [{ add }, user, cart, payments] = await Promise.all([searchParams, getSessionUser(), getCart(), getPaymentsConfig()]);
  const slug = typeof add === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(add) ? add : null;
  const next = encodeURIComponent(slug ? `/cart?add=${slug}` : '/cart');
  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      {cart ? (
        <CartView initial={cart} gateway={payments?.gateway ?? null} add={slug} />
      ) : (
        <>
          <h1 className="font-display text-h1">{t('Cart')}</h1>
          {user ? (
            <p className="mt-8 text-body text-text-secondary">{t('We couldn’t load your cart just now. Please try again in a moment.')}</p>
          ) : (
            <div className="mt-8 rounded-xl border border-border bg-bg-subtle p-8 text-center">
              <p className="font-display text-h4">{t('Log in to use your cart')}</p>
              <p className="mt-2 text-body text-text-secondary">{t('Put several courses in your cart and buy them in one payment.')}</p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <Link href={`/login?next=${next}`} className="inline-flex h-11 items-center rounded-md bg-primary px-6 text-button text-on-primary hover:bg-primary-hover">
                  {t('Log in')}
                </Link>
                <Link href={`/signup?next=${next}`} className="inline-flex h-11 items-center rounded-md border border-border-strong px-6 text-button text-text hover:bg-bg-muted">
                  {t('Create an account')}
                </Link>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
