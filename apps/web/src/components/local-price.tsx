'use client';

import Link from 'next/link';
import { createContext, useContext } from 'react';
import { formatInZone, LOCAL_CURRENCIES, localPrice, type LocalRate } from '@qademy/shared';

const LocalRateContext = createContext<LocalRate | null>(null);

/** Gives every price on the page the person's local currency and its rate (FR-PAY-003); null shows rupees only. */
export function LocalRateProvider({ rate, children }: { rate: LocalRate | null; children: React.ReactNode }) {
  return <LocalRateContext.Provider value={rate}>{children}</LocalRateContext.Provider>;
}

/** "≈ US$5.04", to go beside a rupee price; nothing for free courses and people who see rupees. */
export function LocalPrice({ priceMinor, className = 'text-body-sm text-text-secondary' }: { priceMinor: number; className?: string }) {
  const rate = useContext(LocalRateContext);
  const text = rate && localPrice(priceMinor, rate.currency, rate.perRupee);
  if (!text) return null;
  return (
    <span className={className}>
      <span aria-hidden="true">≈ </span>
      <span className="sr-only">About </span>
      {text}
    </span>
  );
}

/** Where people decide to buy: that they pay in rupees, and where the approximate price comes from. */
export function LocalPriceNote({ priceMinor, className = '' }: { priceMinor: number; className?: string }) {
  const rate = useContext(LocalRateContext);
  if (!rate || !localPrice(priceMinor, rate.currency, rate.perRupee)) return null;
  return (
    <p className={`text-caption text-text-secondary ${className}`}>
      You pay in Indian rupees (₹). The {LOCAL_CURRENCIES[rate.currency].name} price is approximate, at the European Central Bank’s rate of{' '}
      {formatInZone(rate.asOf, 'date', 'UTC')}; your bank sets its own.{' '}
      <Link href="/currency" className="text-primary underline underline-offset-2 hover:text-primary-hover">
        Change currency
      </Link>
    </p>
  );
}
