import { randomBytes } from 'node:crypto';
import { BadGatewayException, BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { prisma, type Prisma, type SubscriptionMandate } from '@qademy/db';
import {
  DEFAULT_TIME_ZONE,
  formatInZone,
  graceEnd,
  RENEWAL_CHARGES,
  subscriptionTitle,
  type CheckoutReply,
  type PaymentResult,
  type SessionUser,
  type SubscriptionPlan,
} from '@qademy/shared';
import { NotificationsService } from '../notifications/notifications.service';
import { CommerceService } from './commerce.service';
import { REUSE_PENDING_MS } from './coupon-rules';
import { cancelRazorpaySubscription, createRazorpayPlan, createRazorpaySubscription, describePayment, isValidSubscriptionSignature, type RazorpayPayment } from './razorpay';

const appUrl = () => (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');
const rupees = (minor: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: minor % 100 ? 2 : 0 }).format(minor / 100);

/** Why an automatic renewal ended. */
type EndReason = 'cancelled' | 'unpaid' | 'account' | 'replaced' | 'gateway';

/** The parts of Razorpay's subscription events the site uses. */
interface SubscriptionEvent {
  event?: string;
  payload?: { subscription?: { entity?: { id?: string; current_end?: number | null } }; payment?: { entity?: RazorpayPayment } };
}

/**
 * Automatic renewal of subscriptions (FR-PAY-008), only for those who choose it. Each learner's permission is a
 * SubscriptionMandate, at the price they agreed to: a new price never changes it.
 *
 * With Razorpay it is a Razorpay subscription: Razorpay charges each period, tries a failed charge again on three more
 * days, and tells the webhook. Each charge becomes an order with its own invoice, once, however often Razorpay repeats
 * the event. In the sandbox the hourly check makes the charges.
 */
@Injectable()
export class RenewalsService {
  private readonly logger = new Logger(RenewalsService.name);

  constructor(
    private readonly commerce: CommerceService,
    private readonly notifications: NotificationsService,
  ) {
    commerce.onSubscriptionEvent = (event) => this.event(event as SubscriptionEvent);
  }

  /** Whether it can be chosen. Razorpay has to switch Subscriptions on for the account first, so it is a setting there. */
  available(): boolean {
    const gateway = this.commerce.gateway();
    return gateway === 'SANDBOX' || (gateway === 'RAZORPAY' && (process.env.RAZORPAY_SUBSCRIPTIONS ?? '').trim().toLowerCase() === 'on');
  }

  active(userId: string, db: Prisma.TransactionClient = prisma): Promise<SubscriptionMandate | null> {
    return db.subscriptionMandate.findFirst({ where: { userId, status: 'ACTIVE' }, orderBy: { activatedAt: 'desc' } });
  }

  /** Pay for the first period now, and let the next ones be charged automatically. */
  async checkout(user: SessionUser, plan: SubscriptionPlan, priceMinor: number): Promise<CheckoutReply> {
    const gateway = this.requireAvailable();
    const open = await prisma.order.findFirst({
      where: { userId: user.id, status: 'PENDING', gateway, totalMinor: priceMinor, subscriptionPeriod: { is: { plan, mandate: { is: { status: 'PENDING', startsAt: null } } } }, createdAt: { gt: new Date(Date.now() - REUSE_PENDING_MS) } },
      orderBy: { createdAt: 'desc' },
      include: { subscriptionPeriod: { include: { mandate: true } } },
    });
    if (open) return this.reply(user, open.subscriptionPeriod!.mandate!, open.id);
    const mandate = await this.open(user, plan, priceMinor, null);
    const order = await prisma.order.create({
      data: { userId: user.id, gateway, gatewayOrderRef: mandate.gatewayRef, subtotalMinor: priceMinor, totalMinor: priceMinor, currency: 'INR', subscriptionPeriod: { create: { plan, mandateId: mandate.id } } },
    });
    return this.reply(user, mandate, order.id);
  }

  /** Turn it on for a subscription that is already paid for: nothing is paid now, and the first charge is at its end. */
  async turnOn(user: SessionUser, plan: SubscriptionPlan, priceMinor: number, from: Date): Promise<CheckoutReply> {
    this.requireAvailable();
    const mandate = await this.open(user, plan, priceMinor, from);
    return this.reply(user, mandate, mandate.id);
  }

  /** The checkout's answer for turnOn: accepted with Razorpay's signature, or from the sandbox's button. */
  async confirm(user: SessionUser, input: { mandateId: string; outcome?: 'paid' | 'failed'; razorpayPaymentId?: string; razorpaySignature?: string }): Promise<PaymentResult> {
    const mandate = await prisma.subscriptionMandate.findFirst({ where: { id: input.mandateId, userId: user.id, startsAt: { not: null } } });
    if (!mandate) throw new NotFoundException({ code: 'RENEWAL_NOT_FOUND', message: 'There is nothing to confirm. Try again.' });
    const refused = () => new BadRequestException({ code: 'PAYMENT_NOT_VERIFIED', message: 'This payment could not be confirmed.' });
    if (mandate.gateway === 'SANDBOX') {
      if (this.commerce.gateway() !== 'SANDBOX' || !input.outcome) throw refused();
      if (input.outcome === 'failed') await prisma.subscriptionMandate.updateMany({ where: { id: mandate.id, status: 'PENDING' }, data: { status: 'ENDED', endedAt: new Date(), endReason: 'cancelled' } });
    } else {
      const secret = process.env.RAZORPAY_KEY_SECRET;
      if (!secret || !input.razorpayPaymentId || !input.razorpaySignature || !isValidSubscriptionSignature(input.razorpayPaymentId, mandate.gatewayRef!, input.razorpaySignature, secret)) throw refused();
    }
    if (input.outcome !== 'failed') await this.activate(mandate.id);
    const [now, sub] = await Promise.all([prisma.subscriptionMandate.findUniqueOrThrow({ where: { id: mandate.id } }), prisma.subscription.findUnique({ where: { userId: user.id } })]);
    return { orderId: mandate.id, status: now.status === 'ACTIVE' ? 'PAID' : 'FAILED', courses: [], invoiceNumber: null, subscribedUntil: sub?.accessUntil.toISOString() ?? null, giftTo: null };
  }

  /** A learner agreed to a renewal that starts later. One paid at once is made active with its first payment (extendSubscription). */
  private async activate(id: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.subscriptionMandate.updateMany({ where: { id, status: 'PENDING' }, data: { status: 'ACTIVE', activatedAt: new Date() } });
      if (!count) return;
      const { userId } = await tx.subscriptionMandate.findUniqueOrThrow({ where: { id } });
      const sub = await tx.subscription.findUnique({ where: { userId } });
      if (sub) await tx.subscription.update({ where: { userId }, data: { cancelledAt: null, graceUntil: graceEnd(sub.accessUntil) } });
    });
  }

  /**
   * End an automatic renewal, here and at the gateway. If the gateway can't be reached nothing is changed and this
   * throws, so nobody is told that charges have stopped when they haven't.
   */
  async stop(mandate: Pick<SubscriptionMandate, 'id' | 'userId' | 'gateway' | 'gatewayRef'>, reason: EndReason): Promise<void> {
    // Ended here first, so that Razorpay's own message about it isn't taken for news.
    const { count } = await prisma.subscriptionMandate.updateMany({ where: { id: mandate.id, status: 'ACTIVE' }, data: { status: 'ENDED', endedAt: new Date(), endReason: reason } });
    if (!count) return;
    if (mandate.gateway === 'RAZORPAY') {
      try {
        await cancelRazorpaySubscription(mandate.gatewayRef!);
      } catch (err) {
        this.logger.error(`Automatic renewal ${mandate.id} was not cancelled at Razorpay: ${(err as Error).message}`);
        await prisma.subscriptionMandate.update({ where: { id: mandate.id }, data: { status: 'ACTIVE', endedAt: null, endReason: null } });
        throw new BadGatewayException({ code: 'PAYMENT_GATEWAY_ERROR', message: 'We couldn’t stop the automatic renewal just now, so it is still on. Please try again in a few minutes.' });
      }
    }
    if (!(await this.active(mandate.userId))) await prisma.subscription.updateMany({ where: { userId: mandate.userId }, data: { graceUntil: null } });
    this.logger.log(`Automatic renewal ${mandate.id} ended: ${reason}`);
  }

  /** End a person's automatic renewal, if they have one: their account is being suspended or deleted. */
  async stopFor(userId: string): Promise<void> {
    const mandate = await this.active(userId);
    if (mandate) await this.stop(mandate, 'account');
  }

  /**
   * The hourly check: end renewals of accounts that were suspended or deleted, those not paid in time, and a second one
   * agreed to in another window; and make the sandbox's charges. One that fails is tried again the next hour.
   */
  async check(now = new Date()): Promise<{ charged: number; ended: number }> {
    const done = { charged: 0, ended: 0 };
    const rows = await prisma.subscriptionMandate.findMany({
      where: { status: 'ACTIVE' },
      orderBy: { activatedAt: 'desc' },
      include: { user: { select: { deletedAt: true, suspendedAt: true, subscription: true } } },
    });
    const seen = new Set<string>();
    for (const m of rows) {
      const { user } = m;
      const sub = user.subscription;
      const reason: EndReason | null = user.deletedAt || user.suspendedAt || !sub ? 'account' : seen.has(m.userId) ? 'replaced' : (sub.graceUntil ?? sub.accessUntil) <= now ? 'unpaid' : null;
      seen.add(m.userId);
      try {
        if (reason) {
          await this.stop(m, reason);
          done.ended++;
        } else if (m.gateway === 'SANDBOX' && this.commerce.gateway() === 'SANDBOX' && sub!.accessUntil <= now) {
          await this.charged(m, `sandbox_pay_${randomBytes(8).toString('hex')}`, { method: 'upi', detail: 'UPI (automatic renewal)' }, null);
          done.charged++;
        }
      } catch (err) {
        this.logger.error(`Automatic renewal ${m.id} could not be checked: ${(err as Error).message}`);
      }
    }
    return done;
  }

  /** A period was charged: an order of its own, paid once for each payment. */
  private async charged(m: SubscriptionMandate, paymentRef: string, paidWith: { method: string | null; detail: string | null }, gatewayEnd: Date | null): Promise<void> {
    const gatewayOrderRef = `${m.gatewayRef ?? m.id}:${paymentRef}`;
    const order =
      (await prisma.order.findUnique({ where: { gatewayOrderRef } })) ??
      (await prisma.order
        .create({ data: { userId: m.userId, gateway: m.gateway, gatewayOrderRef, subtotalMinor: m.priceMinor, totalMinor: m.priceMinor, currency: 'INR', subscriptionPeriod: { create: { plan: m.plan, mandateId: m.id } } } })
        // Razorpay sent the same event twice at once.
        .catch(async (err: { code?: string }) => {
          if (err.code !== 'P2002') throw err;
          return prisma.order.findUniqueOrThrow({ where: { gatewayOrderRef } });
        }));
    await this.commerce.fulfil(order.id, paymentRef, paidWith, gatewayEnd);
  }

  /** Razorpay's subscription events, whose signature CommerceService has checked. Unknown ones are ignored. */
  async event(e: SubscriptionEvent): Promise<void> {
    const entity = e.payload?.subscription?.entity;
    const m = entity?.id ? await prisma.subscriptionMandate.findUnique({ where: { gatewayRef: entity.id } }) : null;
    if (!m) return;
    switch (e.event) {
      case 'subscription.authenticated':
        if (m.startsAt) await this.activate(m.id);
        return;
      case 'subscription.charged': {
        const payment = e.payload?.payment?.entity;
        if (!payment?.id) return;
        if (payment.amount !== m.priceMinor || (payment.currency && payment.currency !== 'INR')) {
          this.logger.error(`Charge ${payment.id} of automatic renewal ${m.id} does not match its price; not fulfilled`);
          return;
        }
        const gatewayEnd = entity!.current_end ? new Date(entity!.current_end * 1000) : null;
        if (m.startsAt) await this.activate(m.id); // its "authenticated" event got lost
        else {
          // The first payment has an order already, from the checkout.
          const first = await prisma.order.findUnique({ where: { gatewayOrderRef: m.gatewayRef! } });
          if (first) {
            await this.commerce.fulfil(first.id, payment.id, describePayment(payment), gatewayEnd);
            if ((await prisma.order.findUniqueOrThrow({ where: { id: first.id } })).gatewayPaymentRef === payment.id) return;
          }
        }
        return this.charged(m, payment.id, describePayment(payment), gatewayEnd);
      }
      case 'subscription.pending':
        return this.failed(m);
      case 'subscription.halted':
      case 'subscription.paused':
      case 'subscription.cancelled':
      case 'subscription.completed':
        if (m.status !== 'ACTIVE') return;
        await this.stop(m, e.event === 'subscription.halted' ? 'unpaid' : 'gateway');
        return this.tell(m, 'subscription.renewal-off', 'Automatic renewal is off', 'Nothing more is charged. Your subscription ends when the time you paid for is over, unless you pay for more.');
    }
  }

  /** A charge failed: say so once; the courses stay open while Razorpay tries again. */
  private async failed(m: SubscriptionMandate): Promise<void> {
    const { count } = await prisma.subscriptionMandate.updateMany({ where: { id: m.id, status: 'ACTIVE', failedAt: null }, data: { failedAt: new Date() } });
    if (!count) return;
    const sub = await prisma.subscription.findUnique({ where: { userId: m.userId }, include: { user: { select: { name: true, email: true, timeZone: true } } } });
    if (!sub) return;
    const until = formatInZone(sub.graceUntil ?? sub.accessUntil, 'longDate', sub.user.timeZone ?? DEFAULT_TIME_ZONE);
    await this.tell(m, 'subscription.renewal-failed', 'Your subscription payment didn’t go through', `We’ll try again over the next days. Your courses stay open until ${until}.`);
    await this.notifications
      .sendEmail({ to: sub.user.email, template: 'subscription-renewal-failed', data: { name: sub.user.name, plan: subscriptionTitle(m.plan), price: rupees(m.priceMinor), until, url: `${appUrl()}/subscribe` } })
      .catch((e: unknown) => this.logger.warn(`"subscription-renewal-failed" email for ${m.userId} was not queued: ${(e as Error).message}`));
  }

  private async tell(m: SubscriptionMandate, type: string, title: string, body: string): Promise<void> {
    await prisma.notification.create({ data: { userId: m.userId, type, title, body, link: '/subscribe' } });
  }

  private requireAvailable(): 'RAZORPAY' | 'SANDBOX' {
    const gateway = this.commerce.gateway();
    if (!gateway || !this.available()) throw new ConflictException({ code: 'AUTO_RENEWAL_UNAVAILABLE', message: 'Automatic renewal isn’t available just now. You can still pay for one period.' });
    return gateway;
  }

  /** A mandate waiting for the learner, with its Razorpay subscription. A plan made before for the same price is used again. */
  private async open(user: SessionUser, plan: SubscriptionPlan, priceMinor: number, startsAt: Date | null): Promise<SubscriptionMandate> {
    const gateway = this.requireAvailable();
    const m = await prisma.subscriptionMandate.create({ data: { userId: user.id, plan, priceMinor, gateway, startsAt } });
    if (gateway === 'SANDBOX') return prisma.subscriptionMandate.update({ where: { id: m.id }, data: { gatewayRef: `sandbox_sub_${m.id}` } });
    const subscribe = (planId: string) => createRazorpaySubscription({ planId, totalCount: RENEWAL_CHARGES[plan], startAt: startsAt, notes: { mandateId: m.id } });
    const newPlan = () => createRazorpayPlan({ yearly: plan === 'ANNUAL', name: `Qademy ${subscriptionTitle(plan)}`, amountMinor: priceMinor });
    try {
      const known = (await prisma.subscriptionMandate.findFirst({ where: { gateway, plan, priceMinor, gatewayPlanRef: { not: null } }, orderBy: { createdAt: 'desc' } }))?.gatewayPlanRef;
      let planId = known ?? (await newPlan());
      let ref: string;
      try {
        ref = await subscribe(planId);
      } catch (err) {
        if (!known) throw err;
        planId = await newPlan(); // the keys now belong to another Razorpay account, or to its live mode
        ref = await subscribe(planId);
      }
      return await prisma.subscriptionMandate.update({ where: { id: m.id }, data: { gatewayRef: ref, gatewayPlanRef: planId } });
    } catch (err) {
      this.logger.error(`Razorpay subscription for ${m.id} failed: ${(err as Error).message}`);
      await prisma.subscriptionMandate.delete({ where: { id: m.id } });
      throw new BadGatewayException({ code: 'PAYMENT_GATEWAY_ERROR', message: "We couldn't start the payment. Please try again in a moment." });
    }
  }

  private reply(user: SessionUser, m: SubscriptionMandate, orderId: string): CheckoutReply {
    return {
      orderId,
      gateway: m.gateway as CheckoutReply['gateway'],
      amountMinor: m.startsAt ? 0 : m.priceMinor,
      currency: 'INR',
      courses: [],
      subscription: subscriptionTitle(m.plan),
      giftTo: null,
      coupon: null,
      razorpay: m.gateway === 'RAZORPAY' ? { keyId: process.env.RAZORPAY_KEY_ID!, subscriptionId: m.gatewayRef! } : undefined,
      renewal: { mandateId: m.id, plan: m.plan, priceMinor: m.priceMinor, from: m.startsAt?.toISOString() ?? null },
      prefill: { name: user.name, email: user.email },
    };
  }
}
