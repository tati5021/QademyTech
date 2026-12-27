import { prisma, type Prisma } from '@qademy/db';
import { DEFAULT_SUBSCRIPTION_RULES, graceEnd, renewedPeriodEnd, type SubscriptionPlan, type SubscriptionRules } from '@qademy/shared';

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
 * One made through automatic renewal may come some days late, while a failed charge is tried again: its period still
 * starts where the last one ended. The first one makes the renewal active.
 */
export async function extendSubscription(tx: Prisma.TransactionClient, userId: string, orderId: string, plan: SubscriptionPlan, paidAt: Date, mandateId: string | null = null, gatewayEnd: Date | null = null): Promise<{ startsAt: Date; endsAt: Date }> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`subscription:${userId}`}))`;
  const before = await tx.subscription.findUnique({ where: { userId } });
  if (mandateId) {
    await tx.subscriptionMandate.updateMany({ where: { id: mandateId, status: 'PENDING' }, data: { status: 'ACTIVE', activatedAt: paidAt } });
    await tx.subscriptionMandate.updateMany({ where: { id: mandateId }, data: { failedAt: null } });
  }
  const renews = !!(await tx.subscriptionMandate.findFirst({ where: { userId, status: 'ACTIVE' }, select: { id: true } }));
  const running = !!before && (before.accessUntil > paidAt || (before.graceUntil ?? paidAt) > paidAt);
  const startsAt = running ? before.accessUntil : paidAt;
  const endsAt = renewedPeriodEnd(startsAt, plan, gatewayEnd);
  const graceUntil = renews ? graceEnd(endsAt) : null;
  await tx.subscription.upsert({
    where: { userId },
    create: { userId, plan, startedAt: paidAt, accessUntil: endsAt, graceUntil },
    update: { plan, accessUntil: endsAt, graceUntil, cancelledAt: null, ...(running ? {} : { startedAt: paidAt }) },
  });
  await tx.subscriptionPeriod.update({ where: { orderId }, data: { startsAt, endsAt } });
  return { startsAt, endsAt };
}
