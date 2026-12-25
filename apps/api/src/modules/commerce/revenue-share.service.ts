import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import {
  commissionOf,
  DEFAULT_SHARE_RATES,
  HOUSE_INSTRUCTOR_EMAIL,
  RevenueShareErrorCode,
  SALE_KINDS,
  sharePctFor,
  sharePctProblem,
  gstFromInclusive,
  splitFundedSale,
  splitSale,
  type RevenueShareSettings,
  type SessionUser,
  type ShareRates,
} from '@qademy/shared';
import { ACTIVE_AFFILIATE, affiliateProgram } from './affiliate-rules';
import { NotificationsService } from '../notifications/notifications.service';

const appUrl = () => (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');
/** How many sales Admin › Revenue share shows. */
const LATEST_SALES = 20;

/** The shares in force. */
export async function shareRates(db: Prisma.TransactionClient = prisma): Promise<ShareRates> {
  const rates = { ...DEFAULT_SHARE_RATES };
  for (const r of await db.revenueShareRate.findMany()) rates[r.kind] = r.instructorPct;
  return rates;
}

/**
 * Split each course of an order that is being paid, in the same transaction (FR-PAY-007). `tax` gives the GST in each
 * item's price, from the invoice, at `ratePct`. Who taught the course is kept too: it can be handed to someone else
 * later. A discount Qademy pays (a sale or a platform coupon, FR-ADM-007) doesn't lower the instructor's share: it is
 * worked out on the full price. An affiliate's commission (FR-PAY-011) comes out of Qademy's part; a link suspended
 * since the checkout started no longer counts.
 */
export async function recordSplits(
  tx: Prisma.TransactionClient,
  items: { id: string; courseId: string; priceMinor: number; saleKind: keyof ShareRates; qademyFundedMinor?: number; affiliateId?: string | null }[],
  tax: number[],
  ratePct = 0,
): Promise<void> {
  const rates = await shareRates(tx);
  const commissionPct = items.some((i) => i.affiliateId) ? (await affiliateProgram(tx)).commissionPct : 0;
  for (const [i, item] of items.entries()) {
    const { instructor } = await tx.course.findUniqueOrThrow({
      where: { id: item.courseId },
      select: { instructor: { select: { id: true, email: true, instructorProfile: { select: { revenueSharePct: true } } } } },
    });
    const house = instructor.email === HOUSE_INSTRUCTOR_EMAIL;
    const linked = !!item.affiliateId && item.affiliateId !== instructor.id && !!(await tx.affiliate.findFirst({ where: { userId: item.affiliateId, ...ACTIVE_AFFILIATE }, select: { userId: true } }));
    const saleKind = item.affiliateId && !linked ? 'STANDARD' : item.saleKind;
    const sharePct = house ? 0 : sharePctFor(saleKind, rates, instructor.instructorProfile?.revenueSharePct ?? null);
    const funded = item.qademyFundedMinor ?? 0;
    const full = item.priceMinor + funded;
    const fullTax = tax[i] ? (({ cgstMinor, sgstMinor }) => cgstMinor + sgstMinor)(gstFromInclusive(full, ratePct)) : 0;
    const split = funded > 0 ? splitFundedSale(item.priceMinor, tax[i], sharePct, full, fullTax) : splitSale(item.priceMinor, tax[i], sharePct);
    const commissionMinor = linked ? commissionOf(item.priceMinor, tax[i], commissionPct) : 0;
    await tx.orderItem.update({
      where: { id: item.id },
      data: {
        instructorId: house ? null : instructor.id,
        sharePct,
        ...split,
        ...(linked ? { commissionPct, commissionMinor, platformShareMinor: split.platformShareMinor - commissionMinor } : item.affiliateId ? { saleKind, affiliateId: null } : {}),
      },
    });
  }
}

/** The revenue share settings (FR-PAY-007), kept by finance and super admins. Changes apply to sales paid from then on. */
@Injectable()
export class RevenueShareService {
  private readonly logger = new Logger(RevenueShareService.name);

  constructor(private readonly notifications: NotificationsService) {}

  async settings(): Promise<RevenueShareSettings> {
    const [rates, instructors, sales] = await Promise.all([
      shareRates(),
      prisma.user.findMany({
        where: { roles: { has: 'INSTRUCTOR' }, deletedAt: null, email: { not: HOUSE_INSTRUCTOR_EMAIL } },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        select: { id: true, name: true, email: true, instructorProfile: { select: { revenueSharePct: true, termsAcceptedAt: true } } },
      }),
      prisma.orderItem.findMany({
        where: { sharePct: { not: null }, order: { paidAt: { not: null } } },
        orderBy: [{ order: { paidAt: 'desc' } }, { id: 'asc' }],
        take: LATEST_SALES,
        include: { order: { select: { paidAt: true, invoiceNumber: true, currency: true } }, course: { select: { title: true } }, instructor: { select: { name: true } } },
      }),
    ]);
    return {
      rates,
      instructors: instructors.map((u) => ({ id: u.id, name: u.name, email: u.email, ownPct: u.instructorProfile?.revenueSharePct ?? null, acceptedTerms: !!u.instructorProfile?.termsAcceptedAt })),
      sales: sales.map((s) => ({
        id: s.id,
        paidAt: s.order.paidAt!.toISOString(),
        receiptNumber: s.order.invoiceNumber,
        course: s.course.title,
        instructor: s.instructor?.name ?? null,
        kind: s.saleKind,
        sharePct: s.sharePct!,
        priceMinor: s.priceMinor,
        taxMinor: s.taxMinor,
        instructorShareMinor: s.instructorShareMinor,
        commissionMinor: s.commissionMinor,
        platformShareMinor: s.platformShareMinor,
        currency: s.order.currency,
      })),
    };
  }

  /** Change the shares for every instructor. */
  async setRates(admin: SessionUser, next: ShareRates): Promise<RevenueShareSettings> {
    for (const kind of SALE_KINDS) this.check(next[kind]);
    await prisma.$transaction(async (tx) => {
      const before = await shareRates(tx);
      if (SALE_KINDS.every((k) => before[k] === next[k])) return;
      const after = Object.fromEntries(SALE_KINDS.map((k) => [k, next[k]]));
      for (const kind of SALE_KINDS) {
        await tx.revenueShareRate.upsert({ where: { kind }, create: { kind, instructorPct: next[kind] }, update: { instructorPct: next[kind] } });
      }
      await tx.auditLog.create({ data: { actorId: admin.id, action: 'revenue-share.update', targetType: 'RevenueShare', targetId: 'rates', before, after } });
      this.logger.log(`${admin.id} changed the revenue share to ${JSON.stringify(after)}`);
    });
    return this.settings();
  }

  /** Agree a share with one instructor (null: back to the standard one). They are told by email. Nobody sets their own. */
  async setOwn(admin: SessionUser, userId: string, pct: number | null): Promise<RevenueShareSettings> {
    if (pct !== null) this.check(pct);
    if (userId === admin.id) throw new ForbiddenException({ code: RevenueShareErrorCode.OWN_SHARE, message: 'You can’t change your own share. Another finance admin or a super admin has to.' });
    const u = await prisma.user.findFirst({
      where: { id: userId, roles: { has: 'INSTRUCTOR' }, deletedAt: null, email: { not: HOUSE_INSTRUCTOR_EMAIL } },
      select: { name: true, email: true, instructorProfile: { select: { revenueSharePct: true, termsAcceptedAt: true } } },
    });
    if (!u) throw new NotFoundException({ code: RevenueShareErrorCode.NOT_INSTRUCTOR, message: 'There is no such instructor.' });
    if (!u.instructorProfile?.termsAcceptedAt) throw new ConflictException({ code: RevenueShareErrorCode.NO_TERMS, message: `${u.name} hasn’t accepted the Instructor Terms yet, so no share can be agreed with them.` });
    const before = u.instructorProfile.revenueSharePct;
    if (before !== pct) {
      await prisma.$transaction([
        prisma.instructorProfile.update({ where: { userId }, data: { revenueSharePct: pct } }),
        prisma.auditLog.create({ data: { actorId: admin.id, action: 'instructor.revenue-share', targetType: 'user', targetId: userId, before: { sharePct: before }, after: { sharePct: pct } } }),
      ]);
      const { STANDARD } = await shareRates();
      const [was, now] = [before ?? STANDARD, pct ?? STANDARD];
      if (was !== now)
        await this.notifications
          .sendEmail({ to: u.email, template: 'revenue-share-changed', data: { name: u.name, before: was, now, url: `${appUrl()}/instructor/payout` } })
          .catch((e: unknown) => this.logger.warn(`"revenue-share-changed" email for ${userId} was not queued: ${(e as Error).message}`));
    }
    return this.settings();
  }

  private check(pct: unknown) {
    const problem = sharePctProblem(pct);
    if (problem) throw new BadRequestException({ code: RevenueShareErrorCode.INVALID, message: problem });
  }
}
