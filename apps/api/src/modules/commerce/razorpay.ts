import { createHmac, timingSafeEqual } from 'node:crypto';
import type { CheckoutGateway } from '@qademy/shared';

/**
 * Razorpay (https://razorpay.com/docs/payments/server-integration/) and the choice of checkout.
 *
 * Flow: the API creates a Razorpay order for the exact amount, the browser opens Razorpay Checkout for that order, and
 * the payment is accepted only when Razorpay's signature checks out, either from the browser's reply (verify) or from
 * Razorpay's own webhook. The amount is never taken from the browser.
 */

/**
 * Which checkout the site uses (PAYMENTS_GATEWAY = razorpay | sandbox | off; default: Razorpay when its keys are set,
 * otherwise the local sandbox, except in production, where payments stay off without keys).
 */
export function checkoutGateway(env: NodeJS.ProcessEnv = process.env): CheckoutGateway | null {
  const production = env.NODE_ENV === 'production';
  const hasKeys = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
  switch ((env.PAYMENTS_GATEWAY ?? '').trim().toLowerCase()) {
    case 'off':
      return null;
    case 'sandbox':
      return production ? null : 'SANDBOX';
    case 'razorpay':
      return hasKeys ? 'RAZORPAY' : null;
    default:
      return hasKeys ? 'RAZORPAY' : production ? null : 'SANDBOX';
  }
}

const hmacHex = (secret: string, data: string | Buffer) => createHmac('sha256', secret).update(data).digest('hex');

/** Constant-time comparison of two hex signatures. */
function sameHex(expected: string, given: string): boolean {
  if (!/^[0-9a-f]+$/i.test(given) || given.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(given.toLowerCase(), 'hex'));
}

/** Checkout's reply: razorpay_signature = HMAC-SHA256(order_id + "|" + payment_id) with the key secret. */
export function isValidPaymentSignature(orderId: string, paymentId: string, signature: string, keySecret: string): boolean {
  return sameHex(hmacHex(keySecret, `${orderId}|${paymentId}`), signature);
}

/** Checkout's reply for a subscription (automatic renewal): HMAC-SHA256(payment_id + "|" + subscription_id) with the key secret. */
export function isValidSubscriptionSignature(paymentId: string, subscriptionId: string, signature: string, keySecret: string): boolean {
  return sameHex(hmacHex(keySecret, `${paymentId}|${subscriptionId}`), signature);
}

/** Webhooks: X-Razorpay-Signature = HMAC-SHA256(raw request body) with the webhook secret. */
export function isValidWebhookSignature(rawBody: Buffer | string, signature: string, webhookSecret: string): boolean {
  return sameHex(hmacHex(webhookSecret, rawBody), signature);
}

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  status: string;
}

/** Create a Razorpay order (POST /v1/orders). receipt is our order id (at most 40 characters). */
export async function createRazorpayOrder(input: { amountMinor: number; currency: string; receipt: string; notes: Record<string, string> }): Promise<RazorpayOrder> {
  const { RAZORPAY_KEY_ID: id, RAZORPAY_KEY_SECRET: secret } = process.env;
  if (!id || !secret) throw new Error('Razorpay keys are not set');
  const base = (process.env.RAZORPAY_API_URL ?? 'https://api.razorpay.com').replace(/\/$/, '');
  const res = await fetch(`${base}/v1/orders`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}` },
    body: JSON.stringify({ amount: input.amountMinor, currency: input.currency, receipt: input.receipt.slice(0, 40), notes: input.notes }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await res.json().catch(() => ({}))) as Partial<RazorpayOrder> & { error?: { description?: string } };
  if (!res.ok || !body.id) throw new Error(`Razorpay order failed (${res.status}): ${body.error?.description ?? 'no description'}`);
  if (body.amount !== input.amountMinor) throw new Error('Razorpay order amount does not match');
  return body as RazorpayOrder;
}

async function call<T extends { id?: string }>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const { RAZORPAY_KEY_ID: id, RAZORPAY_KEY_SECRET: secret } = process.env;
  if (!id || !secret) throw new Error('Razorpay keys are not set');
  const base = (process.env.RAZORPAY_API_URL ?? 'https://api.razorpay.com').replace(/\/$/, '');
  const res = await fetch(`${base}/v1${path}`, {
    method,
    headers: { 'content-type': 'application/json', authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}` },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const reply = (await res.json().catch(() => ({}))) as T & { error?: { description?: string } };
  if (!res.ok || !reply.id) throw new Error(`Razorpay ${method} ${path} failed (${res.status}): ${reply.error?.description ?? 'no description'}`);
  return reply;
}

/** A plan of Razorpay Subscriptions: what is charged each month or year (POST /v1/plans). Returns its id. */
export async function createRazorpayPlan(input: { yearly: boolean; name: string; amountMinor: number }): Promise<string> {
  const plan = await call<{ id: string }>('POST', '/plans', { period: input.yearly ? 'yearly' : 'monthly', interval: 1, item: { name: input.name, amount: input.amountMinor, currency: 'INR' } });
  return plan.id;
}

/**
 * A Razorpay subscription, for the learner to agree to in Checkout (POST /v1/subscriptions). Without `startAt` the first
 * period is charged there; with it, only a small amount that Razorpay gives back, and the first charge is on that day.
 */
export async function createRazorpaySubscription(input: { planId: string; totalCount: number; startAt: Date | null; notes: Record<string, string> }): Promise<string> {
  const sub = await call<{ id: string }>('POST', '/subscriptions', {
    plan_id: input.planId,
    total_count: input.totalCount,
    quantity: 1,
    customer_notify: true,
    ...(input.startAt ? { start_at: Math.floor(input.startAt.getTime() / 1000) } : {}),
    notes: input.notes,
  });
  return sub.id;
}

/** No more charges, from now on. A subscription that already ended at Razorpay, or that it no longer charges (halted), is fine too. */
export async function cancelRazorpaySubscription(id: string): Promise<void> {
  const path = `/subscriptions/${encodeURIComponent(id)}`;
  try {
    await call('POST', `${path}/cancel`, { cancel_at_cycle_end: false });
  } catch (err) {
    const { status } = await call<{ id: string; status?: string }>('GET', path).catch(() => ({ status: undefined }));
    if (!['cancelled', 'completed', 'expired', 'halted'].includes(status ?? '')) throw err;
  }
}

/** The parts of a Razorpay payment (GET /v1/payments/:id, webhook payload.payment.entity) the site uses. */
export interface RazorpayPayment {
  id: string;
  order_id?: string;
  amount?: number;
  currency?: string;
  status?: string; // created, authorized, captured, refunded, failed
  method?: string; // upi, card, netbanking, wallet, emi ...
  bank?: string | null;
  wallet?: string | null;
  card?: { network?: string | null; type?: string | null; last4?: string | null } | null;
}

/** Net banking bank codes Razorpay uses for the largest banks; any other code is shown as it is. */
const BANKS: Record<string, string> = {
  SBIN: 'State Bank of India',
  HDFC: 'HDFC Bank',
  ICIC: 'ICICI Bank',
  UTIB: 'Axis Bank',
  KKBK: 'Kotak Mahindra Bank',
  PUNB_R: 'Punjab National Bank',
  BARB_R: 'Bank of Baroda',
  YESB: 'Yes Bank',
  IDFB: 'IDFC FIRST Bank',
  INDB: 'IndusInd Bank',
};
const WALLETS: Record<string, string> = {
  paytm: 'Paytm',
  phonepe: 'PhonePe',
  amazonpay: 'Amazon Pay',
  mobikwik: 'MobiKwik',
  freecharge: 'Freecharge',
  airtelmoney: 'Airtel Money',
};
const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

/**
 * How a payment was made, for receipts and the purchase history: { method, detail }. The UPI app is not reported
 * reliably by the gateway, so UPI payments read just "UPI". No account numbers or UPI ids are kept.
 */
export function describePayment(p: Pick<RazorpayPayment, 'method' | 'bank' | 'wallet' | 'card'>): { method: string | null; detail: string | null } {
  const method = p.method?.toLowerCase() ?? null;
  switch (method) {
    case 'upi':
      return { method, detail: 'UPI' };
    case 'card':
    case 'emi': {
      const network = p.card?.network?.trim();
      const type = p.card?.type && ['credit', 'debit', 'prepaid'].includes(p.card.type) ? p.card.type : null;
      const last4 = p.card?.last4 && /^\d{4}$/.test(p.card.last4) ? p.card.last4 : null;
      const what = [network, type, 'card'].filter(Boolean).join(' ');
      const detail = `${what.charAt(0).toUpperCase()}${what.slice(1)}${last4 ? ` ending ${last4}` : ''}${method === 'emi' ? ' (EMI)' : ''}`;
      return { method: 'card', detail };
    }
    case 'netbanking':
      return { method, detail: p.bank ? `Net banking (${BANKS[p.bank] ?? p.bank})` : 'Net banking' };
    case 'wallet':
      return { method, detail: p.wallet ? `${WALLETS[p.wallet.toLowerCase()] ?? titleCase(p.wallet)} wallet` : 'Wallet' };
    case null:
      return { method: null, detail: null };
    default:
      return { method, detail: titleCase(method) };
  }
}

/** Read a payment from Razorpay, with its card details (GET /v1/payments/:id?expand[]=card). */
export async function fetchRazorpayPayment(paymentId: string): Promise<RazorpayPayment> {
  const { RAZORPAY_KEY_ID: id, RAZORPAY_KEY_SECRET: secret } = process.env;
  if (!id || !secret) throw new Error('Razorpay keys are not set');
  const base = (process.env.RAZORPAY_API_URL ?? 'https://api.razorpay.com').replace(/\/$/, '');
  const res = await fetch(`${base}/v1/payments/${encodeURIComponent(paymentId)}?expand[]=card`, {
    headers: { authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}` },
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await res.json().catch(() => ({}))) as RazorpayPayment & { error?: { description?: string } };
  if (!res.ok || !body.id) throw new Error(`Razorpay payment lookup failed (${res.status}): ${body.error?.description ?? 'no description'}`);
  return body;
}
