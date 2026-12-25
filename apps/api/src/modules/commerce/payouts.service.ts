import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, ServiceUnavailableException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import {
  commissionPart,
  DEFAULT_PAYOUT_SETTINGS,
  EARNINGS_CURRENCY,
  holdReasonProblem,
  isMonth,
  monthLabel,
  monthOf,
  monthRange,
  nextRun,
  payoutRulesProblems,
  PayoutErrorCode,
  PAYOUTS_PER_PAGE,
  planPayout,
  runCutoff,
  tdsOf,
  tdsRateLabel,
  TRANSACTION_STATUSES,
  TRANSACTIONS_EXPORT_MAX,
  TRANSACTIONS_PER_PAGE,
  type AdminPayout,
  type AdminTransaction,
  type EarningsOverview,
  type InstructorBalance,
  type PayoutRules,
  type PayoutRunRow,
  type PayoutRunSummary,
  type PayoutsBoard,
  type PayoutStatus,
  type SessionUser,
  subscriptionTitle,
  type TransactionQuery,
  type TransactionsPage,
} from '@qademy/shared';
import { csvCell } from '../../csv';
import { isValidWebhookSignature } from './razorpay';
import { payoutProvider, payoutsAutoRun, razorpayxOutcome, sendPayout } from '../instructors/payout-provider';
import { affiliateProgram, commissionBefore, commissionsOf } from './affiliate-rules';
import { earnedBefore, SubscriptionIncomeService } from './subscription-income.service';
import { NotificationsService } from '../notifications/notifications.service';

const appUrl = () => (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');
const rupees = (minor: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: EARNINGS_CURRENCY, minimumFractionDigits: minor % 100 ? 2 : 0 }).format(minor / 100);
const day = (d: Date) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(d);

/** The payouts that count against a balance: paid, on their way or on hold. A failed one doesn't. */
const COMMITTED: PayoutStatus[] = ['PAID', 'PENDING', 'ON_HOLD'];
/** An instructor's sales (FR-PAY-007), paid before `before`. */
const soldBefore = (before: Date, instructorId: string): Prisma.OrderItemWhereInput => ({
  instructorId,
  sharePct: { not: null },
  order: { status: { in: ['PAID', 'PARTIALLY_REFUNDED'] }, currency: EARNINGS_CURRENCY, paidAt: { lt: before } },
});

/** How often the API looks whether a run is due. */
const CHECK_EVERY_MS = 30 * 60 * 1000;

type PayoutRow = Prisma.PayoutGetPayload<{ include: { instructor: { select: { id: true; name: true; email: true } } } }>;

/**
 * Payouts (FR-INS-020) and Admin › Payouts and transactions (FR-ADM-006).
 *
 * The run makes a payout for each instructor who is owed at least the minimum up to the end of the month, then sends
 * them through the payout provider (RazorpayX, or the local sandbox). Each step is safe to repeat: the month is the
 * run's key, each instructor's payout is made under a lock on them, and a payout is claimed before it is sent, with its
 * id as the provider's idempotency key.
 */
@Injectable()
export class PayoutsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PayoutsService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly notifications: NotificationsService,
    private readonly income: SubscriptionIncomeService,
  ) {}

  onModuleInit() {
    if (!payoutsAutoRun()) return;
    this.logger.log('The monthly payout run starts by itself on the payout day (PAYOUTS_AUTO_RUN).');
    const tick = () => void this.runIfDue().catch((e: unknown) => this.logger.error(`The payout run check failed: ${(e as Error).message}`));
    this.timer = setInterval(tick, CHECK_EVERY_MS);
    this.timer.unref();
    setTimeout(tick, 60_000).unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /** Start last month's run when its day has come and nobody started it. */
  async runIfDue(now = new Date()): Promise<void> {
    const rules = await this.rules();
    const next = nextRun(now, rules.payoutDay, monthOf(now), () => false);
    if (!next.due || (await prisma.payoutRun.findUnique({ where: { month: next.month } }))) return;
    try {
      await this.run(next.month, null);
    } catch (e) {
      if (!(e instanceof ConflictException)) throw e;
    }
  }

  // ------------------------------------------------------------------------------------------ rules

  async rules(): Promise<PayoutRules> {
    const s = await prisma.payoutSettings.findUnique({ where: { id: 'payouts' } });
    return s ? { minimumMinor: s.minimumMinor, tdsBasisPoints: s.tdsBasisPoints, payoutDay: s.payoutDay } : { ...DEFAULT_PAYOUT_SETTINGS };
  }

  async setRules(admin: SessionUser, body: Partial<PayoutRules>): Promise<PayoutsBoard> {
    const problems = payoutRulesProblems(body);
    if (problems.length) throw new BadRequestException({ code: PayoutErrorCode.INVALID, message: problems[0], problems });
    const next: PayoutRules = { minimumMinor: body.minimumMinor!, tdsBasisPoints: body.tdsBasisPoints!, payoutDay: body.payoutDay! };
    const before = await this.rules();
    if (before.minimumMinor !== next.minimumMinor || before.tdsBasisPoints !== next.tdsBasisPoints || before.payoutDay !== next.payoutDay) {
      await prisma.$transaction([
        prisma.payoutSettings.upsert({ where: { id: 'payouts' }, create: { id: 'payouts', ...next }, update: next }),
        prisma.auditLog.create({ data: { actorId: admin.id, action: 'payout-settings.update', targetType: 'PayoutSettings', targetId: 'payouts', before: { ...before }, after: { ...next } } }),
      ]);
      this.logger.log(`${admin.id} changed the payout rules to ${JSON.stringify(next)}`);
    }
    return this.board();
  }

  // ------------------------------------------------------------------------------------------ the board

  async board(page = 1, status: PayoutStatus | null = null): Promise<PayoutsBoard> {
    await this.income.settleDue(); // so the balances have every finished month's subscription earnings
    const now = new Date();
    const [rules, runs] = await Promise.all([this.rules(), prisma.payoutRun.findMany({ orderBy: { month: 'desc' }, take: 12 })]);
    const ran = new Set(runs.map((r) => r.month));
    // Runs older than the twelve shown are long done.
    const oldest = runs.at(-1)?.month;
    const next = nextRun(now, rules.payoutDay, monthOf(now), (m) => ran.has(m) || (runs.length === 12 && !!oldest && m < oldest));
    const cutoff = runCutoff(next.month);

    const where: Prisma.PayoutWhereInput = { currency: EARNINGS_CURRENCY, ...(status ? { status } : {}) };
    const total = await prisma.payout.count({ where });
    const pages = Math.max(1, Math.ceil(total / PAYOUTS_PER_PAGE));
    const at = Math.min(Math.max(1, page), pages);
    const [items, instructors, sums, starters] = await Promise.all([
      prisma.payout.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (at - 1) * PAYOUTS_PER_PAGE,
        take: PAYOUTS_PER_PAGE,
        include: { instructor: { select: { id: true, name: true, email: true } } },
      }),
      this.balances(cutoff, rules),
      prisma.payout.groupBy({ by: ['status'], where: { currency: EARNINGS_CURRENCY }, _sum: { amountMinor: true, tdsMinor: true } }),
      prisma.user.findMany({ where: { id: { in: runs.map((r) => r.startedById).filter((x): x is string => !!x) } }, select: { id: true, name: true } }),
    ]);
    const sum = (s: PayoutStatus) => sums.find((g) => g.status === s)?._sum;
    const names = new Map(starters.map((u) => [u.id, u.name]));
    return {
      currency: EARNINGS_CURRENCY,
      rules,
      nextRun: { ...next, cutoff: cutoff.toISOString() },
      automatic: payoutsAutoRun(),
      provider: payoutProvider(),
      runs: runs.map(
        (r): PayoutRunRow => ({
          month: r.month,
          startedAt: r.startedAt.toISOString(),
          finishedAt: r.finishedAt?.toISOString() ?? null,
          startedBy: r.startedById ? (names.get(r.startedById) ?? 'A former admin') : null,
          summary: (r.summary as PayoutRunSummary | null) ?? null,
        }),
      ),
      instructors,
      payouts: { items: items.map((p) => this.toAdmin(p)), total, page: at, pages, status },
      totals: {
        paidMinor: sum('PAID')?.amountMinor ?? 0,
        tdsMinor: sum('PAID')?.tdsMinor ?? 0,
        processingMinor: sum('PENDING')?.amountMinor ?? 0,
        heldMinor: sum('ON_HOLD')?.amountMinor ?? 0,
        owedMinor: instructors.reduce((n, i) => n + i.pendingMinor, 0),
      },
    };
  }

  /** Every instructor who earned or was paid: what they are owed now, and what a run up to `cutoff` would do. */
  private async balances(cutoff: Date, rules: PayoutRules): Promise<InstructorBalance[]> {
    const [all, upTo, payouts] = await Promise.all([
      earnedBefore(new Date('9999-01-01T00:00:00Z')),
      earnedBefore(cutoff),
      prisma.payout.groupBy({ by: ['instructorId', 'status'], where: { currency: EARNINGS_CURRENCY }, _sum: { amountMinor: true } }),
    ]);
    const ids = [...new Set([...all.keys(), ...payouts.map((g) => g.instructorId)])];
    const people = await prisma.user.findMany({
      where: { id: { in: ids } },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      select: { id: true, name: true, email: true, instructorProfile: { select: { payoutLabel: true, payoutAccountRef: true, verifiedAt: true, payoutsHeldAt: true, payoutsHoldReason: true } } },
    });
    const of = (earned: Map<string, number>, id: string) => earned.get(id) ?? 0;
    const paid = (id: string, statuses: PayoutStatus[]) => payouts.filter((g) => g.instructorId === id && statuses.includes(g.status)).reduce((n, g) => n + (g._sum.amountMinor ?? 0), 0);
    return people.map((u) => {
      const p = u.instructorProfile;
      const payableMinor = of(upTo, u.id) - paid(u.id, COMMITTED);
      const held = p?.payoutsHeldAt ? { reason: p.payoutsHoldReason, at: p.payoutsHeldAt.toISOString() } : null;
      const plan = planPayout({ payableMinor, minimumMinor: rules.minimumMinor, hasDetails: !!p?.payoutAccountRef, verified: !!p?.verifiedAt, held: !!held });
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        pendingMinor: of(all, u.id) - paid(u.id, ['PAID']),
        payableMinor,
        processingMinor: paid(u.id, ['PENDING', 'ON_HOLD']),
        payoutLabel: p?.payoutLabel ?? null,
        verified: !!p?.verifiedAt,
        held,
        next: plan.action === 'skip' ? plan.why : plan.action,
      };
    });
  }

  private toAdmin(p: PayoutRow): AdminPayout {
    return {
      id: p.id,
      instructor: p.instructor,
      createdAt: p.createdAt.toISOString(),
      sentAt: p.sentAt?.toISOString() ?? null,
      paidAt: p.paidAt?.toISOString() ?? null,
      periodStart: p.periodStart.toISOString(),
      periodEnd: p.periodEnd.toISOString(),
      amountMinor: p.amountMinor,
      commissionMinor: p.commissionMinor,
      tdsMinor: p.tdsMinor,
      netMinor: p.amountMinor - p.tdsMinor,
      status: p.status,
      destination: p.destination,
      runMonth: p.runMonth,
      providerRef: p.providerRef,
      failureReason: p.failureReason,
      hold: p.heldAt ? { reason: p.holdReason, by: p.heldById, at: p.heldAt.toISOString() } : null,
      canHold: p.status === 'PENDING' && !p.sentAt,
      canRelease: p.status === 'ON_HOLD' || (p.status === 'PENDING' && !p.sentAt),
    };
  }

  // ------------------------------------------------------------------------------------------ making payouts

  /**
   * The run for `month` (FR-INS-020): pay each instructor what they earned up to its end, less what is paid, on its way
   * or on hold, once that reaches the minimum. `admin` is null for the automatic run. A month runs once.
   */
  async run(month: string, admin: SessionUser | null): Promise<PayoutRunSummary> {
    if (!isMonth(month)) throw new BadRequestException({ code: PayoutErrorCode.BAD_MONTH, message: 'Give the month as 2026-11.' });
    if (month >= monthOf(new Date())) throw new BadRequestException({ code: PayoutErrorCode.MONTH_OPEN, message: `${monthLabel(month)} isn’t over yet. Its earnings are paid once it is.` });
    try {
      await prisma.payoutRun.create({ data: { month, startedById: admin?.id ?? null } });
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') throw new ConflictException({ code: PayoutErrorCode.ALREADY_RAN, message: `The payouts for ${monthLabel(month)} were already made.` });
      throw e;
    }
    if (admin) await prisma.auditLog.create({ data: { actorId: admin.id, action: 'payout.run', targetType: 'PayoutRun', targetId: month, after: { month } } });
    this.logger.log(`Payout run for ${month} started by ${admin?.id ?? 'the schedule'}`);

    const rules = await this.rules();
    const cutoff = runCutoff(month);
    const summary: PayoutRunSummary = { month, cutoff: cutoff.toISOString(), rules, paid: 0, sending: 0, held: 0, failed: 0, totalMinor: 0, tdsMinor: 0, skipped: [] };
    await this.income.settleDue();
    const earners = await earnedBefore(cutoff);
    const made: string[] = [];
    for (const instructorId of earners.keys()) {
      const r = await this.make(instructorId, cutoff, rules, month, null);
      if ('skipped' in r) {
        if (r.skipped.why !== 'NOTHING_DUE') summary.skipped.push(r.skipped);
        continue;
      }
      summary.totalMinor += r.amountMinor;
      summary.tdsMinor += r.tdsMinor;
      if (r.status === 'ON_HOLD') summary.held++;
      else made.push(r.id);
    }
    for (const id of made) {
      const status = await this.send(id);
      if (status === 'PAID') summary.paid++;
      else if (status === 'FAILED') summary.failed++;
      else summary.sending++;
    }
    await prisma.payoutRun.update({ where: { month }, data: { finishedAt: new Date(), summary: summary as unknown as Prisma.InputJsonValue } });
    this.logger.log(`Payout run for ${month}: ${summary.paid} paid, ${summary.sending} on their way, ${summary.held} on hold, ${summary.failed} failed, ${summary.skipped.length} not paid`);
    return summary;
  }

  /** Pay one instructor everything they are owed now, whatever the minimum: for after a failure or a released hold. */
  async payNow(admin: SessionUser, instructorId: string): Promise<PayoutsBoard> {
    if (instructorId === admin.id) throw new ForbiddenException({ code: PayoutErrorCode.OWN, message: 'You can’t pay yourself. Another finance admin or a super admin has to.' });
    const rules = await this.rules();
    const r = await this.make(instructorId, new Date(), { ...rules, minimumMinor: 1 }, null, admin.id);
    if ('skipped' in r) {
      const message = {
        NOTHING_DUE: 'This instructor isn’t owed anything just now.',
        NO_DETAILS: 'This instructor hasn’t given payout details yet.',
        NOT_VERIFIED: 'This instructor’s identity and tax details aren’t verified yet.',
        BELOW_MINIMUM: 'This instructor isn’t owed anything just now.',
      }[r.skipped.why];
      throw new ConflictException({ code: PayoutErrorCode.CANT_RELEASE, message });
    }
    await prisma.auditLog.create({ data: { actorId: admin.id, action: 'payout.create', targetType: 'user', targetId: instructorId, after: { payout: r.id, amountMinor: r.amountMinor, tdsMinor: r.tdsMinor, status: r.status } } });
    if (r.status === 'PENDING') await this.send(r.id);
    return this.board();
  }

  /**
   * Make one instructor's payout for earnings before `cutoff`, under a lock on them, so a run and a finance admin never
   * pay the same money twice. Held instructors get a payout on hold.
   */
  private async make(
    instructorId: string,
    cutoff: Date,
    rules: PayoutRules,
    runMonth: string | null,
    createdById: string | null,
  ): Promise<{ id: string; amountMinor: number; tdsMinor: number; status: PayoutStatus } | { skipped: PayoutRunSummary['skipped'][number] }> {
    const made = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`payout:${instructorId}`}))`;
      const u = await tx.user.findUnique({
        where: { id: instructorId },
        select: { name: true, instructorProfile: { select: { payoutAccountRef: true, payoutLabel: true, verifiedAt: true, payoutsHeldAt: true, payoutsHoldReason: true, payoutsHeldById: true } } },
      });
      if (!u) throw new NotFoundException({ code: PayoutErrorCode.NOT_INSTRUCTOR, message: 'There is no such instructor.' });
      const [earned, commission, program, committed, last, sold, learned, linked] = await Promise.all([
        earnedBefore(cutoff, instructorId, tx),
        commissionBefore(cutoff, instructorId, tx),
        affiliateProgram(tx),
        tx.payout.aggregate({ where: { instructorId, currency: EARNINGS_CURRENCY, status: { in: COMMITTED } }, _sum: { amountMinor: true, commissionMinor: true } }),
        tx.payout.findFirst({ where: { instructorId, currency: EARNINGS_CURRENCY, status: { in: COMMITTED } }, orderBy: { periodEnd: 'desc' }, select: { periodEnd: true } }),
        tx.orderItem.findFirst({ where: soldBefore(cutoff, instructorId), orderBy: { order: { paidAt: 'asc' } }, select: { order: { select: { paidAt: true } } } }),
        tx.subscriptionEarning.findFirst({ where: { instructorId, earnedAt: { lt: cutoff } }, orderBy: { earnedAt: 'asc' }, select: { earnedAt: true } }),
        tx.orderItem.findFirst({ where: commissionsOf(instructorId, { lt: cutoff }), orderBy: { order: { paidAt: 'asc' } }, select: { order: { select: { paidAt: true } } } }),
      ]);
      const p = u.instructorProfile;
      const payableMinor = (earned.get(instructorId) ?? 0) - (committed._sum.amountMinor ?? 0);
      const plan = planPayout({ payableMinor, minimumMinor: rules.minimumMinor, hasDetails: !!p?.payoutAccountRef, verified: !!p?.verifiedAt, held: !!p?.payoutsHeldAt });
      if (plan.action === 'skip') return { skipped: { instructorId, name: u.name, payableMinor, why: plan.why } };
      const first = [sold?.order.paidAt, learned?.earnedAt, linked?.order.paidAt].filter((d): d is Date => !!d).sort((a, b) => a.getTime() - b.getTime())[0];
      const periodStart = last && last.periodEnd < cutoff ? new Date(last.periodEnd.getTime() + 1000) : monthRange(monthOf(first ?? cutoff)).start;
      // Commission (FR-PAY-011) has its own TDS rate.
      const commissionMinor = commissionPart(payableMinor, commission.get(instructorId) ?? 0, committed._sum.commissionMinor ?? 0);
      const tdsMinor = tdsOf(payableMinor - commissionMinor, rules.tdsBasisPoints) + tdsOf(commissionMinor, program.tdsBasisPoints);
      const now = new Date();
      const payout = await tx.payout.create({
        data: {
          instructorId,
          amountMinor: payableMinor,
          tdsMinor,
          tdsBasisPoints: rules.tdsBasisPoints,
          commissionMinor,
          commissionTdsBasisPoints: commissionMinor ? program.tdsBasisPoints : 0,
          currency: EARNINGS_CURRENCY,
          periodStart,
          periodEnd: new Date(cutoff.getTime() - 1000),
          status: plan.action === 'hold' ? 'ON_HOLD' : 'PENDING',
          destination: p!.payoutLabel,
          runMonth,
          createdById,
          ...(plan.action === 'hold' ? { holdReason: p!.payoutsHoldReason, heldById: p!.payoutsHeldById, heldAt: now } : {}),
        },
      });
      return { id: payout.id, amountMinor: payout.amountMinor, tdsMinor: payout.tdsMinor, status: payout.status, email: plan.action === 'hold' };
    });
    if ('id' in made && made.email) await this.tell(made.id, 'payout-held');
    return made;
  }

  /**
   * Send a payout that is made and not yet sent. It is claimed first, so it is sent once even when two try. Without a
   * provider, or when the provider can't be reached, it stays unsent for a finance admin to send again.
   */
  async send(payoutId: string): Promise<PayoutStatus | 'UNSENT'> {
    const provider = payoutProvider();
    if (!provider) return 'UNSENT';
    const claimed = await prisma.payout.updateMany({ where: { id: payoutId, status: 'PENDING', sentAt: null }, data: { sentAt: new Date(), provider } });
    if (!claimed.count) return (await prisma.payout.findUnique({ where: { id: payoutId }, select: { status: true } }))?.status ?? 'UNSENT';
    const p = await prisma.payout.findUniqueOrThrow({
      where: { id: payoutId },
      include: { instructor: { select: { instructorProfile: { select: { payoutAccountRef: true, payoutMethod: true } } } } },
    });
    const account = p.instructor.instructorProfile;
    if (!account?.payoutAccountRef) return this.settle(p.id, 'FAILED', null, 'There were no payout details to send it to.');
    try {
      const sent = await sendPayout(account.payoutAccountRef, account.payoutMethod, p.id, p.amountMinor - p.tdsMinor, `Qademy payout ${monthOf(p.periodEnd)}`);
      if (sent.outcome === 'SENT') {
        await prisma.payout.update({ where: { id: p.id }, data: { providerRef: sent.ref } });
        return 'PENDING';
      }
      return this.settle(p.id, sent.outcome, sent.ref, sent.failureReason ?? null);
    } catch (e) {
      // Not sent: free it to be sent again (the provider's idempotency key stops a double payment).
      await prisma.payout.update({ where: { id: p.id }, data: { sentAt: null } });
      this.logger.error(`Payout ${p.id} was not sent: ${(e as Error).message}`);
      return 'UNSENT';
    }
  }

  /** A payout's end: paid (it now lowers the balance) or failed (the money stays in the balance). The instructor is told. */
  private async settle(payoutId: string, outcome: 'PAID' | 'FAILED', ref: string | null, failureReason: string | null): Promise<PayoutStatus> {
    const done = await prisma.payout.updateMany({
      where: { id: payoutId, status: 'PENDING' },
      data: outcome === 'PAID' ? { status: 'PAID', paidAt: new Date(), ...(ref ? { providerRef: ref } : {}) } : { status: 'FAILED', failureReason, ...(ref ? { providerRef: ref } : {}) },
    });
    if (done.count) {
      this.logger.log(`Payout ${payoutId} ${outcome === 'PAID' ? 'was paid' : `failed: ${failureReason}`}`);
      await this.tell(payoutId, outcome === 'PAID' ? 'payout-sent' : 'payout-failed');
    }
    return outcome;
  }

  /** POST /api/payouts/webhooks/razorpayx: payout.processed, payout.failed, payout.reversed, payout.rejected. */
  async webhook(rawBody: Buffer | undefined, signature: string | undefined): Promise<boolean> {
    const secret = process.env.RAZORPAYX_WEBHOOK_SECRET ?? process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) throw new ServiceUnavailableException({ code: 'WEBHOOK_NOT_CONFIGURED', message: 'Webhooks are not configured.' });
    if (!rawBody || !signature || !isValidWebhookSignature(rawBody, signature, secret)) return false;
    let event: { event?: string; payload?: { payout?: { entity?: { id?: string; status?: string; status_details?: { description?: string } } } } };
    try {
      event = JSON.parse(rawBody.toString('utf8'));
    } catch {
      return true;
    }
    const entity = event.payload?.payout?.entity;
    if (!event.event?.startsWith('payout.') || !entity?.id || !entity.status) return true;
    const p = await prisma.payout.findUnique({ where: { providerRef: `razorpayx:${entity.id}` }, select: { id: true } });
    if (!p) return true;
    const { outcome, failureReason } = razorpayxOutcome(entity.status, entity.status_details?.description);
    if (outcome !== 'SENT') await this.settle(p.id, outcome, null, failureReason ?? null);
    return true;
  }

  // ------------------------------------------------------------------------------------------ holding

  /** Hold a payout that is made and not yet sent; the instructor is told it is on hold, never why. */
  async hold(admin: SessionUser, payoutId: string, reason: unknown): Promise<PayoutsBoard> {
    const problem = holdReasonProblem(reason);
    if (problem) throw new BadRequestException({ code: PayoutErrorCode.REASON, message: problem });
    const p = await this.mine(admin, payoutId);
    const done = await prisma.payout.updateMany({
      where: { id: p.id, status: 'PENDING', sentAt: null },
      data: { status: 'ON_HOLD', holdReason: (reason as string).trim(), heldById: admin.id, heldAt: new Date(), releasedById: null, releasedAt: null },
    });
    if (!done.count) {
      throw new ConflictException({ code: PayoutErrorCode.CANT_HOLD, message: p.status === 'ON_HOLD' ? 'This payout is already on hold.' : 'This payout was already sent, so it can’t be held.' });
    }
    await prisma.auditLog.create({ data: { actorId: admin.id, action: 'payout.hold', targetType: 'Payout', targetId: p.id, before: { status: p.status }, after: { status: 'ON_HOLD', reason: (reason as string).trim() } } });
    await this.tell(p.id, 'payout-held');
    return this.board();
  }

  /** Release a payout on hold, or send again one that wasn't sent: it goes to the provider at once. */
  async release(admin: SessionUser, payoutId: string): Promise<PayoutsBoard> {
    const p = await this.mine(admin, payoutId);
    const done = await prisma.payout.updateMany({
      where: { id: p.id, OR: [{ status: 'ON_HOLD' }, { status: 'PENDING', sentAt: null }] },
      data: { status: 'PENDING', sentAt: null, ...(p.status === 'ON_HOLD' ? { releasedById: admin.id, releasedAt: new Date() } : {}) },
    });
    if (!done.count) throw new ConflictException({ code: PayoutErrorCode.CANT_RELEASE, message: 'This payout isn’t on hold or waiting to be sent.' });
    if (!payoutProvider()) {
      if (p.status === 'ON_HOLD') await prisma.payout.update({ where: { id: p.id }, data: { status: 'ON_HOLD', releasedById: null, releasedAt: null } });
      throw new ServiceUnavailableException({ code: PayoutErrorCode.PROVIDER, message: 'Payouts can’t be sent just now: no payout provider is set up.' });
    }
    if (p.status === 'ON_HOLD') {
      await prisma.auditLog.create({ data: { actorId: admin.id, action: 'payout.release', targetType: 'Payout', targetId: p.id, before: { status: 'ON_HOLD', reason: p.holdReason }, after: { status: 'PENDING' } } });
    }
    await this.send(p.id);
    return this.board();
  }

  /**
   * Hold an instructor's payouts (the run makes theirs on hold, and any not yet sent are held now), or release them
   * (and send any on hold).
   */
  async holdInstructor(admin: SessionUser, userId: string, held: boolean, reason: unknown): Promise<PayoutsBoard> {
    if (userId === admin.id) throw new ForbiddenException({ code: PayoutErrorCode.OWN, message: 'You can’t hold or release your own payouts. Another finance admin or a super admin has to.' });
    if (held) {
      const problem = holdReasonProblem(reason);
      if (problem) throw new BadRequestException({ code: PayoutErrorCode.REASON, message: problem });
    }
    const profile = await prisma.instructorProfile.findUnique({ where: { userId }, select: { payoutsHeldAt: true, payoutsHoldReason: true } });
    if (!profile) throw new NotFoundException({ code: PayoutErrorCode.NOT_INSTRUCTOR, message: 'There is no such instructor.' });
    if (!!profile.payoutsHeldAt === held) return this.board();
    const now = new Date();
    if (held) {
      const why = (reason as string).trim();
      const unsent = await prisma.payout.findMany({ where: { instructorId: userId, status: 'PENDING', sentAt: null }, select: { id: true } });
      await prisma.$transaction([
        prisma.instructorProfile.update({ where: { userId }, data: { payoutsHeldAt: now, payoutsHeldById: admin.id, payoutsHoldReason: why } }),
        prisma.payout.updateMany({ where: { id: { in: unsent.map((p) => p.id) }, status: 'PENDING', sentAt: null }, data: { status: 'ON_HOLD', holdReason: why, heldById: admin.id, heldAt: now } }),
        prisma.auditLog.create({ data: { actorId: admin.id, action: 'instructor.payouts-hold', targetType: 'user', targetId: userId, before: { held: false }, after: { held: true, reason: why, payoutsHeld: unsent.length } } }),
      ]);
      for (const p of unsent) await this.tell(p.id, 'payout-held');
      return this.board();
    }
    const onHold = await prisma.payout.findMany({ where: { instructorId: userId, status: 'ON_HOLD' }, select: { id: true } });
    const send = !!payoutProvider();
    await prisma.$transaction([
      prisma.instructorProfile.update({ where: { userId }, data: { payoutsHeldAt: null, payoutsHeldById: null, payoutsHoldReason: null } }),
      ...(send ? [prisma.payout.updateMany({ where: { id: { in: onHold.map((p) => p.id) }, status: 'ON_HOLD' }, data: { status: 'PENDING', sentAt: null, releasedById: admin.id, releasedAt: now } })] : []),
      prisma.auditLog.create({
        data: { actorId: admin.id, action: 'instructor.payouts-release', targetType: 'user', targetId: userId, before: { held: true, reason: profile.payoutsHoldReason }, after: { held: false, payoutsReleased: send ? onHold.length : 0 } },
      }),
    ]);
    if (send) for (const p of onHold) await this.send(p.id);
    return this.board();
  }

  /** A payout that isn't the admin's own. */
  private async mine(admin: SessionUser, payoutId: string) {
    const p = await prisma.payout.findUnique({ where: { id: payoutId } });
    if (!p) throw new NotFoundException({ code: PayoutErrorCode.NOT_FOUND, message: 'There is no such payout.' });
    if (p.instructorId === admin.id) throw new ForbiddenException({ code: PayoutErrorCode.OWN, message: 'You can’t hold or release your own payout. Another finance admin or a super admin has to.' });
    return p;
  }

  /**
   * Tell the instructor about their payout: always by email (they are about their money, FR-NOT-002), and on Qademy.
   * A hold says it is being checked, never why.
   */
  private async tell(payoutId: string, template: 'payout-sent' | 'payout-failed' | 'payout-held'): Promise<void> {
    try {
      const p = await prisma.payout.findUniqueOrThrow({ where: { id: payoutId }, include: { instructor: { select: { id: true, name: true, email: true, deletedAt: true } } } });
      if (p.instructor.deletedAt) return;
      const data = {
        name: p.instructor.name,
        amount: rupees(p.amountMinor),
        tds: rupees(p.tdsMinor),
        tdsRate: !p.commissionMinor
          ? tdsRateLabel(p.tdsBasisPoints)
          : p.commissionMinor === p.amountMinor
            ? tdsRateLabel(p.commissionTdsBasisPoints)
            : `${tdsRateLabel(p.tdsBasisPoints)} on course earnings, ${tdsRateLabel(p.commissionTdsBasisPoints)} on commission`,
        net: rupees(p.amountMinor - p.tdsMinor),
        destination: p.destination,
        period: `${day(p.periodStart)} to ${day(p.periodEnd)}`,
        reason: p.failureReason,
        url: `${appUrl()}/instructor/earnings`,
        detailsUrl: `${appUrl()}/instructor/payout`,
      };
      const title = {
        'payout-sent': `${data.net} is on its way to you`,
        'payout-failed': `Your payout of ${data.net} couldn’t be sent`,
        'payout-held': `Your payout of ${data.net} is on hold`,
      }[template];
      const body = {
        'payout-sent': `Your earnings of ${data.amount}, less ${data.tds} TDS, were sent to ${data.destination ?? 'your account'}.`,
        'payout-failed': `${data.reason ?? 'The bank or UPI app refused it.'} The money stays in your balance; check your payout details.`,
        'payout-held': 'Qademy is checking it before sending it. Contact Qademy support if you have questions.',
      }[template];
      await prisma.notification.create({ data: { userId: p.instructor.id, type: template.replace('-', '.'), title, body, link: template === 'payout-failed' ? '/instructor/payout' : '/instructor/earnings' } });
      await this.notifications.sendEmail({ to: p.instructor.email, template, data });
    } catch (e) {
      this.logger.warn(`"${template}" for payout ${payoutId} was not sent: ${(e as Error).message}`);
    }
  }

  // ------------------------------------------------------------------------------------------ transactions

  private transactionWhere(q: TransactionQuery): Prisma.OrderWhereInput {
    const and: Prisma.OrderWhereInput[] = [];
    if (q.status && (TRANSACTION_STATUSES as readonly string[]).includes(q.status)) and.push({ status: q.status as AdminTransaction['status'] });
    const text = (q.q ?? '').trim().slice(0, 100);
    if (text) {
      and.push({
        OR: [
          { id: text },
          { invoiceNumber: { contains: text, mode: 'insensitive' } },
          { gatewayPaymentRef: text },
          { gatewayOrderRef: text },
          { user: { email: { contains: text, mode: 'insensitive' } } },
          { user: { name: { contains: text, mode: 'insensitive' } } },
          { items: { some: { course: { title: { contains: text, mode: 'insensitive' } } } } },
        ],
      });
    }
    const dayStart = (d: string | undefined, plus = 0) => {
      if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
      const t = new Date(`${d}T00:00:00+05:30`);
      if (Number.isNaN(t.getTime())) return null;
      t.setUTCDate(t.getUTCDate() + plus);
      return t;
    };
    const from = dayStart(q.from);
    const to = dayStart(q.to, 1);
    if (from || to) and.push({ createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } });
    return and.length ? { AND: and } : {};
  }

  private static readonly ORDER_INCLUDE = {
    user: { select: { id: true, name: true, email: true } },
    coupon: { select: { code: true } },
    subscriptionPeriod: true,
    gift: { select: { orderId: true } },
    company: { select: { name: true } },
    items: { orderBy: { id: 'asc' }, include: { course: { select: { title: true } }, instructor: { select: { name: true } }, affiliate: { select: { name: true } }, sale: { select: { name: true } } } },
  } satisfies Prisma.OrderInclude;

  private toTransaction(o: Prisma.OrderGetPayload<{ include: typeof PayoutsService.ORDER_INCLUDE }>): AdminTransaction {
    const paid = o.status === 'PAID' || o.status === 'PARTIALLY_REFUNDED';
    // A subscription payment (FR-PAY-008): the instructors' pool, split by learning month by month, and the rest.
    const period = o.subscriptionPeriod;
    return {
      id: o.id,
      createdAt: o.createdAt.toISOString(),
      paidAt: o.paidAt?.toISOString() ?? null,
      status: o.status,
      receiptNumber: o.invoiceNumber,
      buyer: o.user,
      gateway: o.gateway,
      gatewayPaymentRef: o.gatewayPaymentRef,
      paymentDetail: o.paymentDetail,
      currency: o.currency,
      subtotalMinor: o.subtotalMinor,
      discountMinor: o.discountMinor,
      coupon: o.coupon?.code ?? null,
      taxMinor: o.taxMinor,
      totalMinor: o.totalMinor,
      instructorsMinor: paid ? o.items.reduce((n, i) => n + (i.sharePct === null ? 0 : i.instructorShareMinor), period?.poolMinor ?? 0) : 0,
      affiliatesMinor: paid ? o.items.reduce((n, i) => n + i.commissionMinor, 0) : 0,
      platformMinor: paid ? o.items.reduce((n, i) => n + (i.sharePct === null ? 0 : i.platformShareMinor), period ? period.netMinor - period.poolMinor : 0) : 0,
      subscription: period ? subscriptionTitle(period.plan) : null,
      gift: !!o.gift,
      company: o.company?.name ?? null,
      priceCountry: o.priceCountry,
      items: o.items.map((i) => ({
        course: i.course.title,
        instructor: i.instructor?.name ?? null,
        priceMinor: i.priceMinor,
        standardPriceMinor: i.standardPriceMinor,
        seats: i.seats,
        discountMinor: i.discountMinor,
        sale: i.sale?.name ?? null,
        taxMinor: i.taxMinor,
        sharePct: i.sharePct,
        instructorShareMinor: i.sharePct === null ? 0 : i.instructorShareMinor,
        // FR-PAY-011: only once paid; a link followed before a checkout that wasn't finished earned nothing.
        affiliate: i.commissionPct === null ? null : (i.affiliate?.name ?? 'A former affiliate'),
        commissionPct: i.commissionPct,
        commissionMinor: i.commissionMinor,
        platformShareMinor: i.sharePct === null ? 0 : i.platformShareMinor,
      })),
    };
  }

  /** Admin › Transactions (FR-ADM-006): every order, newest first, with the totals of the paid ones that match. */
  async transactions(q: TransactionQuery): Promise<TransactionsPage> {
    const where = this.transactionWhere(q);
    const paidWhere: Prisma.OrderWhereInput = { AND: [where, { status: { in: ['PAID', 'PARTIALLY_REFUNDED'] } }] };
    const [total, money, split, periods] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.aggregate({ where: paidWhere, _count: true, _sum: { totalMinor: true, taxMinor: true } }),
      prisma.orderItem.aggregate({ where: { order: paidWhere, sharePct: { not: null } }, _sum: { instructorShareMinor: true, commissionMinor: true, platformShareMinor: true } }),
      prisma.subscriptionPeriod.aggregate({ where: { order: paidWhere }, _sum: { netMinor: true, poolMinor: true } }),
    ]);
    const pages = Math.max(1, Math.ceil(total / TRANSACTIONS_PER_PAGE));
    const page = Math.min(Math.max(1, Math.floor(q.page ?? 1) || 1), pages);
    const rows = await prisma.order.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * TRANSACTIONS_PER_PAGE,
      take: TRANSACTIONS_PER_PAGE,
      include: PayoutsService.ORDER_INCLUDE,
    });
    return {
      items: rows.map((o) => this.toTransaction(o)),
      total,
      page,
      pages,
      totals: {
        paidCount: money._count,
        totalMinor: money._sum.totalMinor ?? 0,
        taxMinor: money._sum.taxMinor ?? 0,
        instructorsMinor: (split._sum.instructorShareMinor ?? 0) + (periods._sum.poolMinor ?? 0),
        affiliatesMinor: split._sum.commissionMinor ?? 0,
        platformMinor: (split._sum.platformShareMinor ?? 0) + (periods._sum.netMinor ?? 0) - (periods._sum.poolMinor ?? 0),
      },
    };
  }

  /** The matching transactions as CSV, one line per course bought (newest first, at most 10,000 orders). */
  async transactionsCsv(q: TransactionQuery): Promise<string> {
    const rows = await prisma.order.findMany({ where: this.transactionWhere(q), orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: TRANSACTIONS_EXPORT_MAX, include: PayoutsService.ORDER_INCLUDE });
    const amount = (minor: number) => (minor / 100).toFixed(2);
    const head = ['Order', 'Created (UTC)', 'Paid (UTC)', 'Status', 'Receipt', 'Buyer', 'Buyer email', 'Gateway', 'Payment', 'Payment id', 'Currency', 'Order total', 'Coupon', 'Course', 'Instructor', 'Price', 'Discount', 'Sale', 'GST', 'Share (%)', 'To instructor', 'To Qademy', 'Affiliate', 'To affiliate', 'Regional price for', 'Usual price', 'Seats', 'Company'];
    const lines = rows.flatMap((o) => {
      const t = this.toTransaction(o);
      const order = [t.id, t.createdAt, t.paidAt, t.status, t.receiptNumber, t.buyer.name, t.buyer.email, t.gateway, t.paymentDetail, t.gatewayPaymentRef, t.currency, amount(t.totalMinor), t.coupon].map(csvCell);
      const items = t.items.length ? t.items : [null];
      return items.map((i) =>
        [...order, ...(i ? [csvCell(t.gift ? `${i.course} (gift)` : i.course), csvCell(i.instructor ?? 'Qademy'), amount(i.priceMinor), amount(i.discountMinor), csvCell(i.sale), amount(i.taxMinor), i.sharePct ?? '', amount(i.instructorShareMinor), amount(i.platformShareMinor), csvCell(i.affiliate), i.affiliate === null ? '' : amount(i.commissionMinor), i.standardPriceMinor === null ? '' : csvCell(t.priceCountry), i.standardPriceMinor === null ? '' : amount(i.standardPriceMinor), i.seats ?? '', csvCell(t.company)] : t.subscription
            ? [csvCell(t.subscription), csvCell('By learning'), amount(t.totalMinor), amount(0), '', amount(t.taxMinor), o.subscriptionPeriod?.poolPct ?? '', amount(t.instructorsMinor), amount(t.platformMinor), '', '', '', '', '', '']
            : ['', '', '', '', '', '', '', '', '', '', '', '', '', '', ''])].join(','),
      );
    });
    return `\uFEFF${[head.map(csvCell).join(','), ...lines].join('\r\n')}\r\n`;
  }

  /** For Instructor › Earnings: when the next payout is, what it pays up to, and the rules. */
  async schedule(): Promise<EarningsOverview['schedule']> {
    const now = new Date();
    const rules = await this.rules();
    const last = (await prisma.payoutRun.findFirst({ orderBy: { month: 'desc' }, select: { month: true } }))?.month;
    const next = nextRun(now, rules.payoutDay, monthOf(now), (m) => !!last && m <= last);
    return { nextOn: next.on, paysUpTo: new Date(runCutoff(next.month).getTime() - 1000).toISOString(), minimumMinor: rules.minimumMinor, tdsBasisPoints: rules.tdsBasisPoints, commissionTdsBasisPoints: (await affiliateProgram()).tdsBasisPoints };
  }
}
