import { randomBytes } from 'node:crypto';
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import { CARD_TYPES, NETBANKING_BANKS, UPI_APPS, type CheckoutGateway, type CheckoutReply, type CouponCheck, CouponErrorCode, bestOffer, saleFor, type ActiveSale, type OrderSummary, type PaymentResult, type SandboxPayment, type SessionUser, type InvoiceSnapshot, invoicePayment, formatInZone, poolOf, subscriptionTitle, type SubscriptionPlan, type GiftTo, gstTotal, seatCount } from '@qademy/shared';
import { NotificationsService } from '../notifications/notifications.service';
import { affiliateOf } from './affiliate-rules';
import { issueInvoice } from './invoice';
import { recordSplits } from './revenue-share.service';
import { invoicePdf } from './invoice-pdf';
import { applyCoupon, lockCoupon, REUSE_PENDING_MS, type AppliedCoupon } from './coupon-rules';
import { activeSales, categoryForSale, topCategoryOf } from './sales';
import { extendSubscription, subscriptionRules } from './subscription-rules';
import { enrolPaid } from './enrol-paid';
import { GiftMailer } from './gift-mailer';
import { atRegionalPrice, regionalPrices } from './regional-prices';
import { checkoutGateway, createRazorpayOrder, describePayment, fetchRazorpayPayment, isValidPaymentSignature, isValidSubscriptionSignature, isValidWebhookSignature } from './razorpay';
import { track } from '../../product-events';

/** What an invoice needs from an order. */
const invoiceInclude = { user: { select: { name: true, email: true } }, coupon: { select: { code: true } }, subscriptionPeriod: true, gift: { select: { orderId: true } }, company: { select: { name: true, address: true, gstin: true } }, items: { include: { course: { select: { title: true } }, sale: { select: { name: true } } } } } as const;

/** A published, paid course its buyer doesn't have yet. */
export interface SellableCourse {
  id: string;
  slug: string;
  title: string;
  /** What this buyer pays for it: the regional price of `priceCountry` (FR-PAY-013), or the usual one. */
  priceMinor: number;
  priceCountry: string | null;
  standardPriceMinor: number | null;
  currency: string;
  /** Who teaches it: a coupon can't be used on one's own course. */
  instructorId: string;
  /** Its top-level category, for sales (FR-ADM-007). */
  topCategoryId: string | null;
  /** Its instructor lets platform-wide sales lower its price (FR-INS-012). */
  inSales: boolean;
  /** Bought by a company for this many people (FR-PAY-012). The prices of a PricedCourse are then for all of them. */
  seats?: number;
}

/** A course of a checkout with what comes off it, and by what: the coupon, or a sale (the lower price wins). */
type PricedCourse = SellableCourse & { discountMinor: number; by: 'coupon' | 'sale' | null; sale: ActiveSale | null; qademyFundedMinor: number };

/** The courses of a checkout with what a coupon or a sale takes off each. */
interface Priced {
  courses: PricedCourse[];
  coupon: AppliedCoupon | null;
  discountMinor: number;
  totalMinor: number;
}

/** What took a sold course's discount off: a sale (FR-ADM-007), the order's coupon, or nothing. */
const discountBy = (i: { discountMinor: number; saleId: string | null }): 'coupon' | 'sale' | null => (i.saleId ? 'sale' : i.discountMinor > 0 ? 'coupon' : null);
/** What the coupon took off, without the sales. */
const couponPart = (items: { discountMinor: number; by: 'coupon' | 'sale' | null }[]) => items.reduce((n, i) => n + (i.by === 'coupon' ? i.discountMinor : 0), 0);

/** How an order was paid, as stored on it. */
interface PaidWith {
  method: string | null;
  detail: string | null;
}
const UNKNOWN: PaidWith = { method: null, detail: null };

const appUrl = () => (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');
const money = (minor: number, currency: string) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, minimumFractionDigits: minor % 100 ? 2 : 0 }).format(minor / 100);


/**
 * Buying courses (FR-PAY-001, FR-PAY-002 for Razorpay): an order for one course or a whole cart, paid in one payment
 * through Razorpay Checkout (or the local sandbox), and enrolment once the payment is confirmed. Confirmation is idempotent: the browser's
 * reply and Razorpay's webhook can both arrive, and only the first one enrols the learner and sends the receipt.
 *
 * When an order is paid, each course's price is split between its instructor and Qademy (FR-PAY-007, recordSplits).
 */
@Injectable()
export class CommerceService {
  private readonly logger = new Logger(CommerceService.name);
  /** Set by RenewalsService: Razorpay's events about automatic renewals. */
  onSubscriptionEvent?: (event: unknown) => Promise<void>;

  constructor(
    private readonly notifications: NotificationsService,
    private readonly giftMailer: GiftMailer,
  ) {}

  gateway(): CheckoutGateway | null {
    return checkoutGateway();
  }

  /** A course this learner can buy now, or the reason they can't. A gift can be a course they have themselves. */
  async sellable(user: SessionUser, slug: string, gift = false): Promise<SellableCourse> {
    const course = await prisma.course.findFirst({
      where: { slug, status: 'PUBLISHED' },
      select: { id: true, slug: true, title: true, priceMinor: true, currency: true, instructorId: true, inSales: true, category: categoryForSale },
    });
    if (!course) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no published course at this address.' });
    if (course.priceMinor <= 0) throw new BadRequestException({ code: 'FREE_COURSE', message: gift ? 'This course is free, so there is nothing to give: share its page instead.' : 'This course is free: enrol in it instead.' });
    const enrolled = gift ? null : await prisma.enrollment.findUnique({ where: { userId_courseId: { userId: user.id, courseId: course.id } } });
    // A subscriber can buy a course to keep it when the subscription ends (FR-PAY-008).
    if (enrolled && !enrolled.viaSubscription) throw new ConflictException({ code: 'ALREADY_ENROLLED', message: 'You already have this course.' });
    const { category, ...rest } = course;
    return { ...atRegionalPrice(rest, await regionalPrices(user.priceCountry)), topCategoryId: topCategoryOf(category) };
  }

  /** Buy one course straight from its page, with a coupon if one is given (FR-PAY-005). */
  async checkout(user: SessionUser, slug: string, coupon?: string | null, ref?: string): Promise<CheckoutReply> {
    this.requireGateway();
    return this.start(user, [await this.sellable(user, slug)], { coupon, ref });
  }

  /** Buy one course for someone else (FR-PAY-010), at its price now. It is sent once it is paid. */
  async startGift(user: SessionUser, slug: string, gift: GiftTo, seenMinor: number, ref?: string): Promise<CheckoutReply> {
    this.requireGateway();
    return this.start(user, [await this.sellable(user, slug, true)], { gift, expectTotalMinor: seenMinor, ref });
  }

  /** Seats for a company's employees (FR-PAY-012), at the usual prices and any sale: never regional prices or coupons. */
  async priceSeats(user: SessionUser, items: { slug: string; seats: number }[]): Promise<{ courses: SellableCourse[]; priced: Priced }> {
    const courses: SellableCourse[] = [];
    for (const { slug, seats } of items) courses.push({ ...(await this.sellable({ ...user, priceCountry: null }, slug, true)), seats });
    return { courses, priced: await this.price(prisma, user, courses) };
  }

  async startSeats(user: SessionUser, company: { id: string; name: string }, courses: SellableCourse[], seenMinor: number, ref?: string): Promise<CheckoutReply> {
    this.requireGateway();
    return this.start(user, courses, { company, expectTotalMinor: seenMinor, ref });
  }

  /** What a coupon would take off the courses being bought (POST /api/payments/coupon), or why it can't be used. */
  async couponCheck(user: SessionUser, code: string, slugs: string[]): Promise<CouponCheck> {
    const courses = await Promise.all(slugs.map((slug) => this.sellable(user, slug)));
    const priced = await this.price(prisma, user, courses, code);
    return {
      code: priced.coupon!.code,
      label: priced.coupon!.label,
      courses: priced.courses.map(({ slug, title, priceMinor, discountMinor, by }) => ({ slug, title, priceMinor, discountMinor, by })),
      discountMinor: priced.discountMinor,
      totalMinor: priced.totalMinor,
      currency: courses[0].currency,
    };
  }

  /**
   * The courses with what comes off each, and the total to pay: a course on sale (FR-ADM-007) gets the lower of its sale
   * price and its price with the coupon, never both. A coupon that lowers no course's price is refused, so none of its
   * uses is spent for nothing.
   */
  async price(db: Prisma.TransactionClient, user: SessionUser, courses: SellableCourse[], code?: string | null): Promise<Priced> {
    const coupon = code ? await applyCoupon(db, user, code, courses) : null;
    const sales = await activeSales(db);
    const priced: PricedCourse[] = courses.map((c) => {
      const sale = saleFor(c, sales);
      const offer = coupon?.discounts.has(c.id)
        ? bestOffer(c.priceMinor, sale?.percentOff ?? null, { amountOffMinor: coupon.discounts.get(c.id)! })
        : bestOffer(c.priceMinor, sale?.percentOff ?? null, null);
      // Qademy pays for a sale and for a platform coupon; an instructor's coupon is theirs.
      const qademyFundedMinor = offer.by === 'sale' || (offer.by === 'coupon' && coupon?.platform) ? offer.discountMinor : 0;
      const n = c.seats ?? 1;
      return { ...c, priceMinor: c.priceMinor * n, discountMinor: offer.discountMinor * n, by: offer.by, sale: offer.by === 'sale' ? sale : null, qademyFundedMinor: qademyFundedMinor * n };
    });
    if (coupon && !priced.some((c) => c.by === 'coupon')) {
      const onSale = priced.find((c) => c.by === 'sale');
      throw new ConflictException({
        code: CouponErrorCode.NOT_BETTER,
        message: onSale
          ? `The sale price is already lower than coupon ${coupon.code} would make it, so you don’t need the coupon.`
          : `Coupon ${coupon.code} takes nothing off these courses.`,
      });
    }
    const discountMinor = priced.reduce((sum, c) => sum + c.discountMinor, 0);
    return { courses: priced, coupon, discountMinor, totalMinor: priced.reduce((sum, c) => sum + c.priceMinor, 0) - discountMinor };
  }

  private requireGateway(): CheckoutGateway {
    const gateway = this.gateway();
    if (!gateway) throw new ServiceUnavailableException({ code: 'PAYMENTS_UNAVAILABLE', message: 'Payments are not available right now. Please try again later.' });
    return gateway;
  }

  /**
   * Start buying courses the learner can buy: one pending order at their current prices, less a coupon's discount
   * (FR-PAY-005), and the gateway order to pay it. With `expectTotalMinor` (the cart), nothing starts unless the total is
   * the one the learner saw. `ref` is the affiliate link they followed last (FR-PAY-011).
   */
  async start(user: SessionUser, courses: SellableCourse[], opts: { coupon?: string | null; expectTotalMinor?: number; gift?: GiftTo; company?: { id: string; name: string }; ref?: string } = {}): Promise<CheckoutReply> {
    const gateway = this.requireGateway();
    const { currency } = courses[0];
    const gift = opts.gift && { recipientEmail: opts.gift.email, recipientName: opts.gift.name, message: opts.gift.message };
    const changed = () => gift || opts.company ? new ConflictException({ code: 'PRICE_CHANGED', message: 'The price has just changed. Reload the page to see the new one.' }) : new ConflictException({ code: 'CART_CHANGED', message: 'Your cart has changed. Check the courses and the total, then try again.' });

    // The coupon is checked, and the order made, while its lock is held, so its last use can't go to two learners.
    const { order, priced, reused } = await prisma.$transaction(async (tx) => {
      if (opts.coupon) await lockCoupon(tx, opts.coupon);
      const priced = await this.price(tx, user, courses, opts.coupon);
      if (opts.expectTotalMinor !== undefined && priced.totalMinor !== opts.expectTotalMinor) throw changed();
      const couponId = priced.coupon?.id ?? null;
      // An affiliate's link (FR-PAY-011) counts for every course but their own, and those bought with the instructor's
      // own coupon: there the instructor brought the buyer. A sale or a platform coupon is a sale that Qademy pays for.
      const affiliateId = await affiliateOf(tx, opts.ref, user.id);
      const via = (c: PricedCourse) => {
        if (c.by === 'coupon' && !priced.coupon?.platform) return { saleKind: 'INSTRUCTOR_COUPON' as const, affiliateId: null };
        return affiliateId && c.instructorId !== affiliateId ? { saleKind: 'AFFILIATE' as const, affiliateId } : { saleKind: 'STANDARD' as const, affiliateId: null };
      };

      // An open checkout for the same courses, prices and coupon (e.g. the learner closed the payment window) is reused.
      const what = (items: { courseId: string; seats: number | null; priceMinor: number }[]) => items.map((i) => `${i.courseId}:${i.seats ?? ''}:${i.priceMinor}`).sort().join();
      const wanted = what(priced.courses.map((c) => ({ courseId: c.id, seats: c.seats ?? null, priceMinor: c.priceMinor - c.discountMinor })));
      const pending = await tx.order.findMany({
        // A gift's or a company's order never serves a purchase for oneself, nor the other way round.
        where: { userId: user.id, gift: gift ? { isNot: null } : { is: null }, companyId: opts.company?.id ?? null, status: 'PENDING', gateway, couponId, totalMinor: priced.totalMinor, currency, gatewayOrderRef: { not: null }, createdAt: { gt: new Date(Date.now() - REUSE_PENDING_MS) } },
        orderBy: { createdAt: 'desc' },
        include: { items: true },
      });
      const open = pending.find((o) => what(o.items) === wanted);
      if (open) {
        if (gift) await tx.gift.update({ where: { orderId: open.id }, data: gift });
        // They may have followed another link since.
        for (const c of priced.courses) await tx.orderItem.updateMany({ where: { orderId: open.id, courseId: c.id, sharePct: null }, data: via(c) });
        return { order: open, priced, reused: true };
      }

      const order = await tx.order.create({
        data: {
          userId: user.id,
          gateway,
          subtotalMinor: priced.totalMinor + priced.discountMinor,
          discountMinor: priced.discountMinor,
          totalMinor: priced.totalMinor,
          currency,
          couponId,
          priceCountry: priced.courses.find((c) => c.priceCountry)?.priceCountry ?? null,
          companyId: opts.company?.id ?? null,
          ...(gift ? { gift: { create: gift } } : {}),
          // The split is worked out when the order is paid; a course bought with its instructor's coupon is split as such.
          items: {
            create: priced.courses.map((c) => ({
              courseId: c.id,
              priceMinor: c.priceMinor - c.discountMinor,
              seats: c.seats ?? null,
              standardPriceMinor: c.standardPriceMinor,
              discountMinor: c.discountMinor,
              qademyFundedMinor: c.qademyFundedMinor,
              saleId: c.sale?.id ?? null,
              ...via(c),
              instructorShareMinor: 0,
              platformShareMinor: c.priceMinor - c.discountMinor,
            })),
          },
        },
      });
      return { order, priced, reused: false };
    });
    const totalMinor = priced.totalMinor;
    const reply = (o: { id: string; gatewayOrderRef: string | null }): CheckoutReply => ({
      orderId: o.id,
      gateway,
      amountMinor: totalMinor,
      currency,
      courses: priced.courses.map(({ slug, title, priceMinor, discountMinor, by, seats }) => ({ slug, title, priceMinor: priceMinor - discountMinor, discountMinor, by, seats: seats ?? null })),
      subscription: null,
      giftTo: opts.gift?.email ?? null,
      coupon: priced.coupon ? { code: priced.coupon.code, discountMinor: couponPart(priced.courses) } : null,
      razorpay: gateway === 'RAZORPAY' ? { keyId: process.env.RAZORPAY_KEY_ID!, orderId: o.gatewayOrderRef! } : undefined,
      prefill: { name: user.name, email: user.email },
    });
    if (reused) return reply(order);

    // Razorpay keeps up to 256 characters per note.
    return reply(await this.openAtGateway(order, { courses: courses.map((c) => c.slug).join(' ').slice(0, 256), ...(priced.coupon ? { coupon: priced.coupon.code } : {}) }));
  }

  /** Make the gateway's order for one of ours that waits for payment, and keep its id. */
  private async openAtGateway(order: { id: string; gateway: string; totalMinor: number; currency: string }, notes: Record<string, string>): Promise<{ id: string; gatewayOrderRef: string | null }> {
    let gatewayOrderRef: string;
    if (order.gateway === 'RAZORPAY') {
      try {
        const rzp = await createRazorpayOrder({ amountMinor: order.totalMinor, currency: order.currency, receipt: order.id, notes: { orderId: order.id, ...notes } });
        gatewayOrderRef = rzp.id;
      } catch (err) {
        this.logger.error(`Razorpay order for ${order.id} failed: ${(err as Error).message}`);
        await prisma.order.update({ where: { id: order.id }, data: { status: 'FAILED' } });
        throw new BadGatewayException({ code: 'PAYMENT_GATEWAY_ERROR', message: "We couldn't start the payment. Please try again in a moment." });
      }
    } else {
      gatewayOrderRef = `sandbox_${order.id}`;
    }
    return prisma.order.update({ where: { id: order.id }, data: { gatewayOrderRef } });
  }

  /**
   * Start paying for a subscription period (FR-PAY-008): an order without courses. SubscriptionsService has checked that
   * it can be bought. An open checkout for the same plan and price is used again.
   */
  async startSubscription(user: SessionUser, plan: SubscriptionPlan, priceMinor: number): Promise<CheckoutReply> {
    const gateway = this.requireGateway();
    const currency = 'INR';
    const open = await prisma.order.findFirst({
      where: { userId: user.id, status: 'PENDING', gateway, totalMinor: priceMinor, currency, subscriptionPeriod: { is: { plan } }, gatewayOrderRef: { not: null }, createdAt: { gt: new Date(Date.now() - REUSE_PENDING_MS) } },
      orderBy: { createdAt: 'desc' },
    });
    const order =
      open ??
      (await this.openAtGateway(
        await prisma.order.create({ data: { userId: user.id, gateway, subtotalMinor: priceMinor, totalMinor: priceMinor, currency, subscriptionPeriod: { create: { plan } } } }),
        { subscription: plan },
      ));
    return {
      orderId: order.id,
      gateway,
      amountMinor: priceMinor,
      currency,
      courses: [],
      subscription: subscriptionTitle(plan),
      giftTo: null,
      coupon: null,
      razorpay: gateway === 'RAZORPAY' ? { keyId: process.env.RAZORPAY_KEY_ID!, orderId: order.gatewayOrderRef! } : undefined,
      prefill: { name: user.name, email: user.email },
    };
  }

  /** Razorpay Checkout's reply, passed on by the browser: accepted only with a valid signature for this order. */
  async verify(user: SessionUser, input: { orderId: string; razorpayOrderId?: string; razorpaySubscriptionId?: string; razorpayPaymentId: string; razorpaySignature: string }): Promise<PaymentResult> {
    const order = await this.ownOrder(user, input.orderId);
    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (order.gateway !== 'RAZORPAY' || !secret) throw new BadRequestException({ code: 'PAYMENT_NOT_VERIFIED', message: 'This payment could not be confirmed.' });
    // The first payment of an automatic renewal is for a Razorpay subscription instead of an order.
    const forSubscription = !!order.gatewayOrderRef?.startsWith('sub_');
    if (!order.gatewayOrderRef || order.gatewayOrderRef !== (forSubscription ? input.razorpaySubscriptionId : input.razorpayOrderId)) throw new BadRequestException({ code: 'PAYMENT_MISMATCH', message: 'This payment is for a different order.' });
    const valid = forSubscription
      ? isValidSubscriptionSignature(input.razorpayPaymentId, order.gatewayOrderRef, input.razorpaySignature, secret)
      : isValidPaymentSignature(order.gatewayOrderRef, input.razorpayPaymentId, input.razorpaySignature, secret);
    if (!valid) {
      this.logger.warn(`Rejected a payment signature for order ${order.id}`);
      throw new BadRequestException({ code: 'PAYMENT_NOT_VERIFIED', message: 'This payment could not be confirmed.' });
    }
    // The signature proves Razorpay took this payment for this order. The payment record adds how it was paid, and is
    // checked once more against the order; if Razorpay can't be reached, the signature alone is enough.
    let paidWith = UNKNOWN;
    try {
      const payment = await fetchRazorpayPayment(input.razorpayPaymentId);
      if ((!forSubscription && payment.order_id !== order.gatewayOrderRef) || payment.amount !== order.totalMinor) {
        this.logger.error(`Payment ${payment.id} does not match order ${order.id}; not fulfilled`);
        throw new BadRequestException({ code: 'PAYMENT_MISMATCH', message: 'This payment is for a different order.' });
      }
      paidWith = describePayment(payment);
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      this.logger.warn(`Payment details for order ${order.id} not read: ${(err as Error).message}`);
    }
    await this.fulfil(order.id, input.razorpayPaymentId, paidWith);
    return this.result(order.id);
  }

  /** The sandbox checkout's Pay or Fail button (development and tests only). */
  async sandboxComplete(user: SessionUser, orderId: string, outcome: 'paid' | 'failed', how?: Partial<SandboxPayment>): Promise<PaymentResult> {
    if (this.gateway() !== 'SANDBOX') throw new NotFoundException({ code: 'NOT_FOUND', message: 'Not found.' });
    const order = await this.ownOrder(user, orderId);
    if (order.gateway !== 'SANDBOX') throw new BadRequestException({ code: 'PAYMENT_NOT_VERIFIED', message: 'This payment could not be confirmed.' });
    if (outcome === 'paid') await this.fulfil(order.id, `sandbox_pay_${randomBytes(8).toString('hex')}`, sandboxPaidWith(how));
    else await this.markFailed(order.id);
    return this.result(order.id);
  }

  /**
   * Razorpay webhook (payment.captured, order.paid, payment.failed), signed with RAZORPAY_WEBHOOK_SECRET.
   * Returns false when the signature is missing or wrong.
   */
  async webhook(rawBody: Buffer | undefined, signature: string | undefined): Promise<boolean> {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) throw new ServiceUnavailableException({ code: 'WEBHOOK_NOT_CONFIGURED', message: 'Webhooks are not configured.' });
    if (!rawBody || !signature || !isValidWebhookSignature(rawBody, signature, secret)) return false;

    type Entity = { id?: string; order_id?: string; amount?: number; currency?: string; method?: string; bank?: string | null; wallet?: string | null; card?: { network?: string | null; type?: string | null; last4?: string | null } | null };
    let event: { event?: string; payload?: { payment?: { entity?: Entity }; order?: { entity?: Entity } } };
    try {
      event = JSON.parse(rawBody.toString('utf8'));
    } catch {
      return false;
    }
    if (event.event?.startsWith('subscription.')) {
      await this.onSubscriptionEvent?.(event);
      return true;
    }
    const payment = event.payload?.payment?.entity;
    const gatewayOrderRef = payment?.order_id ?? event.payload?.order?.entity?.id;
    if (!gatewayOrderRef) return true;
    const order = await prisma.order.findUnique({ where: { gatewayOrderRef } });
    if (!order || order.gateway !== 'RAZORPAY') return true; // not ours (or not a site order): acknowledge and ignore

    if (event.event === 'payment.captured' || event.event === 'order.paid') {
      if (payment?.amount !== order.totalMinor || (payment.currency && payment.currency !== order.currency)) {
        this.logger.error(`Webhook amount for order ${order.id} does not match; not fulfilled`);
        return true;
      }
      await this.fulfil(order.id, payment.id ?? null, describePayment(payment));
    } else if (event.event === 'payment.failed') {
      await this.markFailed(order.id);
    }
    return true;
  }

  /** The learner's orders, newest first (purchase history). */
  async orders(user: SessionUser): Promise<OrderSummary[]> {
    const rows = await prisma.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { coupon: { select: { code: true } }, subscriptionPeriod: true, gift: true, company: { select: { name: true } }, items: { include: { course: { select: { slug: true, title: true } } } } },
    });
    return rows.map((o) => ({
      id: o.id,
      status: o.status,
      gateway: o.gateway,
      totalMinor: o.totalMinor,
      currency: o.currency,
      invoiceNumber: o.invoiceNumber,
      paymentDetail: o.paymentDetail,
      createdAt: o.createdAt.toISOString(),
      paidAt: o.paidAt?.toISOString() ?? null,
      items: o.items.map((i) => ({ slug: i.course.slug, title: i.course.title, priceMinor: i.priceMinor, discountMinor: i.discountMinor, by: discountBy(i), seats: i.seats })),
      company: o.company?.name ?? null,
      subscription: o.subscriptionPeriod
        ? { title: subscriptionTitle(o.subscriptionPeriod.plan), startsAt: o.subscriptionPeriod.startsAt?.toISOString() ?? null, endsAt: o.subscriptionPeriod.endsAt?.toISOString() ?? null }
        : null,
      gift: o.gift ? { to: o.gift.recipientEmail } : null,
      coupon: o.coupon ? { code: o.coupon.code, discountMinor: couponPart(o.items.map((i) => ({ ...i, by: discountBy(i) }))) } : null,
      taxMinor: o.taxMinor,
      invoiceKind: o.status === 'PAID' || o.status === 'PARTIALLY_REFUNDED' ? ((o.invoice as InvoiceSnapshot | null)?.kind ?? 'receipt') : null,
    }));
  }

  /**
   * The invoice PDF of one of the learner's paid orders (FR-DSH-003). Orders paid before invoices existed get theirs
   * issued now, once.
   */
  async invoiceFor(user: SessionUser, orderId: string): Promise<{ pdf: Uint8Array; filename: string }> {
    const order = await prisma.order.findFirst({ where: { id: orderId, userId: user.id, status: { in: ['PAID', 'PARTIALLY_REFUNDED'] } } });
    if (!order) throw new NotFoundException({ code: 'INVOICE_NOT_FOUND', message: 'There is no invoice for this order.' });
    const invoice = await this.invoiceOf(order.id);
    return { pdf: await invoicePdf(invoice, invoicePayment(order)), filename: `Qademy-${invoice.kind === 'tax-invoice' ? 'invoice' : 'receipt'}-${invoice.number.replace(/[^A-Za-z0-9-]+/g, '-')}.pdf` };
  }

  /** The order's invoice as issued, issuing it first if it has none yet. */
  private async invoiceOf(orderId: string): Promise<InvoiceSnapshot> {
    return prisma.$transaction(async (tx) => {
      // Lock the order row so two downloads at once cannot both issue a number.
      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
      const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: invoiceInclude });
      if (order.invoice) return order.invoice as unknown as InvoiceSnapshot;
      const invoice = await issueInvoice(tx, order);
      await tx.order.update({ where: { id: orderId }, data: { invoice: invoice as unknown as Prisma.InputJsonValue, taxMinor: gstTotal(invoice.totals) } });
      return invoice;
    });
  }

  // ------------------------------------------------------------------------------------------------ internals

  private async ownOrder(user: SessionUser, orderId: string) {
    const order = await prisma.order.findUnique({ where: { id: orderId } });
    if (!order || order.userId !== user.id) throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'There is no such order.' });
    return order;
  }

  private async result(orderId: string): Promise<PaymentResult> {
    const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { subscriptionPeriod: true, gift: true, items: { include: { course: { select: { slug: true, title: true } } } } } });
    return {
      orderId: order.id,
      status: order.status,
      courses: order.items.map((i) => i.course),
      invoiceNumber: order.invoiceNumber,
      subscribedUntil: order.subscriptionPeriod?.endsAt?.toISOString() ?? null,
      giftTo: order.gift?.recipientEmail ?? null,
    };
  }

  /**
   * Mark an order paid and enrol its learner in its courses, extend their subscription (FR-PAY-008), or send
   * their gift (FR-PAY-010), once. A failed order can still be paid: Razorpay lets the
   * learner retry on the same order after a declined payment. `gatewayEnd` is when Razorpay ends a period it renewed.
   */
  async fulfil(orderId: string, paymentRef: string | null, paidWith: PaidWith, gatewayEnd: Date | null = null): Promise<void> {
    const paidAt = new Date();
    const done = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true, subscriptionPeriod: true, gift: true } });
      const invoiceNumber = `QAD-${paidAt.toISOString().slice(0, 10).replace(/-/g, '')}-${order.id.slice(-8).toUpperCase()}`;
      const claimed = await tx.order.updateMany({
        where: { id: orderId, status: { in: ['PENDING', 'FAILED'] } },
        data: { status: 'PAID', paidAt, gatewayPaymentRef: paymentRef, invoiceNumber, paymentMethod: paidWith.method, paymentDetail: paidWith.detail },
      });
      if (claimed.count === 0) return null; // already paid (or refunded)
      const period = order.subscriptionPeriod;
      if (period) await extendSubscription(tx, order.userId, orderId, period.plan, paidAt, period.mandateId, gatewayEnd); // before the invoice, which gives its dates
      // The invoice (FR-PAY-004), with the tax invoice number taken in the same transaction as the payment.
      const paid = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: invoiceInclude });
      const invoice = await issueInvoice(tx, paid);
      const taxMinor = gstTotal(invoice.totals);
      await tx.order.update({ where: { id: orderId }, data: { invoice: invoice as unknown as Prisma.InputJsonValue, taxMinor } });
      if (period) {
        // The instructors' part, at the share in force now; it is split by learning when each month is over.
        const { poolPct } = await subscriptionRules(tx);
        const netMinor = order.totalMinor - taxMinor;
        await tx.subscriptionPeriod.update({ where: { orderId }, data: { netMinor, poolPct, poolMinor: poolOf(netMinor, poolPct) } });
      }
      // The invoice has a line for each item, in the same order.
      await recordSplits(tx, paid.items, invoice.lines.map(gstTotal), invoice.ratePct);
      // A coupon's use counts once its order is paid. A payment already taken is never refused, so a checkout started
      // more than 30 minutes before (no longer holding a use) can take it past its limit.
      if (order.couponId) await tx.coupon.update({ where: { id: order.couponId }, data: { usedCount: { increment: 1 } } });
      // A gift is for whoever opens its link, not for the buyer (FR-PAY-010); seats are for a company's employees (FR-PAY-012).
      for (const item of order.gift || order.items.some((i) => i.seats) ? [] : order.items) {
        // Paid in two windows at once, say: the money was taken, so someone has to look at it.
        if (!(await enrolPaid(tx, order.userId, item.courseId))) this.logger.warn(`Order ${orderId} paid for course ${item.courseId}, which its buyer already had`);
      }
      return { ...order, invoiceNumber };
    });
    if (!done) return;
    this.logger.log(`Order ${orderId} paid`);
    const what = done.subscriptionPeriod ? 'subscription' : done.gift ? 'gift' : done.items.some((i) => i.seats) ? 'seats' : 'courses';
    track('purchased', done.userId, { what, items: done.items.length, amount: done.totalMinor / 100, currency: 'INR' });
    if (what === 'courses') for (const i of done.items) track('enrolled', done.userId, { course: i.courseId, through: 'purchase' });
    // If this fails, the buyer can send it from Gifts.
    if (done.gift) await this.giftMailer.send(orderId).catch((err) => this.logger.error(`Gift ${orderId} not sent: ${(err as Error).message}`));
    await this.sendReceipt(orderId).catch((err) => this.logger.error(`Receipt for ${orderId} not queued: ${(err as Error).message}`));
  }

  private async markFailed(orderId: string) {
    await prisma.order.updateMany({ where: { id: orderId, status: 'PENDING' }, data: { status: 'FAILED' } });
  }

  private async sendReceipt(orderId: string) {
    const order = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { user: { select: { name: true, email: true, timeZone: true } }, coupon: { select: { code: true } }, subscriptionPeriod: { include: { mandate: { select: { status: true, priceMinor: true } } } }, gift: true, items: { include: { course: { select: { slug: true, title: true } }, sale: { select: { name: true } } } } },
    });
    const first = order.items[0]?.course;
    const seats = order.items.reduce((n, i) => n + (i.seats ?? 0), 0);
    const period = order.subscriptionPeriod;
    const until = period?.endsAt ? formatInZone(period.endsAt, 'longDate', order.user.timeZone) : '';
    const invoice = await this.invoiceOf(orderId);
    const pdf = await invoicePdf(invoice, invoicePayment(order));
    const kind = invoice.kind === 'tax-invoice' ? 'invoice' : 'receipt';
    await this.notifications.sendEmail({
      to: order.user.email,
      template: 'purchase-receipt',
      attachments: [
        { filename: `Qademy-${kind}-${invoice.number.replace(/[^A-Za-z0-9-]+/g, '-')}.pdf`, contentType: 'application/pdf', contentBase64: Buffer.from(pdf).toString('base64') },
      ],
      data: {
        name: order.user.name,
        invoiceNumber: order.invoiceNumber,
        taxInvoiceNumber: invoice.kind === 'tax-invoice' ? invoice.number : null,
        gst: invoice.kind === 'tax-invoice' ? money(gstTotal(invoice.totals), order.currency) : null,
        gstRatePct: invoice.ratePct,
        paidAt: order.paidAt?.toISOString(),
        // The email shows the date in the buyer's time zone (FR-ACC-007); the attached invoice stays in IST.
        timeZone: order.user.timeZone,
        total: money(order.totalMinor, order.currency),
        paidWith: order.paymentDetail,
        items: period
          ? [{ title: subscriptionTitle(period.plan), price: money(order.totalMinor, order.currency) }]
          : order.items.map((i) => ({ title: i.seats ? `${i.course.title} (${seatCount(i.seats)})` : i.course.title, price: money(i.priceMinor, order.currency) })),
        // FR-PAY-008: what a subscription payment gives.
        access: period ? period.mandate?.status === 'ACTIVE' ? `Your subscription is paid for until ${until}. It then renews automatically for ${money(period.mandate.priceMinor, order.currency)}, unless you cancel before that day. We email you before each charge.` : `Your subscription is paid for until ${until}. It doesn’t renew by itself: we remind you before it ends.` : order.gift ? `We have emailed your gift to ${order.gift.recipientEmail}. You can see when it is accepted, or send it again, under Gifts.` : seats ? 'Your seats are ready. Invite your people under Qademy Business and choose their courses.' : null,
        ...(order.gift ? { action: 'See your gifts' } : seats ? { action: 'Give out the seats' } : {}),
        coupon: order.coupon ? { code: order.coupon.code, discount: money(couponPart(order.items.map((i) => ({ ...i, by: discountBy(i) }))), order.currency) } : null,
        // FR-ADM-007: what sales took off, one line for each sale.
        sales: [...new Set(order.items.filter((i) => i.sale).map((i) => i.sale!.name))].map((name) => ({
          name,
          discount: money(order.items.filter((i) => i.sale?.name === name).reduce((n, i) => n + i.discountMinor, 0), order.currency),
        })),
        learnUrl: period ? `${appUrl()}/subscribe` : order.gift ? `${appUrl()}/gifts` : seats ? `${appUrl()}/business` : first && order.items.length === 1 ? `${appUrl()}/learn/${first.slug}` : `${appUrl()}/my-learning`,
        ordersUrl: `${appUrl()}/purchases`,
      },
    });
  }
}

/** How a test checkout payment was made, worded like a real one ("UPI (PhonePe)", "Credit card", "Net banking (HDFC Bank)"). */
function sandboxPaidWith(how: Partial<SandboxPayment> = {}): PaidWith {
  switch (how.method) {
    case 'upi': {
      const app = UPI_APPS.find((a) => a.id === how.upiApp);
      return { method: 'upi', detail: app && app.id !== 'other' ? `UPI (${app.label})` : 'UPI' };
    }
    case 'card':
      return { method: 'card', detail: CARD_TYPES.find((c) => c.id === how.cardType)?.label ?? 'Card' };
    case 'netbanking': {
      const bank = NETBANKING_BANKS.find((b) => b.code === how.bank);
      return { method: 'netbanking', detail: bank ? `Net banking (${bank.label})` : 'Net banking' };
    }
    default:
      return UNKNOWN;
  }
}
