/**
 * The affiliate program (FR-PAY-011). People share links to Qademy with their code in them; when someone follows one
 * and buys courses within the window, the affiliate earns a commission: a percentage of what was paid, without GST.
 *
 * The commission comes out of Qademy's part of the sale, never the instructor's. It joins the affiliate's balance and is
 * paid by the monthly payout run (FR-INS-020), with TDS at the rate for commission, which isn't the rate for course sales.
 */

export const AFFILIATE_TERMS_VERSION = '2026-12-25';

export const AFFILIATE_TERMS: { heading: string; text: string }[] = [
  {
    heading: 'What you earn',
    text: 'You earn a commission on each course someone buys on Qademy within the time shown on the affiliate page after they follow your link, in the same browser, if they allow cookies for partner links. It is a percentage of what they paid, without GST, at the rate in force when they pay. If they followed several affiliates’ links, the last one counts.',
  },
  {
    heading: 'What doesn’t count',
    text: 'There is no commission on your own purchases, on courses you teach, on courses bought with an instructor’s own coupon, or on subscriptions. If a payment is refunded in full, its commission is taken back.',
  },
  {
    heading: 'How you share',
    text: 'Tell people that you earn from the link, clearly and next to it. Describe courses honestly. Don’t send spam, don’t pretend to be Qademy, don’t buy ads on Qademy’s name, and don’t make anyone follow your link without knowing it.',
  },
  {
    heading: 'Payouts and tax',
    text: 'Commission is paid monthly with the payout rules shown under Earnings, once your balance reaches the minimum payout, to an Indian bank account or UPI ID. Before your first payout, Qademy checks your identity and tax details. Tax (TDS) is withheld against your PAN. You are responsible for any other tax you owe.',
  },
  {
    heading: 'Suspension and closing your account',
    text: 'Qademy may suspend your links for breaking these terms, with a reason, and may hold payouts while it checks sales it believes are not genuine. If you delete your Qademy account, any commission not paid out by then is given up.',
  },
  {
    heading: 'Changes',
    text: 'Qademy may change the commission, the time a link counts for, or these terms. Commission you have already earned doesn’t change. You will be asked to accept new terms on the affiliate page.',
  },
];

/** The rules finance keeps. `tdsBasisPoints` is withheld from commission (200 = 2%); course sales have their own rate. */
export interface AffiliateProgram {
  commissionPct: number;
  windowDays: number;
  tdsBasisPoints: number;
}
/** Decided on 25 December 2026: 10% for 30 days. The TDS rate is to be confirmed with the accountant. */
export const DEFAULT_AFFILIATE_PROGRAM: AffiliateProgram = { commissionPct: 10, windowDays: 30, tdsBasisPoints: 200 };
export const AFFILIATE_LIMITS = { commissionMax: 50, windowMax: 90, reasonMin: 10, reasonMax: 500, rows: 50, listed: 500 } as const;

/** The cookie that remembers the last affiliate link followed: the click's id, nothing about the visitor. */
export const AFFILIATE_COOKIE = 'qademy_ref';
export const AFFILIATE_CODE = /^[a-z0-9]{8}$/;

/** Every problem with new program rules, in words; empty when they are fine. */
export function affiliateProgramProblems(p: Partial<Record<keyof AffiliateProgram, unknown>>): string[] {
  const whole = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
  const problems: string[] = [];
  if (!whole(p.commissionPct, 0, AFFILIATE_LIMITS.commissionMax)) problems.push(`Give the commission as a whole number from 0 to ${AFFILIATE_LIMITS.commissionMax}.`);
  if (!whole(p.windowDays, 1, AFFILIATE_LIMITS.windowMax)) problems.push(`Give the days a link counts for, from 1 to ${AFFILIATE_LIMITS.windowMax}.`);
  if (!whole(p.tdsBasisPoints, 0, 3000)) problems.push('Give a TDS rate from 0% to 30%, to two decimal places.');
  return problems;
}

/** The commission on a sale, in paise: a percentage of the price without GST, never less than nothing. */
export const commissionOf = (priceMinor: number, taxMinor: number, pct: number): number => Math.max(0, Math.round(((priceMinor - taxMinor) * pct) / 100));

/** How much of a payout is commission: what was earned as commission and not paid yet, within the payout. */
export const commissionPart = (payableMinor: number, commissionEarnedMinor: number, commissionPaidMinor: number): number =>
  Math.min(Math.max(0, payableMinor), Math.max(0, commissionEarnedMinor - commissionPaidMinor));

/** The pages a link can open: the home page, the catalog, or a course. Anything else opens the home page. */
export function affiliateTarget(path: string): string {
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, '');
  return clean === '/courses' || /^\/courses\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(clean) ? clean : '/';
}

/** The link to share for a page of the site: https://qademy.example/r/abcd2345/courses/c-essentials-1. */
export const affiliateLink = (site: string, code: string, path = '/'): string => {
  const target = affiliateTarget(path);
  return `${site.replace(/\/$/, '')}/r/${code}${target === '/' ? '' : target}`;
};

/** The path of a Qademy page's address as someone pastes it, or null when it isn't one a link can open. */
export function pastedPath(site: string, text: string): string | null {
  const typed = text.trim();
  if (!typed) return null;
  let url: URL;
  try {
    url = new URL(typed, site);
    if (url.host !== new URL(site).host) return null;
  } catch {
    return null;
  }
  const path = url.pathname.replace(/\/+$/, '') || '/';
  return affiliateTarget(path) === path ? path : null;
}

/** A commission as its affiliate sees it: never who bought. */
export interface CommissionRow {
  id: string;
  paidAt: string;
  course: string;
  priceMinor: number;
  taxMinor: number;
  pct: number;
  earnedMinor: number;
}

/** GET /api/affiliate, and the reply to joining. */
export interface AffiliateHome {
  /** The site's address, for links. */
  site: string;
  program: AffiliateProgram;
  /** Can join (or accept new terms) now; `why` says why not. */
  canJoin: boolean;
  why: string | null;
  affiliate: null | {
    code: string;
    joinedAt: string;
    termsCurrent: boolean;
    suspended: { at: string; reason: string } | null;
    /** In the last 30 days. */
    clicks: number;
    /** Ever. */
    sales: number;
    commissionMinor: number;
  };
}

/** GET /api/affiliate/link: what the signed-in person's links are made of; no code when they have none that count. */
export interface AffiliateLinkParts {
  site: string;
  code: string | null;
}

/** Someone on Admin › Affiliates. */
export interface AdminAffiliate {
  id: string;
  name: string;
  email: string;
  code: string;
  joinedAt: string;
  suspended: { at: string; reason: string } | null;
  clicks: number;
  sales: number;
  /** What the buyers paid, GST included. */
  salesMinor: number;
  commissionMinor: number;
}

/** GET /api/admin/affiliates, and the reply to every change. */
export interface AffiliatesBoard {
  program: AffiliateProgram;
  affiliates: AdminAffiliate[];
  totals: { affiliates: number; sales: number; salesMinor: number; commissionMinor: number };
}

export const suspendReasonProblem = (reason: unknown): string | null =>
  typeof reason === 'string' && reason.trim().length >= AFFILIATE_LIMITS.reasonMin && reason.trim().length <= AFFILIATE_LIMITS.reasonMax ? null : `Give a reason of ${AFFILIATE_LIMITS.reasonMin} to ${AFFILIATE_LIMITS.reasonMax} characters. The affiliate is told it.`;

export const AffiliateErrorCode = {
  INVALID: 'AFFILIATE_INVALID',
  TERMS: 'AFFILIATE_TERMS_NOT_ACCEPTED',
  CANNOT_JOIN: 'AFFILIATE_CANNOT_JOIN',
  NOT_FOUND: 'AFFILIATE_NOT_FOUND',
  OWN: 'OWN_AFFILIATE',
} as const;
