'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Cart } from '@qademy/shared';
import { ApiError, apiPost } from '@/lib/api';
import { useT } from '@/components/language';

/** Adds a paid course to the signed-in learner's cart (FR-PAY-001); once it is there, the link to the cart. */
export function AddToCart({ slug, inCart, className }: { slug: string; inCart: boolean; className: string }) {
  const t = useT();
  const router = useRouter();
  const [added, setAdded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function add() {
    setBusy(true);
    setError('');
    try {
      await apiPost<Cart>('/cart', { slug });
      setAdded(true);
      router.refresh(); // the header counts the courses in the cart
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return router.push(`/login?next=${encodeURIComponent(`/cart?add=${slug}`)}`);
      if (err instanceof ApiError && err.body.code === 'ALREADY_ENROLLED') return router.refresh();
      setError(err instanceof Error ? t(err.message) : t('Something went wrong. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {inCart ? (
        <Link href="/cart" className={className}>
          {t('Go to cart')}
        </Link>
      ) : (
        <button type="button" onClick={add} disabled={busy} aria-busy={busy} className={`${className} disabled:cursor-wait disabled:opacity-70`}>
          {busy ? t('Adding…') : t('Add to cart')}
        </button>
      )}
      <p role="status" className={added && inCart ? 'mt-2 text-body-sm text-success-600' : 'sr-only'}>
        {added && inCart ? t('Added to your cart.') : ''}
      </p>
      {error && (
        <p role="alert" className="mt-2 text-body-sm text-danger-600">
          {error}
        </p>
      )}
    </div>
  );
}
