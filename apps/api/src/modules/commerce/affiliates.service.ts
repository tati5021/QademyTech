import { randomInt } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { prisma } from '@qademy/db';
import {
  AFFILIATE_CODE,
  AFFILIATE_LIMITS,
  AFFILIATE_TERMS_VERSION,
  AffiliateErrorCode as Code,
  affiliateProgramProblems,
  affiliateTarget,
  suspendReasonProblem,
  type AffiliateHome,
  type AffiliateLinkParts,
  type AffiliateProgram,
  type AffiliatesBoard,
  type SessionUser,
} from '@qademy/shared';
import { NotificationsService } from '../notifications/notifications.service';
import { ACTIVE_AFFILIATE, affiliateProgram, commissionsOf } from './affiliate-rules';

const appUrl = () => (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');
/** No letters or digits that look alike. */
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const newCode = () => Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
const monthAgo = () => new Date(Date.now() - 30 * 86_400_000);
/** Search engines, and apps that fetch a link to show a preview of it. They aren't counted. */
const ROBOT = /bot\b|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|embedly|curl|wget/i;
const isStaff = (u: SessionUser) => u.canReview || u.canManageUsers || u.canVerifyInstructors || u.canViewAudit;

/** The affiliate program (FR-PAY-011): joining, following links, and Admin › Affiliates. */
@Injectable()
export class AffiliatesService {
  private readonly logger = new Logger(AffiliatesService.name);

  constructor(private readonly notifications: NotificationsService) {}

  // ------------------------------------------------------------------------------------------ the affiliate

  async home(me: SessionUser): Promise<AffiliateHome> {
    const [program, u] = await Promise.all([
      affiliateProgram(),
      prisma.user.findUniqueOrThrow({ where: { id: me.id }, select: { emailVerifiedAt: true, affiliate: true } }),
    ]);
    const a = u.affiliate;
    const why = isStaff(me) ? 'Qademy staff can’t be affiliates.' : u.emailVerifiedAt ? null : 'Confirm your email address before you join.';
    if (!a) return { site: appUrl(), program, canJoin: !why, why, affiliate: null };
    const [clicks, sold] = await Promise.all([
      prisma.affiliateClick.count({ where: { affiliateId: me.id, createdAt: { gt: monthAgo() } } }),
      prisma.orderItem.aggregate({ where: commissionsOf(me.id), _count: true, _sum: { commissionMinor: true } }),
    ]);
    const termsCurrent = a.termsVersion === AFFILIATE_TERMS_VERSION;
    return {
      site: appUrl(),
      program,
      canJoin: !why && !termsCurrent,
      why,
      affiliate: {
        code: a.code,
        joinedAt: a.joinedAt.toISOString(),
        termsCurrent,
        suspended: a.suspendedAt ? { at: a.suspendedAt.toISOString(), reason: a.suspendedReason ?? '' } : null,
        clicks,
        sales: sold._count,
        commissionMinor: sold._sum.commissionMinor ?? 0,
      },
    };
  }

  /** For the button on course pages. */
  async link(me: SessionUser): Promise<AffiliateLinkParts> {
    const a = await prisma.affiliate.findFirst({ where: { userId: me.id, termsVersion: AFFILIATE_TERMS_VERSION, ...ACTIVE_AFFILIATE }, select: { code: true } });
    return { site: appUrl(), code: a?.code ?? null };
  }

  /** Accept the Affiliate Terms and get a code; or accept a new version of them. */
  async join(me: SessionUser, accepted: { acceptTerms?: unknown; termsVersion?: unknown }): Promise<AffiliateHome> {
    const home = await this.home(me);
    if (home.why) throw new ForbiddenException({ code: Code.CANNOT_JOIN, message: home.why });
    if (accepted.acceptTerms !== true) throw new BadRequestException({ code: Code.TERMS, message: 'Accept the Affiliate Terms to continue.' });
    if (accepted.termsVersion !== AFFILIATE_TERMS_VERSION) throw new BadRequestException({ code: Code.TERMS, message: 'The Affiliate Terms have changed. Reload the page, read the new version and accept it.' });
    if (home.affiliate?.termsCurrent) return home;
    for (let left = 5; ; left--) {
      try {
        await prisma.$transaction([
          prisma.affiliate.upsert({ where: { userId: me.id }, create: { userId: me.id, code: newCode(), termsVersion: AFFILIATE_TERMS_VERSION }, update: { termsVersion: AFFILIATE_TERMS_VERSION } }),
          prisma.auditLog.create({ data: { actorId: me.id, action: 'affiliate.join', targetType: 'user', targetId: me.id, after: { termsVersion: AFFILIATE_TERMS_VERSION } } }),
        ]);
        return this.home(me);
      } catch (e) {
        // The code is taken, or they clicked twice: either way another try settles it.
        if ((e as { code?: string }).code !== 'P2002' || !left) throw e;
      }
    }
  }

  /** Someone followed a link: where to send them, and the click to remember (none when the link doesn't count). */
  /** How long a click still counts for, in milliseconds; 0 for one that is unknown, too old or of a suspended affiliate. */
  async clickTimeLeft(id: string): Promise<number> {
    const [click, { windowDays }] = await Promise.all([prisma.affiliateClick.findFirst({ where: { id, affiliate: ACTIVE_AFFILIATE }, select: { createdAt: true } }), affiliateProgram()]);
    return click ? Math.max(0, click.createdAt.getTime() + windowDays * 86_400_000 - Date.now()) : 0;
  }

  async follow(code: string, path: string, agent: string): Promise<{ url: string; click: { id: string; days: number } | null }> {
    const target = affiliateTarget(path);
    const url = `${appUrl()}${target}`;
    if (!AFFILIATE_CODE.test(code) || !agent || ROBOT.test(agent)) return { url, click: null };
    const a = await prisma.affiliate.findFirst({ where: { code, ...ACTIVE_AFFILIATE }, select: { userId: true } });
    if (!a) return { url, click: null };
    const [click, { windowDays }] = await Promise.all([prisma.affiliateClick.create({ data: { affiliateId: a.userId, path: target } }), affiliateProgram()]);
    return { url, click: { id: click.id, days: windowDays } };
  }

  // ------------------------------------------------------------------------------------------ Admin › Affiliates

  async board(): Promise<AffiliatesBoard> {
    const sold = { affiliateId: { not: null }, commissionPct: { not: null }, order: { status: { in: ['PAID' as const, 'PARTIALLY_REFUNDED' as const] } } };
    const [program, rows, count, sales, clicks] = await Promise.all([
      affiliateProgram(),
      prisma.affiliate.findMany({ orderBy: { joinedAt: 'desc' }, take: AFFILIATE_LIMITS.listed, include: { user: { select: { name: true, email: true } } } }),
      prisma.affiliate.count(),
      prisma.orderItem.groupBy({ by: ['affiliateId'], where: sold, _count: true, _sum: { priceMinor: true, commissionMinor: true } }),
      prisma.affiliateClick.groupBy({ by: ['affiliateId'], where: { createdAt: { gt: monthAgo() } }, _count: true }),
    ]);
    const of = new Map(sales.map((s) => [s.affiliateId!, s]));
    const clicked = new Map(clicks.map((c) => [c.affiliateId, c._count]));
    return {
      program,
      affiliates: rows
        .map((a) => ({
          id: a.userId,
          name: a.user.name,
          email: a.user.email,
          code: a.code,
          joinedAt: a.joinedAt.toISOString(),
          suspended: a.suspendedAt ? { at: a.suspendedAt.toISOString(), reason: a.suspendedReason ?? '' } : null,
          clicks: clicked.get(a.userId) ?? 0,
          sales: of.get(a.userId)?._count ?? 0,
          salesMinor: of.get(a.userId)?._sum.priceMinor ?? 0,
          commissionMinor: of.get(a.userId)?._sum.commissionMinor ?? 0,
        }))
        .sort((a, b) => b.commissionMinor - a.commissionMinor),
      totals: {
        affiliates: count,
        sales: sales.reduce((n, s) => n + s._count, 0),
        salesMinor: sales.reduce((n, s) => n + (s._sum.priceMinor ?? 0), 0),
        commissionMinor: sales.reduce((n, s) => n + (s._sum.commissionMinor ?? 0), 0),
      },
    };
  }

  /** Change the commission, the window or the TDS rate, for sales, links and payouts from now on. */
  async setProgram(admin: SessionUser, body: Partial<Record<keyof AffiliateProgram, unknown>>): Promise<AffiliatesBoard> {
    const problems = affiliateProgramProblems(body);
    if (problems.length) throw new BadRequestException({ code: Code.INVALID, message: problems[0], problems });
    const next = { commissionPct: body.commissionPct, windowDays: body.windowDays, tdsBasisPoints: body.tdsBasisPoints } as AffiliateProgram;
    const before = await affiliateProgram();
    if (before.commissionPct !== next.commissionPct || before.windowDays !== next.windowDays || before.tdsBasisPoints !== next.tdsBasisPoints) {
      await prisma.$transaction([
        prisma.affiliateSettings.upsert({ where: { id: 'affiliates' }, create: { id: 'affiliates', ...next }, update: next }),
        prisma.auditLog.create({ data: { actorId: admin.id, action: 'affiliate-settings.update', targetType: 'AffiliateSettings', targetId: 'affiliates', before: { ...before }, after: { ...next } } }),
      ]);
      this.logger.log(`${admin.id} changed the affiliate program to ${JSON.stringify(next)}`);
    }
    return this.board();
  }

  /** Suspend an affiliate's links (what they earned stays theirs), or let them count again. The affiliate is told. */
  async setSuspended(admin: SessionUser, userId: string, suspended: boolean, reason: unknown): Promise<AffiliatesBoard> {
    if (userId === admin.id) throw new ForbiddenException({ code: Code.OWN, message: 'Another finance admin or a super admin has to decide on your own links.' });
    const problem = suspended ? suspendReasonProblem(reason) : null;
    if (problem) throw new BadRequestException({ code: Code.INVALID, message: problem });
    const a = await prisma.affiliate.findUnique({ where: { userId }, include: { user: { select: { name: true, email: true } } } });
    if (!a) throw new NotFoundException({ code: Code.NOT_FOUND, message: 'There is no such affiliate.' });
    const why = suspended ? (reason as string).trim() : null;
    const done = await prisma.affiliate.updateMany({ where: { userId, suspendedAt: suspended ? null : { not: null } }, data: { suspendedAt: suspended ? new Date() : null, suspendedReason: why } });
    if (!done.count) throw new ConflictException({ code: Code.INVALID, message: suspended ? 'These links are already suspended.' : 'These links aren’t suspended.' });
    const title = suspended ? 'Your affiliate links are suspended' : 'Your affiliate links count again';
    await prisma.$transaction([
      prisma.auditLog.create({ data: { actorId: admin.id, action: suspended ? 'affiliate.suspend' : 'affiliate.reinstate', targetType: 'user', targetId: userId, ...(suspended ? {} : { before: { reason: a.suspendedReason } }), after: { suspended, ...(why ? { reason: why } : {}) } } }),
      prisma.notification.create({ data: { userId, type: suspended ? 'affiliate.suspended' : 'affiliate.reinstated', title, body: why, link: '/affiliate' } }),
    ]);
    await this.notifications
      .sendEmail({ to: a.user.email, template: 'affiliate-status', data: { name: a.user.name, suspended, reason: why, url: `${appUrl()}/affiliate` } })
      .catch((e: unknown) => this.logger.warn(`"affiliate-status" email for ${userId} was not queued: ${(e as Error).message}`));
    return this.board();
  }
}
