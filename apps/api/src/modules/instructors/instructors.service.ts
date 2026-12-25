import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, ServiceUnavailableException, BadGatewayException } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import {
  applicationProblems,
  INSTRUCTOR_TERMS_VERSION,
  InstructorErrorCode,
  payoutLabel,
  payoutProblems,
  type InstructorApplication,
  type InstructorStatus,
  type PayoutDetails,
  type SessionUser,
} from '@qademy/shared';
import { shareRates } from '../commerce/revenue-share.service';
import { NotificationsService } from '../notifications/notifications.service';
import { payoutProvider, savePayoutAccount } from './payout-provider';

const appUrl = () => (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');
const iso = (d: Date | null | undefined) => d?.toISOString() ?? null;

/**
 * Becoming an instructor (FR-INS-001). A learner with a verified email address accepts the Instructor Terms and gives
 * payout details; they get the instructor role at once (every course is still reviewed before it is published, and
 * identity and tax details are checked before the first payout, FR-ADM-009). Instructors change their payout details
 * here too; someone an admin made an instructor adds them the same way.
 *
 * The bank account number or UPI ID goes only to the payout provider; Qademy keeps its token and a masked label.
 */
@Injectable()
export class InstructorsService {
  private readonly logger = new Logger(InstructorsService.name);

  constructor(private readonly notifications: NotificationsService) {}

  async status(me: SessionUser): Promise<InstructorStatus> {
    const u = await prisma.user.findUniqueOrThrow({ where: { id: me.id }, select: { roles: true, emailVerifiedAt: true, instructorProfile: true, affiliate: { select: { userId: true } }, verification: { select: { status: true } } } });
    const instructor = u.roles.includes('INSTRUCTOR');
    const emailVerified = Boolean(u.emailVerifiedAt);
    const p = u.instructorProfile;
    const rates = await shareRates();
    return {
      instructor,
      affiliate: !!u.affiliate,
      canApply: !instructor && emailVerified,
      why: instructor ? null : emailVerified ? null : 'Confirm your email address before you apply. Ask Qademy support to send a new confirmation.',
      emailVerified,
      revenueShare: instructor ? { ...rates, STANDARD: p?.revenueSharePct ?? rates.STANDARD } : null,
      profile: p && {
        termsVersion: p.termsVersion,
        termsAcceptedAt: iso(p.termsAcceptedAt),
        termsCurrent: p.termsVersion === INSTRUCTOR_TERMS_VERSION,
        payoutMethod: p.payoutMethod,
        payoutLabel: p.payoutLabel,
        payoutHolder: p.payoutHolder,
        payoutUpdatedAt: iso(p.payoutUpdatedAt),
        verifiedAt: iso(p.verifiedAt),
        verification: u.verification?.status ?? null,
      },
    };
  }

  /** POST /api/instructor/apply: accept the terms, give payout details, and become an instructor. */
  async apply(me: SessionUser, body: Partial<InstructorApplication>): Promise<InstructorStatus> {
    const u = await prisma.user.findUniqueOrThrow({ where: { id: me.id }, select: { id: true, name: true, email: true, roles: true, emailVerifiedAt: true } });
    if (u.roles.includes('INSTRUCTOR'))
      throw new ConflictException({ code: InstructorErrorCode.ALREADY, message: 'You are already an instructor. Change your payout details from the instructor dashboard.' });
    if (!u.emailVerifiedAt)
      throw new ForbiddenException({ code: InstructorErrorCode.UNVERIFIED, message: 'Confirm your email address before you apply to teach.' });
    const details = this.check(body, true);
    const token = await this.save(u, details);

    const now = new Date();
    const fields = this.fields(details, token, now);
    await prisma.$transaction([
      prisma.instructorProfile.upsert({
        where: { userId: u.id },
        create: { userId: u.id, termsAcceptedAt: now, termsVersion: INSTRUCTOR_TERMS_VERSION, ...fields },
        update: { termsAcceptedAt: now, termsVersion: INSTRUCTOR_TERMS_VERSION, ...fields },
      }),
      prisma.user.update({ where: { id: u.id }, data: { roles: [...u.roles, 'INSTRUCTOR'] } }),
      prisma.auditLog.create({
        data: {
          actorId: u.id,
          action: 'instructor.apply',
          targetType: 'user',
          targetId: u.id,
          before: { roles: u.roles },
          after: { roles: [...u.roles, 'INSTRUCTOR'], termsVersion: INSTRUCTOR_TERMS_VERSION, payout: fields.payoutLabel } as Prisma.InputJsonValue,
        },
      }),
    ]);
    this.logger.log(`${u.id} became an instructor (${details.method})`);
    await this.mail(u.email, 'instructor-welcome', { name: u.name, payout: fields.payoutLabel, url: `${appUrl()}/instructor` }, u.id);
    return this.status(me);
  }

  /**
   * PUT /api/instructor/payout: an instructor gives new payout details (or their first, if an admin made them an
   * instructor). The terms are accepted again only when they have changed since this instructor last accepted them.
   * An affiliate who doesn't teach (FR-PAY-011) gives payout details without the Instructor Terms.
   */
  async changePayout(me: SessionUser, body: Partial<InstructorApplication>): Promise<InstructorStatus> {
    const u = await prisma.user.findUniqueOrThrow({ where: { id: me.id }, select: { id: true, name: true, email: true, roles: true, instructorProfile: true, affiliate: { select: { userId: true } } } });
    const teaches = u.roles.includes('INSTRUCTOR');
    if (!teaches && !u.affiliate)
      throw new ForbiddenException({ code: InstructorErrorCode.NOT_INSTRUCTOR, message: 'Only instructors have payout details. Apply to teach first.' });
    const p = u.instructorProfile;
    const termsNeeded = teaches && p?.termsVersion !== INSTRUCTOR_TERMS_VERSION;
    const details = this.check(body, termsNeeded);
    const token = await this.save(u, details);

    const now = new Date();
    const fields = this.fields(details, token, now);
    const terms = termsNeeded ? { termsAcceptedAt: now, termsVersion: INSTRUCTOR_TERMS_VERSION } : {};
    await prisma.$transaction([
      prisma.instructorProfile.upsert({
        where: { userId: u.id },
        create: { userId: u.id, ...terms, ...fields },
        update: { ...terms, ...fields },
      }),
      prisma.auditLog.create({
        data: {
          actorId: u.id,
          action: 'instructor.payout',
          targetType: 'user',
          targetId: u.id,
          before: { payout: p?.payoutLabel ?? null, ...(termsNeeded ? { termsVersion: p?.termsVersion ?? null } : {}) },
          after: { payout: fields.payoutLabel, ...(termsNeeded ? { termsVersion: INSTRUCTOR_TERMS_VERSION } : {}) },
        },
      }),
    ]);
    this.logger.log(`${u.id} changed their payout details (${details.method})`);
    await this.mail(u.email, 'payout-details-changed', { name: u.name, payout: fields.payoutLabel, before: p?.payoutLabel ?? null, url: `${appUrl()}/instructor/payout` }, u.id);
    return this.status(me);
  }

  /** The terms (when asked for) and the payout details, or 400 listing every problem. */
  private check(body: Partial<InstructorApplication>, terms: boolean): PayoutDetails {
    const problems = terms ? applicationProblems(body) : (payoutProblems(body).problems ?? []);
    if (problems.length) throw new BadRequestException({ code: InstructorErrorCode.INVALID, message: problems[0], problems });
    return payoutProblems(body).details!;
  }

  /** Send the details to the payout provider; 503 when payouts are off, 502 when the provider refuses. */
  private async save(u: { id: string; name: string; email: string }, details: PayoutDetails): Promise<string> {
    const provider = payoutProvider();
    if (!provider)
      throw new ServiceUnavailableException({ code: InstructorErrorCode.PAYOUT_PROVIDER, message: 'Payout details can’t be saved just now. Please try again later.' });
    try {
      return await savePayoutAccount(provider, u, details);
    } catch (err) {
      this.logger.error(`Payout details for ${u.id} were not saved: ${(err as Error).message}`);
      throw new BadGatewayException({
        code: InstructorErrorCode.PAYOUT_PROVIDER,
        message: 'Our payment partner couldn’t save these payout details. Check them, or try again in a moment.',
      });
    }
  }

  private fields(details: PayoutDetails, token: string, now: Date) {
    return {
      payoutAccountRef: token,
      payoutMethod: details.method,
      payoutLabel: payoutLabel(details),
      payoutHolder: details.method === 'BANK' ? details.holderName : null,
      payoutUpdatedAt: now,
    };
  }

  private async mail(to: string, template: string, data: Record<string, unknown>, id: string) {
    await this.notifications.sendEmail({ to, template, data }).catch((e: unknown) => this.logger.warn(`"${template}" email for ${id} was not queued: ${(e as Error).message}`));
  }
}
