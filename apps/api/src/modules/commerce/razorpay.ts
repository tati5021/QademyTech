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
