import { createHash } from 'node:crypto';
import { ForbiddenException, HttpException, HttpStatus, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { hashPassword, needsRehash, prisma, verifyPassword } from '@qademy/db';
import { AuthErrorCode } from '@qademy/shared';
import { AttemptStore } from '../limits/attempt-store';
import { rateLimitsOn, visitorKey, waitText } from '../limits/rate-limit';
import { SESSION_USER_FIELDS, toSessionUser } from './session.service';

const WINDOW_MS = 15 * 60 * 1000;
/** Failures for one email, and from one address over every email (many people can share an address), in that time. */
const MAX_FAILURES = 5;
const MAX_FAILURES_PER_ADDRESS = 100;

/** Emails are hashed, so the counts in Redis don't name anyone. */
const emailKey = (email: string) => `login:email:${createHash('sha256').update(email.trim().toLowerCase()).digest('hex')}`;

/**
 * Email + password log-in (FR-ACC-001; log-in with Google, LinkedIn or GitHub is FR-ACC-002, in OAuthService).
 * Wrong email and wrong password get the same reply, and take about the same
 * time, so log-in can't be used to find out who is registered. After 5 failures for an email within 15 minutes,
 * further tries for it are refused until the window passes; after 100 from one address, so are all from there (NFR-003).
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private dummyHash?: Promise<string>;

  constructor(private readonly attempts: AttemptStore) {}

  /** `ip` is where the request came from. */
  async login(rawEmail: string, password: string, ip?: string): Promise<Parameters<typeof toSessionUser>[0]> {
    const email = rawEmail.trim().toLowerCase();
    const visitor = rateLimitsOn() ? visitorKey(ip) : null;
    const byEmail = emailKey(email);
    const byAddress = visitor && `login:address:${visitor}`;

    // Each try counts before the password is checked, so many sent at once can't all get through; one that turns out
    // not to be a wrong password is taken back.
    if (byAddress) await this.count(byAddress, MAX_FAILURES_PER_ADDRESS, (wait) => `Too many failed attempts from your network. Try again in ${wait}.`);
    await this.count(byEmail, MAX_FAILURES, (wait) => `Too many failed attempts. Try again in ${wait}, or reset your password.`);

    let user;
    let ok = false;
    try {
      user = await prisma.user.findFirst({
        where: { email: { equals: email, mode: 'insensitive' }, deletedAt: null },
        select: { ...SESSION_USER_FIELDS, passwordHash: true, suspendedAt: true },
      });
      // Always run one hash check so unknown emails take as long as wrong passwords.
      this.dummyHash ??= hashPassword('qademy-timing-equaliser');
      ok = await verifyPassword(password, user?.passwordHash ?? (await this.dummyHash));
    } catch (err) {
      await this.attempts.undo(byEmail);
      if (byAddress) await this.attempts.undo(byAddress);
      throw err;
    }

    if (!user?.passwordHash || !ok) {
      throw new UnauthorizedException({ code: AuthErrorCode.INVALID_CREDENTIALS, message: 'The email or password is incorrect.' });
    }
    await this.attempts.clear(byEmail);
    if (byAddress) await this.attempts.undo(byAddress);
    // Only someone who knows the password learns that the account is suspended (FR-ADM-001).
    if (user.suspendedAt) {
      throw new ForbiddenException({ code: AuthErrorCode.ACCOUNT_SUSPENDED, message: 'This account is suspended. Check your email for the reason, or contact Qademy support.' });
    }
    if (needsRehash(user.passwordHash)) await this.rehash(user.id, password, user.passwordHash);
    return { id: user.id, name: user.name, email: user.email, avatarUrl: user.avatarUrl, roles: user.roles, adminRole: user.adminRole, timeZone: user.timeZone, courseLanguages: user.courseLanguages, currency: user.currency, country: user.country, twoStepEnabledAt: user.twoStepEnabledAt };
  }

  /** Let an email log in again at once: its owner has set a new password from the emailed link (FR-ACC-004). */
  async unlock(email: string): Promise<void> {
    await this.attempts.clear(emailKey(email));
  }

  /**
   * Replace a hash made with older settings, now that the password is known, also where the password history keeps it.
   * Only the hash just checked is replaced, so a password changed meanwhile stays. The log-in goes on if this fails.
   */
  private async rehash(userId: string, password: string, old: string): Promise<void> {
    try {
      const passwordHash = await hashPassword(password);
      await prisma.$transaction([
        prisma.user.updateMany({ where: { id: userId, passwordHash: old }, data: { passwordHash } }),
        prisma.passwordHistory.updateMany({ where: { userId, passwordHash: old }, data: { passwordHash } }),
      ]);
    } catch (err) {
      this.logger.warn(`Could not renew a password hash: ${err instanceof Error ? err.message : err}`);
    }
  }

  private async count(key: string, max: number, message: (wait: string) => string) {
    const { count, resetMs } = await this.attempts.hit(key, WINDOW_MS);
    if (count <= max) return;
    throw new HttpException(
      { code: AuthErrorCode.TOO_MANY_ATTEMPTS, retryAfterSeconds: Math.max(1, Math.ceil(resetMs / 1000)), message: message(waitText(resetMs)) },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
