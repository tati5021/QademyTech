import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import {
  canPaySubscription,
  canTurnOnRenewal,
  DEFAULT_TIME_ZONE,
  EARNINGS_CURRENCY,
  formatInZone,
  HOUSE_INSTRUCTOR_EMAIL,
  monthOf,
  planPrice,
  renewalReminderDue,
  SUBSCRIPTION_LIMITS,
  SUBSCRIPTION_PLANS,
  SubscriptionErrorCode,
  subscriptionRulesProblems,
  subscriptionTitle,
  type CheckoutReply,
  type InstructorPrograms,
  type SessionUser,
  type SubscriptionCourse,
  type SubscriptionOffer,
  type SubscriptionPlan,
  type SubscriptionRules,
  type SubscriptionsBoard,
  type SubscriptionView,
} from '@qademy/shared';
import { openNow } from '../learning/access';
import { NotificationsService } from '../notifications/notifications.service';
import { CommerceService } from './commerce.service';
import { RenewalsService } from './renewals.service';
import { SubscriptionIncomeService } from './subscription-income.service';
import { subscriptionRules } from './subscription-rules';

const appUrl = () => (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');
const CHECK_EVERY_MS = 60 * 60 * 1000;
const DAY_MS = 86_400_000;
/** A course subscribers can join: published, paid, and put in by its instructor (FR-INS-012). */
const inCatalog = { status: 'PUBLISHED', inSubscription: true, priceMinor: { gt: 0 } } satisfies Prisma.CourseWhereInput;

/**
 * Subscriptions (FR-PAY-008, FR-PAY-009), the instructors' choice of courses for them and for platform-wide sales
 * (FR-INS-012), and Admin › Subscriptions. The rules are in @qademy/shared (subscriptions.ts).
 */
@Injectable()
export class SubscriptionsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SubscriptionsService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly commerce: CommerceService,
    private readonly income: SubscriptionIncomeService,
    private readonly renewals: RenewalsService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Every hour: split the month that has ended, see to the automatic renewals, and send the reminders that are due. All are safe to repeat. */
  onModuleInit() {
    const tick = () =>
      void this.income
        .settleDue()
        .then(() => this.renewals.check())
        .then(() => this.remind())
        .catch((e: unknown) => this.logger.error(`The subscription check failed: ${(e as Error).message}`));
    this.timer = setInterval(tick, CHECK_EVERY_MS);
    this.timer.unref();
    setTimeout(tick, 60_000).unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  // ------------------------------------------------------------------------------------------ learners

  async offer(user: SessionUser | null): Promise<SubscriptionOffer> {
    const gateway = this.commerce.gateway();
    const [rules, courses, mine] = await Promise.all([subscriptionRules(), this.catalog(), user ? this.view(user.id) : null]);
    return {
      open: rules.open && !!gateway && courses.length > 0,
      currency: EARNINGS_CURRENCY,
      plans: SUBSCRIPTION_PLANS.map((plan) => ({ plan, priceMinor: planPrice(rules, plan) })),
      courses,
      gateway,
      signedIn: !!user,
      autoRenewal: this.renewals.available(),
      mine,
    };
  }

  private async catalog(): Promise<SubscriptionCourse[]> {
    const rows = await prisma.course.findMany({
      where: inCatalog,
      orderBy: { title: 'asc' },
      select: { slug: true, title: true, level: true, instructor: { select: { name: true } }, category: { select: { name: true, parent: { select: { name: true } } } } },
    });
    return rows.map((c) => ({ slug: c.slug, title: c.title, level: c.level, instructor: c.instructor.name, category: c.category ? (c.category.parent?.name ?? c.category.name) : null }));
  }

  private async view(userId: string): Promise<SubscriptionView | null> {
    const [s, mandate] = await Promise.all([prisma.subscription.findUnique({ where: { userId } }), this.renewals.active(userId)]);
    if (!s) return null;
    const now = new Date();
    const active = (s.graceUntil ?? s.accessUntil) > now;
    const canPay = !(mandate && active) && canPaySubscription(s.accessUntil, now);
    return {
      plan: s.plan,
      startedAt: s.startedAt.toISOString(),
      accessUntil: s.accessUntil.toISOString(),
      active,
      cancelled: !!s.cancelledAt,
      canPay,
      renewal: mandate && active ? { priceMinor: mandate.priceMinor, chargeOn: s.accessUntil.toISOString(), failed: !!mandate.failedAt, openUntil: (s.graceUntil ?? s.accessUntil).toISOString() } : null,
      canTurnOnRenewal: active && !mandate && this.renewals.available() && canTurnOnRenewal(s.accessUntil, now),
      payFrom: canPay || (mandate && active) ? null : new Date(s.accessUntil.getTime() - SUBSCRIPTION_LIMITS.renewWithinDays * DAY_MS).toISOString(),
    };
  }

  /** Pay for a month or a year: the first, or the next one. `priceMinor` is the price the learner saw. */
  async checkout(user: SessionUser, plan: SubscriptionPlan, seenMinor: number, autoRenew = false): Promise<CheckoutReply> {
    const offer = await this.offer(user);
    if (!offer.open) throw new ConflictException({ code: SubscriptionErrorCode.CLOSED, message: 'Subscriptions aren’t on sale just now.' });
    if (offer.mine?.renewal) throw new ConflictException({ code: SubscriptionErrorCode.TOO_EARLY, message: 'Your subscription renews automatically, so there is nothing to pay now.' });
    if (autoRenew && offer.mine?.active) throw new ConflictException({ code: SubscriptionErrorCode.NO_RENEWAL, message: 'Your subscription is still running. Turn automatic renewal on under “Your subscription” instead.' });
    if (offer.mine && !offer.mine.canPay) {
      const from = formatInZone(offer.mine.payFrom!, 'date', user.timeZone ?? DEFAULT_TIME_ZONE);
      throw new ConflictException({ code: SubscriptionErrorCode.TOO_EARLY, message: `Your subscription is already paid ahead. You can pay for more from ${from}.` });
    }
    const { priceMinor } = offer.plans.find((p) => p.plan === plan)!;
    if (priceMinor !== seenMinor) throw new ConflictException({ code: 'PRICE_CHANGED', message: 'The price has just changed. Reload the page to see the new one.' });
    return autoRenew ? this.renewals.checkout(user, plan, priceMinor) : this.commerce.startSubscription(user, plan, priceMinor);
  }

  /** Turn automatic renewal on for the subscription they have, at today's price for its plan. Nothing is charged before it ends. */
  async turnOnRenewal(user: SessionUser, seenMinor: number): Promise<CheckoutReply> {
    const offer = await this.offer(user);
    if (!offer.open) throw new ConflictException({ code: SubscriptionErrorCode.CLOSED, message: 'Subscriptions aren’t on sale just now.' });
    if (!offer.mine?.canTurnOnRenewal) throw new ConflictException({ code: SubscriptionErrorCode.NO_RENEWAL, message: 'Automatic renewal can’t be turned on for your subscription just now.' });
    const { plan, accessUntil } = offer.mine;
    const { priceMinor } = offer.plans.find((p) => p.plan === plan)!;
    if (priceMinor !== seenMinor) throw new ConflictException({ code: 'PRICE_CHANGED', message: 'The price has just changed. Reload the page to see the new one.' });
    return this.renewals.turnOn(user, plan, priceMinor, new Date(accessUntil));
  }

  /**
   * FR-PAY-009: cancel (no more automatic charges, nor reminders to renew), or take that back, which doesn't turn
   * automatic renewal on again. The courses stay open until the paid time ends.
   */
  async setCancelled(user: SessionUser, cancelled: boolean): Promise<SubscriptionOffer> {
    const mandate = cancelled ? await this.renewals.active(user.id) : null;
    if (mandate) await this.renewals.stop(mandate, 'cancelled');
    const { count } = await prisma.subscription.updateMany({
      where: { userId: user.id, accessUntil: { gt: new Date() }, cancelledAt: cancelled ? null : { not: null } },
      data: { cancelledAt: cancelled ? new Date() : null },
    });
    const offer = await this.offer(user);
    if (!count && !mandate && !offer.mine?.active) throw new NotFoundException({ code: SubscriptionErrorCode.NONE, message: 'You have no running subscription.' });
    return offer;
  }

  /**
   * Remind learners whose subscription is about to end, and tell those whose subscription has ended (in the last week,
   * so an old one isn't announced late). Those who chose automatic renewal are told of the next charge instead. What was sent is recorded first, so each goes out once for each paid period.
   */
  async remind(now = new Date()): Promise<{ ending: number; ended: number; renewing: number }> {
    const sent = { ending: 0, ended: 0, renewing: 0 };
    const { open } = await subscriptionRules();
    const longest = new Date(now.getTime() + SUBSCRIPTION_LIMITS.renewWithinDays * DAY_MS);
    const rows = await prisma.subscription.findMany({
      where: { accessUntil: { gt: new Date(now.getTime() - 7 * DAY_MS), lte: longest }, user: { deletedAt: null, suspendedAt: null } },
      include: { user: { select: { name: true, email: true, timeZone: true, subscriptionMandates: { where: { status: 'ACTIVE' }, orderBy: { activatedAt: 'desc' }, take: 1 } } } },
    });
    for (const s of rows) {
      const ended = s.accessUntil <= now;
      const [mandate] = s.user.subscriptionMandates;
      if (ended && mandate) continue; // still open: its charge is on the way or being tried again
      const field = ended ? 'endedFor' : 'remindedFor';
      if (s[field]?.getTime() === s.accessUntil.getTime()) continue;
      if (!ended && ((!open && !mandate) || !renewalReminderDue({ plan: s.plan, accessUntil: s.accessUntil, cancelled: !!s.cancelledAt }, now))) continue;
      const { count } = await prisma.subscription.updateMany({
        where: { userId: s.userId, accessUntil: s.accessUntil, OR: [{ [field]: null }, { [field]: { not: s.accessUntil } }] },
        data: { [field]: s.accessUntil },
      });
      if (!count) continue;
      const until = formatInZone(s.accessUntil, 'longDate', s.user.timeZone ?? DEFAULT_TIME_ZONE);
      if (mandate) {
        const price = new Intl.NumberFormat('en-IN', { style: 'currency', currency: EARNINGS_CURRENCY, minimumFractionDigits: mandate.priceMinor % 100 ? 2 : 0 }).format(mandate.priceMinor / 100);
        await prisma.notification.create({ data: { userId: s.userId, type: 'subscription.renewing', title: `Your subscription renews on ${until}`, body: `${price} will be charged. If you don’t want that, cancel before that day.`, link: '/subscribe' } });
        await this.notifications
          .sendEmail({ to: s.user.email, template: 'subscription-renewing', data: { name: s.user.name, plan: subscriptionTitle(mandate.plan), price, until, url: `${appUrl()}/subscribe` } })
          .catch((e: unknown) => this.logger.warn(`"subscription-renewing" email for ${s.userId} was not queued: ${(e as Error).message}`));
        sent.renewing++;
        continue;
      }
      await prisma.notification.create({
        data: ended
          ? { userId: s.userId, type: 'subscription.ended', title: 'Your subscription has ended', body: 'Your progress is kept. Subscribe again to carry on where you left off.', link: '/subscribe' }
          : { userId: s.userId, type: 'subscription.ending', title: `Your subscription ends on ${until}`, body: 'It doesn’t renew by itself. Pay for the next period to keep your courses open.', link: '/subscribe' },
      });
      if (!ended) {
        await this.notifications
          .sendEmail({ to: s.user.email, template: 'subscription-ending', data: { name: s.user.name, plan: subscriptionTitle(s.plan), until, url: `${appUrl()}/subscribe` } })
          .catch((e: unknown) => this.logger.warn(`"subscription-ending" email for ${s.userId} was not queued: ${(e as Error).message}`));
      }
      sent[ended ? 'ended' : 'ending']++;
    }
    return sent;
  }

  // ------------------------------------------------------------------------------------------ instructors (FR-INS-012)

  async programs(me: SessionUser): Promise<InstructorPrograms> {
    const [rules, rows, days] = await Promise.all([
      subscriptionRules(),
      prisma.course.findMany({
        where: { instructorId: me.id, status: 'PUBLISHED', priceMinor: { gt: 0 } },
        orderBy: { title: 'asc' },
        select: {
          id: true,
          slug: true,
          title: true,
          priceMinor: true,
          currency: true,
          inSubscription: true,
          inSales: true,
          _count: { select: { enrollments: { where: { viaSubscription: true, userId: { not: me.id }, ...openNow() } } } },
        },
      }),
      this.income.learning(monthOf(new Date()), me.id),
    ]);
    return {
      open: rules.open,
      poolPct: rules.poolPct,
      courses: rows.map(({ id, _count, ...c }) => ({ ...c, subscribers: _count.enrollments, daysThisMonth: days.find((d) => d.courseId === id)?.days ?? 0 })),
    };
  }

  /** An instructor puts one of their courses in the subscription catalog or platform-wide sales, or takes it out. */
  async setProgram(me: SessionUser, slug: string, next: { inSubscription: boolean; inSales: boolean }): Promise<InstructorPrograms> {
    await this.choose(me, { slug, instructorId: me.id }, next);
    return this.programs(me);
  }

  private async choose(actor: SessionUser, where: Prisma.CourseWhereInput, next: { inSubscription: boolean; inSales: boolean }): Promise<void> {
    const course = await prisma.course.findFirst({ where: { ...where, status: 'PUBLISHED', priceMinor: { gt: 0 } }, select: { id: true, inSubscription: true, inSales: true } });
    if (!course) throw new NotFoundException({ code: SubscriptionErrorCode.UNKNOWN_COURSE, message: 'There is no such published, paid course of yours.' });
    const { id, ...before } = course;
    if (before.inSubscription === next.inSubscription && before.inSales === next.inSales) return;
    const after = { inSubscription: next.inSubscription, inSales: next.inSales };
    await prisma.$transaction([
      prisma.course.update({ where: { id }, data: after }),
      prisma.auditLog.create({ data: { actorId: actor.id, action: 'course.programs', targetType: 'Course', targetId: id, before, after } }),
    ]);
  }

  // ------------------------------------------------------------------------------------------ finance

  async board(): Promise<SubscriptionsBoard> {
    await this.income.settleDue();
    const now = new Date();
    const running = { accessUntil: { gt: now } };
    const [{ placeholder, ...rules }, plans, cancelled, renewing, courses, months, house] = await Promise.all([
      subscriptionRules(),
      prisma.subscription.groupBy({ by: ['plan'], where: running, _count: true }),
      prisma.subscription.count({ where: { ...running, cancelledAt: { not: null } } }),
      prisma.subscription.count({ where: { ...running, user: { subscriptionMandates: { some: { status: 'ACTIVE' } } } } }),
      prisma.course.count({ where: inCatalog }),
      this.income.months(now),
      prisma.course.findMany({
        where: { status: 'PUBLISHED', priceMinor: { gt: 0 }, instructor: { email: HOUSE_INSTRUCTOR_EMAIL } },
        orderBy: { title: 'asc' },
        select: { slug: true, title: true, inSubscription: true, inSales: true },
      }),
    ]);
    const active = (plan: SubscriptionPlan) => plans.find((p) => p.plan === plan)?._count ?? 0;
    return { rules, placeholder, currency: EARNINGS_CURRENCY, active: { MONTHLY: active('MONTHLY'), ANNUAL: active('ANNUAL') }, cancelled, renewing, courses, ...months, house };
  }

  /** Change the prices, the instructors' share, or whether subscriptions are on sale. Payments made keep what they had. */
  async setRules(admin: SessionUser, body: Partial<SubscriptionRules>): Promise<SubscriptionsBoard> {
    const problems = subscriptionRulesProblems(body);
    if (problems.length) throw new BadRequestException({ code: SubscriptionErrorCode.INVALID, message: problems[0], problems });
    const next: SubscriptionRules = { open: body.open!, monthlyMinor: body.monthlyMinor!, annualMinor: body.annualMinor!, poolPct: body.poolPct! };
    const { placeholder, ...before } = await subscriptionRules();
    if (placeholder || JSON.stringify(before) !== JSON.stringify(next)) {
      await prisma.$transaction([
        prisma.subscriptionSettings.upsert({ where: { id: 'subscriptions' }, create: { id: 'subscriptions', ...next }, update: next }),
        prisma.auditLog.create({ data: { actorId: admin.id, action: 'subscription-settings.update', targetType: 'SubscriptionSettings', targetId: 'subscriptions', before: { ...before }, after: { ...next } } }),
      ]);
      this.logger.log(`${admin.id} changed the subscription settings to ${JSON.stringify(next)}`);
    }
    return this.board();
  }

  /** Qademy's own courses have no instructor to opt in, so finance does it. */
  async setHouse(admin: SessionUser, slug: string, next: { inSubscription: boolean; inSales: boolean }): Promise<SubscriptionsBoard> {
    await this.choose(admin, { slug, instructor: { email: HOUSE_INSTRUCTOR_EMAIL } }, next);
    return this.board();
  }
}
