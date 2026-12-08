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
  createdAt: string;
  paidAt: string | null;
  items: { slug: string; title: string; priceMinor: number }[];
}
