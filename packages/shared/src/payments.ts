/** Payments (FR-PAY): what the API and the web app exchange at checkout and in the purchase history. */

/** RAZORPAY in production; SANDBOX is a local test checkout for development and the test bed. */
export type CheckoutGateway = 'RAZORPAY' | 'SANDBOX';

/** GET /api/payments/config: which checkout the site uses, or null when payments are switched off. */
export interface PaymentsConfig {
  gateway: CheckoutGateway | null;
}

/** POST /api/payments/checkout { slug }: an order waiting for payment, and what the browser needs to collect it. */
export interface CheckoutReply {
  orderId: string;
  gateway: CheckoutGateway;
  amountMinor: number;
  currency: string;
  course: { slug: string; title: string };
  /** For Razorpay Checkout (checkout.razorpay.com): the public key id and the Razorpay order to pay. */
  razorpay?: { keyId: string; orderId: string };
  prefill: { name: string; email: string };
}

export type OrderState = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED' | 'PARTIALLY_REFUNDED';

/** The result of confirming a payment: when PAID, the learner is enrolled in the course. */
export interface PaymentResult {
  orderId: string;
  status: OrderState;
  courseSlug: string;
  invoiceNumber: string | null;
}

/** One order in the purchase history (GET /api/payments/orders). */
export interface OrderSummary {
  id: string;
  status: OrderState;
  gateway: string;
  totalMinor: number;
  currency: string;
  invoiceNumber: string | null;
  /** How it was paid, e.g. "UPI (PhonePe)" or "Visa credit card ending 1111"; null when not paid or not known. */
  paymentDetail: string | null;
  createdAt: string;
  paidAt: string | null;
  items: { slug: string; title: string; priceMinor: number }[];
  /** GST included in the total (0 on receipts). */
  taxMinor: number;
  /** What the download gives for a paid order: a tax invoice or a receipt; null when not paid. */
  invoiceKind: 'tax-invoice' | 'receipt' | null;
}

/** Ways to pay offered at checkout (Razorpay shows the same ones; UPI covers Google Pay, PhonePe, Paytm, BHIM and any UPI app). */
export type PaymentMethod = 'upi' | 'card' | 'netbanking' | 'wallet';

/** UPI apps the test checkout lets you pick (Razorpay itself shows the apps installed on the phone, or a QR code). */
export const UPI_APPS = [
  { id: 'google_pay', label: 'Google Pay' },
  { id: 'phonepe', label: 'PhonePe' },
  { id: 'paytm', label: 'Paytm' },
  { id: 'bhim', label: 'BHIM' },
  { id: 'other', label: 'Another UPI app' },
] as const;
export type UpiAppId = (typeof UPI_APPS)[number]['id'];

export const CARD_TYPES = [
  { id: 'credit', label: 'Credit card' },
  { id: 'debit', label: 'Debit card' },
] as const;
export type CardTypeId = (typeof CARD_TYPES)[number]['id'];

/** Banks the test checkout offers for net banking (Razorpay's bank codes). */
export const NETBANKING_BANKS = [
  { code: 'SBIN', label: 'State Bank of India' },
  { code: 'HDFC', label: 'HDFC Bank' },
  { code: 'ICIC', label: 'ICICI Bank' },
  { code: 'UTIB', label: 'Axis Bank' },
  { code: 'KKBK', label: 'Kotak Mahindra Bank' },
  { code: 'PUNB_R', label: 'Punjab National Bank' },
  { code: 'BARB_R', label: 'Bank of Baroda' },
] as const;
export type NetbankingBankCode = (typeof NETBANKING_BANKS)[number]['code'];

/** What the test checkout's Pay button sends: the method, and the app, card type or bank chosen for it. */
export interface SandboxPayment {
  method: Exclude<PaymentMethod, 'wallet'>;
  upiApp?: UpiAppId;
  cardType?: CardTypeId;
  bank?: NetbankingBankCode;
}
