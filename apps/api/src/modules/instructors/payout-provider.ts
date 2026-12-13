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

/** POST to the RazorpayX API with the Razorpay keys. The error message never repeats the details sent. */
async function razorpayx<T extends { id: string }>(path: string, body: unknown): Promise<T> {
  const { RAZORPAY_KEY_ID: id, RAZORPAY_KEY_SECRET: secret } = process.env;
  if (!id || !secret) throw new Error('Razorpay keys are not set');
  const base = (process.env.RAZORPAY_API_URL ?? 'https://api.razorpay.com').replace(/\/$/, '');
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<T> & { error?: { code?: string } };
  if (!res.ok || !data.id) throw new Error(`RazorpayX ${path} failed (${res.status}${data.error?.code ? `, ${data.error.code}` : ''})`);
  return data as T;
}
