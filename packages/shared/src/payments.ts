/** Payments (FR-PAY): what the API and the web app exchange at checkout and in the purchase history. */

/** RAZORPAY in production; SANDBOX is a local test checkout for development and the test bed. */
export type CheckoutGateway = 'RAZORPAY' | 'SANDBOX';

/** GET /api/payments/config: which checkout the site uses, or null when payments are switched off. */
export interface PaymentsConfig {
  gateway: CheckoutGateway | null;
}

/** How many courses a cart holds. */
export const CART_LIMIT = 20;

/** A course in the cart. Only `buy` ones are paid for: a course can become free or be unpublished while it waits there. */
export interface CartItem {
  slug: string;
  title: string;
  instructor: string;
  level: string;
  subcategory: string | null;
  thumbnailUrl: string | null;
  state: 'buy' | 'free' | 'unavailable';
  /** The price now (the full price: a sale is in `sale`). */
  priceMinor: number;
  currency: string;
  /** The price when it was added, if it has changed since. */
  previousPriceMinor: number | null;
  /** A sale on it now (FR-ADM-007). */
  sale: import('./coupons').CourseSale | null;
}

/** GET /api/cart, and the reply to every change of it. */
export interface Cart {
  items: CartItem[];
  count: number;
  /** For the courses that can be bought, at their sale prices. */
  totalMinor: number;
  currency: string;
}

/** POST /api/payments/checkout { slug } or /api/cart/checkout: an order waiting for payment, and what the browser needs to collect it. */
export interface CheckoutReply {
  orderId: string;
  gateway: CheckoutGateway;
  amountMinor: number;
  currency: string;
  /** What is being bought: one course, or the courses of a cart. `priceMinor` is what is paid for it, after any coupon. */
  courses: { slug: string; title: string; priceMinor: number; discountMinor: number; by: 'coupon' | 'sale' | null; seats: number | null }[];
  /** A subscription being bought (FR-PAY-008) instead of courses: "Monthly subscription". */
  subscription: string | null;
  /** For a gift (FR-PAY-010): the address it goes to once it is paid. */
  giftTo: string | null;
  /** The coupon applied (FR-PAY-005), with what it takes off in all. */
  coupon: { code: string; discountMinor: number } | null;
  /** For Razorpay Checkout (checkout.razorpay.com): the public key id and the Razorpay order to pay. */
  razorpay?: { keyId: string; orderId?: string; subscriptionId?: string };
  /** Automatic renewal is being agreed to (FR-PAY-008): what is charged each time. With `from`, nothing is paid now and the first charge is on that day. */
  renewal?: { mandateId: string; plan: import('./subscriptions').SubscriptionPlan; priceMinor: number; from: string | null };
  prefill: { name: string; email: string };
}

export type OrderState = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED' | 'PARTIALLY_REFUNDED';

/** The result of confirming a payment: when PAID, the learner is enrolled in the courses, or their subscription runs. */
export interface PaymentResult {
  orderId: string;
  status: OrderState;
  courses: { slug: string; title: string }[];
  invoiceNumber: string | null;
  /** For a subscription payment (FR-PAY-008), once paid: how long the subscription is paid for. */
  subscribedUntil: string | null;
  /** For a gift (FR-PAY-010): the address it was sent to. Its buyer is not enrolled. */
  giftTo: string | null;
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
  /** `priceMinor` is what was paid for each course, after any coupon. */
  items: { slug: string; title: string; priceMinor: number; discountMinor: number; by: 'coupon' | 'sale' | null; seats: number | null }[];
  /** The company the seats were bought for (FR-PAY-012); each item then has its number of `seats`. */
  company: string | null;
  /** A subscription payment (FR-PAY-008), which has no items; the dates are there once it is paid. */
  subscription: { title: string; startsAt: string | null; endsAt: string | null } | null;
  /** A course bought for someone else (FR-PAY-010); `to` is null once they deleted their account. */
  gift: { to: string | null } | null;
  /** The coupon used (FR-PAY-005), with what it took off in all. */
  coupon: { code: string; discountMinor: number } | null;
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
