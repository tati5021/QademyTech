import { randomBytes } from 'node:crypto';
import type { PayoutDetails } from '@qademy/shared';

/**
 * Where instructors' payout details are kept (FR-INS-001). Qademy never stores a bank account number or UPI ID: the
 * details go to the payout provider, which returns a token (a RazorpayX fund account, fa_…) used later to pay out.
 *
 * PAYOUTS_PROVIDER = razorpayx | sandbox | off. Empty = the local sandbox outside production, off in production.
 * RazorpayX uses the Razorpay keys (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET), with RazorpayX turned on for the account.
 */
export type PayoutProvider = 'RAZORPAYX' | 'SANDBOX';

export function payoutProvider(env: NodeJS.ProcessEnv = process.env): PayoutProvider | null {
  const production = env.NODE_ENV === 'production';
  const hasKeys = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
  switch ((env.PAYOUTS_PROVIDER ?? '').trim().toLowerCase()) {
    case 'off':
      return null;
    case 'razorpayx':
      return hasKeys ? 'RAZORPAYX' : null;
    case 'sandbox':
      return production ? null : 'SANDBOX';
    default:
      return production ? null : 'SANDBOX';
  }
}

/**
 * The automatic monthly run is on in production and off elsewhere, unless PAYOUTS_AUTO_RUN says otherwise (on | off),
 * so a developer's database never pays anyone by itself.
 */
export function payoutsAutoRun(env: NodeJS.ProcessEnv = process.env): boolean {
  const v = (env.PAYOUTS_AUTO_RUN ?? '').trim().toLowerCase();
  return v === 'on' ? true : v === 'off' ? false : env.NODE_ENV === 'production';
}
export interface PayoutAccountOwner {
  id: string;
  name: string;
  email: string;
}

/** Hand the details to the provider; returns its token ("razorpayx:fa_…" or "sandbox:fa_…"). */
export async function savePayoutAccount(provider: PayoutProvider, owner: PayoutAccountOwner, details: PayoutDetails): Promise<string> {
  if (provider === 'SANDBOX') return `sandbox:fa_${randomBytes(7).toString('hex')}`;
  const contact = await razorpayx<{ id: string }>('/v1/contacts', {
    name: owner.name.slice(0, 50),
    email: owner.email,
    type: 'vendor',
    reference_id: owner.id.slice(0, 40),
    notes: { qademyUser: owner.id },
  });
  const account =
    details.method === 'BANK'
      ? { account_type: 'bank_account', bank_account: { name: details.holderName, ifsc: details.ifsc, account_number: details.accountNumber } }
      : { account_type: 'vpa', vpa: { address: details.upiId } };
  const fund = await razorpayx<{ id: string }>('/v1/fund_accounts', { contact_id: contact.id, ...account });
  return `razorpayx:${fund.id}`;
}

/** What the provider says about a payout it was sent (FR-INS-020). */
export interface SentPayout {
  /** The provider's id for it: "sandbox:pout_…" or "razorpayx:pout_…". */
  ref: string;
  /** PAID: the money arrived; SENT: on its way (the webhook says how it ends); FAILED: refused. */
  outcome: 'PAID' | 'SENT' | 'FAILED';
  failureReason?: string;
}

/** Sandbox accounts whose token has "fail" in it refuse every payout, so the test bed can try a failure. */
const SANDBOX_FAILS = /fail/i;
/** IMPS carries up to ₹5,00,000; larger bank payouts go by NEFT. */
const IMPS_MAX_MINOR = 50_000_000;

/**
 * Send `netMinor` (after TDS) to the account behind `accountRef`. `payoutId` makes it idempotent: sending the same
 * payout twice pays it once. RazorpayX also needs RAZORPAYX_ACCOUNT_NUMBER, the business account paid from.
 */
export async function sendPayout(accountRef: string, method: 'BANK' | 'UPI' | null, payoutId: string, netMinor: number, narration: string): Promise<SentPayout> {
  const [kind, fundAccount] = accountRef.split(':');
  if (kind === 'sandbox') {
    const ref = `sandbox:pout_${randomBytes(7).toString('hex')}`;
    return SANDBOX_FAILS.test(fundAccount ?? '') ? { ref, outcome: 'FAILED', failureReason: 'The bank refused the payment: the account is closed (sandbox).' } : { ref, outcome: 'PAID' };
  }
  if (kind !== 'razorpayx' || !fundAccount) throw new Error('The payout details are not with a known provider');
  const accountNumber = process.env.RAZORPAYX_ACCOUNT_NUMBER;
  if (!accountNumber) throw new Error('RAZORPAYX_ACCOUNT_NUMBER is not set');
  const p = await razorpayx<{ id: string; status: string; status_details?: { description?: string } }>(
    '/v1/payouts',
    {
      account_number: accountNumber,
      fund_account_id: fundAccount,
      amount: netMinor,
      currency: 'INR',
      mode: method === 'UPI' ? 'UPI' : netMinor > IMPS_MAX_MINOR ? 'NEFT' : 'IMPS',
      purpose: 'payout',
      queue_if_low_balance: true,
      reference_id: payoutId.slice(0, 40),
      narration: narration.replace(/[^A-Za-z0-9 ]/g, '').slice(0, 30),
      notes: { qademyPayout: payoutId },
    },
    { 'X-Payout-Idempotency': payoutId },
  );
  return { ref: `razorpayx:${p.id}`, ...razorpayxOutcome(p.status, p.status_details?.description) };
}

/** A RazorpayX payout status (from its reply or a webhook) as Qademy's. */
export function razorpayxOutcome(status: string, description?: string): Pick<SentPayout, 'outcome' | 'failureReason'> {
  if (status === 'processed') return { outcome: 'PAID' };
  if (['failed', 'reversed', 'rejected', 'cancelled'].includes(status)) {
    return { outcome: 'FAILED', failureReason: description?.slice(0, 300) || `The payment was ${status} by the bank or UPI app.` };
  }
  return { outcome: 'SENT' };
}

/** POST to the RazorpayX API with the Razorpay keys. The error message never repeats the details sent. */
async function razorpayx<T extends { id: string }>(path: string, body: unknown, headers: Record<string, string> = {}): Promise<T> {
  const { RAZORPAY_KEY_ID: id, RAZORPAY_KEY_SECRET: secret } = process.env;
  if (!id || !secret) throw new Error('Razorpay keys are not set');
  const base = (process.env.RAZORPAY_API_URL ?? 'https://api.razorpay.com').replace(/\/$/, '');
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`, ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<T> & { error?: { code?: string } };
  if (!res.ok || !data.id) throw new Error(`RazorpayX ${path} failed (${res.status}${data.error?.code ? `, ${data.error.code}` : ''})`);
  return data as T;
}
