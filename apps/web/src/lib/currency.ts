import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { CURRENCY_COOKIE, currencyOfCountry, isDisplayCurrency, SELLING_CURRENCY, visitorCountry, type CurrencyRates, type LocalRate } from '@qademy/shared';
import { getSessionUser } from './session';
import { apiFetch } from './api-server';

/**
 * The currency to show beside rupee prices (FR-PAY-003). `chosen` is the person's own choice: kept with their account,
 * or in a cookie on a guest's device (which also counts after logging in, until they choose in their account).
 * `automatic` is what they see without one: the currency of the country they signed up with or, for guests, the one
 * the content network reports; the rupee otherwise.
 */
export const getCurrencyChoice = cache(async function getCurrencyChoice(): Promise<{ chosen: string | null; automatic: string }> {
  const [user, jar] = await Promise.all([getSessionUser(), cookies()]);
  const kept = jar.get(CURRENCY_COOKIE)?.value;
  const chosen = user?.currency ?? (isDisplayCurrency(kept) ? kept : null);
  if (user) return { chosen, automatic: user.homeCurrency };
  const h = await headers();
  return { chosen, automatic: currencyOfCountry(visitorCountry((name) => h.get(name))) };
});

/** The local currency with its rate, or null to show rupees only: the person's currency, or no recent rate for it. */
export const getLocalRate = cache(async function getLocalRate(): Promise<LocalRate | null> {
  const { chosen, automatic } = await getCurrencyChoice();
  const currency = chosen ?? automatic;
  if (currency === SELLING_CURRENCY) return null;
  try {
    const res = await apiFetch('/catalog/currencies');
    if (!res.ok) return null;
    const { asOf, rates } = (await res.json()) as CurrencyRates;
    return asOf && rates[currency] ? { currency, perRupee: rates[currency], asOf } : null;
  } catch {
    return null;
  }
});
