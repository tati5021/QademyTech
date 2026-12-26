import { BadRequestException, ConflictException, Injectable, Logger } from '@nestjs/common';
import { prisma, type AuthProvider } from '@qademy/db';
import { AuthErrorCode, OAUTH_PROVIDER_NAMES, type OAuthErrorCode, type OAuthProviderId, type SocialSignupPending } from '@qademy/shared';
import { NotificationsService } from '../notifications/notifications.service';
import type { OAuthProfile } from './oauth-providers';
import { SESSION_USER_FIELDS, toSessionUser } from './session.service';
import { track } from '../../product-events';

const appUrl = () => (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');
const dbProvider = (p: OAuthProviderId) => p.toUpperCase() as AuthProvider;

/** A new person's provider account, kept in a signed cookie while they finish signing up. */
export interface PendingSignup extends SocialSignupPending {
  providerAccountId: string;
}

export type SignInOutcome = { userId: string } | { pending: PendingSignup } | { error: OAuthErrorCode };

export interface SocialSignupDetails {
  firstName: string;
  lastName: string;
  country: string;
  marketingOptIn: boolean;
}

/**
 * Sign-up and log-in with Google, LinkedIn or GitHub (FR-ACC-002).
 *  - A provider account already linked to a Qademy account signs into it.
 *  - Otherwise, a verified email that matches a Qademy account links the provider account to it and signs in (the
 *    provider has checked that the person owns the email). An unverified email is never used.
 *  - Otherwise the person is new: they confirm their name and country and accept the Terms (as with email sign-up,
 *    FR-ACC-001) before the account is created. Its email counts as verified. It has no password: they log in with
 *    the provider (password reset treats such accounts like unknown emails).
 */
@Injectable()
export class OAuthService {
  private readonly logger = new Logger(OAuthService.name);

  constructor(private readonly notifications: NotificationsService) {}

  async signIn(profile: OAuthProfile): Promise<SignInOutcome> {
    const key = { provider: dbProvider(profile.provider), providerAccountId: profile.providerAccountId };
    const linked = await prisma.oAuthAccount.findUnique({
      where: { provider_providerAccountId: key },
      select: { user: { select: { id: true, deletedAt: true, suspendedAt: true } } },
    });
    if (linked) return linked.user.deletedAt || linked.user.suspendedAt ? { error: 'ACCOUNT_UNAVAILABLE' } : { userId: linked.user.id };

    if (!profile.email) return { error: 'NO_VERIFIED_EMAIL' };
    const user = await prisma.user.findFirst({
      where: { email: { equals: profile.email, mode: 'insensitive' } },
      select: { id: true, deletedAt: true, suspendedAt: true, emailVerifiedAt: true },
    });
    if (user) {
      if (user.deletedAt || user.suspendedAt) return { error: 'ACCOUNT_UNAVAILABLE' };
      await prisma.oAuthAccount.create({ data: { ...key, userId: user.id } }).catch((e: { code?: string }) => {
        if (e.code !== 'P2002') throw e; // linked at the same moment by another tab
      });
      if (!user.emailVerifiedAt) await prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
      this.logger.log(`${OAUTH_PROVIDER_NAMES[profile.provider]} linked to account ${user.id}`);
      return { userId: user.id };
    }

    return {
      pending: {
        provider: profile.provider,
        providerName: OAUTH_PROVIDER_NAMES[profile.provider],
        providerAccountId: profile.providerAccountId,
        email: profile.email,
        firstName: profile.firstName.slice(0, 60),
        lastName: profile.lastName.slice(0, 60),
      },
    };
  }

  /** Create the account for a new person who signed in with a provider. */
  async completeSignup(pending: PendingSignup, d: SocialSignupDetails): Promise<Parameters<typeof toSessionUser>[0]> {
    const name = `${d.firstName.trim()} ${d.lastName.trim()}`.trim();
    if (!name) throw new BadRequestException({ code: 'NAME_REQUIRED', message: 'Enter your name.' });
    const key = { provider: dbProvider(pending.provider), providerAccountId: pending.providerAccountId };
    const taken = await prisma.user.findFirst({ where: { email: { equals: pending.email, mode: 'insensitive' } }, select: { id: true } });
    const linked = await prisma.oAuthAccount.findUnique({ where: { provider_providerAccountId: key }, select: { id: true } });
    if (taken || linked) {
      throw new ConflictException({ code: AuthErrorCode.EMAIL_TAKEN, message: `An account with this email already exists. Log in with ${pending.providerName} instead.` });
    }
    const now = new Date();
    try {
      const user = await prisma.user.create({
        data: {
          email: pending.email,
          name,
          emailVerifiedAt: now,
          country: d.country,
          marketingOptIn: d.marketingOptIn,
          termsAcceptedAt: now,
          accounts: { create: key },
        },
        select: SESSION_USER_FIELDS,
      });
      this.logger.log(`New account ${user.id} (${pending.providerName})`);
      track('signed_up', user.id, { with: pending.providerName });
      await this.notifications
        .sendEmail({ to: user.email, template: 'welcome', data: { name: user.name, coursesUrl: `${appUrl()}/courses`, learningUrl: `${appUrl()}/my-learning` } })
        .catch((e: unknown) => this.logger.warn(`Welcome email for ${user.id} was not queued: ${(e as Error).message}`));
      return user;
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') {
        throw new ConflictException({ code: AuthErrorCode.EMAIL_TAKEN, message: `An account with this email already exists. Log in with ${pending.providerName} instead.` });
      }
      throw err;
    }
  }
}
