/**
 * Prices in the learner's local currency (FR-PAY-003), for information only: every course is priced, sold, invoiced
 * and refunded in rupees. An approximate price is shown beside the rupee price, worked out from the European Central
 * Bank's daily reference rates.
 */

/** What Qademy sells in. */
export const SELLING_CURRENCY = 'INR';
/** Where Qademy sells from: its usual prices are for this country, and regional prices (FR-PAY-013) never are. */
export const SELLING_COUNTRY = 'IN';

/** Guests' currency is kept in this cookie ("USD"), as signed-in people's is kept with their account. */
export const CURRENCY_COOKIE = 'qademy_currency';

/** Rates older than this are not used: no local price is better than a wrong one. Bank holidays leave gaps of up to 5 days. */
export const MAX_RATE_AGE_DAYS = 10;

/** The bank's daily feed; its rates are units of each currency for one euro. */
export const ECB_RATES_URL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';

interface LocalCurrency {
  name: string;
  /** Written before the amount. Ours, not the runtime's: Node and browsers don't always write a currency the same way. */
  symbol: string;
  /** Decimals a small amount is shown with. */
  digits: 0 | 2;
  /** ISO 3166-1 alpha-2 codes of the countries that use it. */
  countries: string[];
}

/** The currencies prices can be shown in, besides the rupee. */
export const LOCAL_CURRENCIES: Record<string, LocalCurrency> = {
  AED: { name: 'UAE dirham', symbol: 'AED ', digits: 2, countries: ['AE'] },
  AUD: { name: 'Australian dollar', symbol: 'A$', digits: 2, countries: ['AU'] },
  BRL: { name: 'Brazilian real', symbol: 'R$', digits: 2, countries: ['BR'] },
  CAD: { name: 'Canadian dollar', symbol: 'C$', digits: 2, countries: ['CA'] },
  CHF: { name: 'Swiss franc', symbol: 'CHF ', digits: 2, countries: ['CH', 'LI'] },
  CNY: { name: 'Chinese yuan', symbol: 'CN¥', digits: 2, countries: ['CN'] },
  CZK: { name: 'Czech koruna', symbol: 'CZK ', digits: 2, countries: ['CZ'] },
  DKK: { name: 'Danish krone', symbol: 'DKK ', digits: 2, countries: ['DK'] },
  EUR: {
    name: 'Euro',
    symbol: '€',
    digits: 2,
    countries: ['AT', 'BE', 'BG', 'CY', 'DE', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PT', 'SI', 'SK'],
  },
  GBP: { name: 'British pound', symbol: '£', digits: 2, countries: ['GB'] },
  HKD: { name: 'Hong Kong dollar', symbol: 'HK$', digits: 2, countries: ['HK'] },
  HUF: { name: 'Hungarian forint', symbol: 'HUF ', digits: 0, countries: ['HU'] },
  IDR: { name: 'Indonesian rupiah', symbol: 'Rp', digits: 0, countries: ['ID'] },
  ILS: { name: 'Israeli shekel', symbol: '₪', digits: 2, countries: ['IL'] },
  ISK: { name: 'Icelandic króna', symbol: 'ISK ', digits: 0, countries: ['IS'] },
  JPY: { name: 'Japanese yen', symbol: 'JP¥', digits: 0, countries: ['JP'] },
  KRW: { name: 'South Korean won', symbol: '₩', digits: 0, countries: ['KR'] },
  MXN: { name: 'Mexican peso', symbol: 'MX$', digits: 2, countries: ['MX'] },
  MYR: { name: 'Malaysian ringgit', symbol: 'RM', digits: 2, countries: ['MY'] },
  NOK: { name: 'Norwegian krone', symbol: 'NOK ', digits: 2, countries: ['NO'] },
  NPR: { name: 'Nepalese rupee', symbol: 'NPR ', digits: 0, countries: ['NP'] },
  NZD: { name: 'New Zealand dollar', symbol: 'NZ$', digits: 2, countries: ['NZ'] },
  PHP: { name: 'Philippine peso', symbol: '₱', digits: 2, countries: ['PH'] },
  PLN: { name: 'Polish zloty', symbol: 'PLN ', digits: 2, countries: ['PL'] },
  QAR: { name: 'Qatari riyal', symbol: 'QAR ', digits: 2, countries: ['QA'] },
  RON: { name: 'Romanian leu', symbol: 'RON ', digits: 2, countries: ['RO'] },
  SAR: { name: 'Saudi riyal', symbol: 'SAR ', digits: 2, countries: ['SA'] },
  SEK: { name: 'Swedish krona', symbol: 'SEK ', digits: 2, countries: ['SE'] },
  SGD: { name: 'Singapore dollar', symbol: 'S$', digits: 2, countries: ['SG'] },
  THB: { name: 'Thai baht', symbol: '฿', digits: 2, countries: ['TH'] },
  TRY: { name: 'Turkish lira', symbol: 'TRY ', digits: 2, countries: ['TR'] },
  USD: { name: 'US dollar', symbol: 'US$', digits: 2, countries: ['US'] },
  ZAR: { name: 'South African rand', symbol: 'ZAR ', digits: 2, countries: ['ZA'] },
};

/** Currencies the bank doesn't list, whose own central banks hold them at a fixed rate to one it does. */
const PEGGED: Record<string, { to: string; rate: number }> = {
  AED: { to: 'USD', rate: 3.6725 },
  NPR: { to: 'INR', rate: 1.6 },
  QAR: { to: 'USD', rate: 3.64 },
  SAR: { to: 'USD', rate: 3.75 },
};

/** A currency prices can be shown in: the rupee, or one of LOCAL_CURRENCIES. */
export const isDisplayCurrency = (code: unknown): code is string =>
  typeof code === 'string' && (code === SELLING_CURRENCY || Object.hasOwn(LOCAL_CURRENCIES, code));

/** "US dollar (USD)", "Indian rupee (INR)". */
export const currencyLabel = (code: string) => `${LOCAL_CURRENCIES[code]?.name ?? 'Indian rupee'} (${code})`;

/** The currency of a country (ISO 3166-1 alpha-2); the rupee for India, for one we don't cover and for none. */
export function currencyOfCountry(country: string | null | undefined): string {
  const c = country?.toUpperCase();
  return (c && Object.entries(LOCAL_CURRENCIES).find(([, v]) => v.countries.includes(c))?.[0]) || SELLING_CURRENCY;
}

/** GET /api/catalog/currencies: how much of each currency one rupee is worth. Empty when no recent rates are known. */
export interface CurrencyRates {
  /** The day the bank set them, "2026-12-22". */
  asOf: string | null;
  rates: Record<string, number>;
}

/** The currency a page shows beside its rupee prices, with its rate. */
export interface LocalRate {
  currency: string;
  perRupee: number;
  asOf: string;
}

/**
 * "US$5.04" for 49900 paise: a rupee price in another currency. From 100 up, whole numbers only: it is approximate.
 * Null for a free course, and for a currency or rate we don't know.
 */
export function localPrice(priceMinor: number, currency: string, perRupee: number): string | null {
  const c = Object.hasOwn(LOCAL_CURRENCIES, currency) ? LOCAL_CURRENCIES[currency] : null;
  const amount = (priceMinor / 100) * perRupee;
  if (!c || !Number.isFinite(amount) || amount <= 0) return null;
  // 99.996 would be written 100.00 with decimals, so round first.
  const digits = Math.round(amount * 100) / 100 >= 100 ? 0 : c.digits;
  const text = amount.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  // Too small to write in this currency.
  return Number(text.replaceAll(',', '')) === 0 ? null : `${c.symbol}${text}`;
}

/**
 * The bank's daily XML as rates per rupee, with those of the pegged currencies. Null when it isn't the feed we know:
 * no date, or no rate for the rupee or the dollar.
 */
export function parseEcbRates(xml: string): { asOf: string; rates: Record<string, number> } | null {
  const asOf = /<Cube\s+time=['"](\d{4}-\d{2}-\d{2})['"]/.exec(xml)?.[1];
  if (!asOf || Number.isNaN(Date.parse(asOf))) return null;
  const perEuro = new Map<string, number>([['EUR', 1]]);
  for (const [, code, rate] of xml.matchAll(/<Cube\s+currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)) {
    const n = Number(rate);
    if (Number.isFinite(n) && n > 0) perEuro.set(code, n);
  }
  const rupees = perEuro.get(SELLING_CURRENCY);
  if (!rupees || !perEuro.has('USD')) return null;
  const rates: Record<string, number> = {};
  for (const code of Object.keys(LOCAL_CURRENCIES)) {
    const peg = PEGGED[code];
    const n = perEuro.get(code) ?? (peg ? perEuro.get(peg.to)! * peg.rate : undefined);
    if (n) rates[code] = n / rupees;
  }
  return { asOf, rates };
}
