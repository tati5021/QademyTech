/**
 * Invoices for paid orders (FR-PAY-004, FR-DSH-003).
 *
 * Prices include GST. With the seller's GSTIN set, each paid order gets a tax invoice: the price paid is split into the
 * taxable value and GST (CGST and SGST, half each). Learners give no state at checkout, so the place of supply is the
 * seller's state. A company's GSTIN gives its state (FR-PAY-012): another than the seller's means IGST instead. Without a GSTIN, the order gets a receipt with no GST lines.
 */

export interface InvoiceParty {
  name: string;
  email?: string | null;
  address?: string | null;
  gstin?: string | null;
  stateName?: string | null;
  stateCode?: string | null;
}

export interface InvoiceLine {
  description: string;
  sac: string | null;
  /** What the learner paid for this line, GST included (after any coupon). */
  amountMinor: number;
  /** What a coupon took off the price (FR-PAY-005); missing on invoices issued before coupons. */
  discountMinor?: number;
  taxableMinor: number;
  cgstMinor: number;
  sgstMinor: number;
  /** Instead of CGST and SGST, for a company registered for GST in another state (FR-PAY-012). */
  igstMinor?: number;
}

/** All the GST of a line, or of an invoice's totals. */
export const gstTotal = (l: { cgstMinor: number; sgstMinor: number; igstMinor?: number }) => l.cgstMinor + l.sgstMinor + (l.igstMinor ?? 0);

/** Stored on the order when it is paid, and never changed (Order.invoice). */
export interface InvoiceSnapshot {
  version: 1;
  /** 'tax-invoice' when the seller's GSTIN was set when the order was paid, otherwise 'receipt'. */
  kind: 'tax-invoice' | 'receipt';
  /** Tax invoice number (QA/26-27/00041), or the receipt number for a receipt. */
  number: string;
  receiptNumber: string;
  issuedAt: string;
  currency: string;
  seller: InvoiceParty;
  buyer: InvoiceParty;
  placeOfSupply: { stateName: string | null; stateCode: string | null };
  ratePct: number;
  lines: InvoiceLine[];
  totals: { amountMinor: number; taxableMinor: number; cgstMinor: number; sgstMinor: number; igstMinor?: number };
  paidWith: string | null;
}

/** Split a GST-inclusive amount (in paise) into taxable value, CGST and SGST. The parts add up to the amount exactly. */
export function gstFromInclusive(amountMinor: number, ratePct: number): { taxableMinor: number; cgstMinor: number; sgstMinor: number } {
  if (ratePct <= 0) return { taxableMinor: amountMinor, cgstMinor: 0, sgstMinor: 0 };
  const taxableMinor = Math.round((amountMinor * 100) / (100 + ratePct));
  const gst = amountMinor - taxableMinor;
  const cgstMinor = Math.floor(gst / 2);
  return { taxableMinor, cgstMinor, sgstMinor: gst - cgstMinor };
}

/** The Indian financial year (April to March) a moment falls in, in India time: 2026-12-13 -> "2026-27". */
export function financialYear(at: Date): string {
  const ist = new Date(at.getTime() + 5.5 * 3600_000);
  const y = ist.getUTCMonth() >= 3 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
}

/** "QA/26-27/00041": at most 16 characters, as GST invoice numbers must be. */
export const taxInvoiceNumber = (fy: string, serial: number) => `QA/${fy.slice(2)}/${String(serial).padStart(5, '0')}`;

/** A GSTIN: 2-digit state code, PAN (5 letters, 4 digits, 1 letter), entity number, Z, check character. */
export const isGstin = (s: string) => /^[0-3][0-9][A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(s);

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const upTo99 = (n: number) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? `-${ONES[n % 10]}` : ''}`);
const upTo999 = (n: number) => [n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred` : '', n % 100 ? upTo99(n % 100) : ''].filter(Boolean).join(' ');

/** Whole number in words, Indian style (lakh, crore): 149999 -> "One Lakh Forty-Nine Thousand Nine Hundred Ninety-Nine". */
export function numberInWords(n: number): string {
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  const lakh = Math.floor((n % 10_000_000) / 100_000);
  const thousand = Math.floor((n % 100_000) / 1000);
  const rest = n % 1000;
  if (crore) parts.push(`${numberInWords(crore)} Crore`);
  if (lakh) parts.push(`${upTo99(lakh)} Lakh`);
  if (thousand) parts.push(`${upTo99(thousand)} Thousand`);
  if (rest) parts.push(upTo999(rest));
  return parts.join(' ');
}

/** An amount in paise, in words, as on Indian invoices: 49950 -> "Rupees Four Hundred Ninety-Nine and Fifty Paise Only". */
export function rupeesInWords(minor: number): string {
  const rupees = Math.floor(minor / 100);
  const paise = minor % 100;
  return `Rupees ${numberInWords(rupees)}${paise ? ` and ${upTo99(paise)} Paise` : ''} Only`;
}

/** How an order was paid, as shown in the PDF's Payment details. Read from the order (it never changes once paid). */
export interface InvoicePayment {
  status: 'Paid' | 'Paid (partly refunded)' | 'Refunded';
  paidAt: string | null;
  amountMinor: number;
  currency: string;
  /** "UPI (Google Pay)", "Visa credit card ending 1111", or the method alone ("Card") when no detail was recorded. */
  method: string | null;
  /** The gateway's payment ID (Razorpay pay_…). */
  paymentId: string | null;
  /** The gateway's order ID (Razorpay order_…). */
  gatewayOrderId: string | null;
  /** Who processed it: "Razorpay" or "Qademy test checkout (no real payment)". */
  processedBy: string;
}

const METHOD_NAMES: Record<string, string> = { upi: 'UPI', card: 'Card', netbanking: 'Net banking', wallet: 'Wallet' };
const GATEWAY_NAMES: Record<string, string> = { RAZORPAY: 'Razorpay', SANDBOX: 'Qademy test checkout (no real payment)' };

export function invoicePayment(o: {
  status: string;
  paidAt: Date | string | null;
  totalMinor: number;
  currency: string;
  gateway: string;
  gatewayOrderRef: string | null;
  gatewayPaymentRef: string | null;
  paymentMethod: string | null;
  paymentDetail: string | null;
}): InvoicePayment {
  return {
    status: o.status === 'PARTIALLY_REFUNDED' ? 'Paid (partly refunded)' : o.status === 'REFUNDED' ? 'Refunded' : 'Paid',
    paidAt: o.paidAt ? new Date(o.paidAt).toISOString() : null,
    amountMinor: o.totalMinor,
    currency: o.currency,
    method: o.paymentDetail ?? (o.paymentMethod ? (METHOD_NAMES[o.paymentMethod] ?? o.paymentMethod) : null),
    paymentId: o.gatewayPaymentRef,
    gatewayOrderId: o.gatewayOrderRef,
    processedBy: GATEWAY_NAMES[o.gateway] ?? o.gateway,
  };
}
