import { prisma, type Prisma } from '@qademy/db';
import { DEFAULT_SUBSCRIPTION_RULES, subscriptionPeriodEnd, type SubscriptionPlan, type SubscriptionRules } from '@qademy/shared';

/** The subscription settings in force (Admin › Subscriptions), and whether they are still the placeholders. */
export async function subscriptionRules(db: Prisma.TransactionClient = prisma): Promise<SubscriptionRules & { placeholder: boolean }> {
  const s = await db.subscriptionSettings.findUnique({ where: { id: 'subscriptions' } });
  return s
    ? { open: s.open, monthlyMinor: s.monthlyMinor, annualMinor: s.annualMinor, poolPct: s.poolPct, placeholder: false }
    : { ...DEFAULT_SUBSCRIPTION_RULES, placeholder: true };
}

/**
 * A subscription payment came in: add its period to the learner's subscription, in the payment's transaction. It starts
 * when the time already paid for ends, or now. A payment that was taken always counts, also one paid twice by mistake.
 */
export async function extendSubscription(tx: Prisma.TransactionClient, userId: string, orderId: string, plan: SubscriptionPlan, paidAt: Date): Promise<{ startsAt: Date; endsAt: Date }> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`subscription:${userId}`}))`;
  const before = await tx.subscription.findUnique({ where: { userId } });
  const running = !!before && before.accessUntil > paidAt;
  const startsAt = running ? before.accessUntil : paidAt;
  const endsAt = subscriptionPeriodEnd(startsAt, plan);
  await tx.subscription.upsert({
    where: { userId },
    create: { userId, plan, startedAt: paidAt, accessUntil: endsAt },
    update: { plan, accessUntil: endsAt, cancelledAt: null, ...(running ? {} : { startedAt: paidAt }) },
  });
  await tx.subscriptionPeriod.update({ where: { orderId }, data: { startsAt, endsAt } });
  return { startsAt, endsAt };
}
