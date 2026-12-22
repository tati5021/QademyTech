import { ForbiddenException, HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { hashPassword, prisma, verifyPassword } from '@qademy/db';
import { AuthErrorCode } from '@qademy/shared';
import { SESSION_USER_FIELDS, toSessionUser } from './session.service';

const MAX_FAILURES = 5;
const LOCK_MINUTES = 15;

/**
 * Email + password log-in (FR-ACC-001; log-in with Google, LinkedIn or GitHub is FR-ACC-002, in OAuthService).
 * Wrong email and wrong password get the same reply, and take about the same
 * time, so log-in can't be used to find out who is registered. After 5 failures for an email within 15 minutes,
 * further tries for it are refused until the window passes.
 * TODO: keep the failure counts in Redis once the API runs on more than one process.
 */
@Injectable()
export class AuthService {
  private readonly failures = new Map<string, { count: number; since: number }>();
  private dummyHash?: Promise<string>;

  async login(rawEmail: string, password: string): Promise<Parameters<typeof toSessionUser>[0]> {
    const email = rawEmail.trim().toLowerCase();
    this.assertNotLocked(email);

    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' }, deletedAt: null },
      select: { ...SESSION_USER_FIELDS, passwordHash: true, suspendedAt: true },
    });
    // Always run one hash check so unknown emails take as long as wrong passwords.
    this.dummyHash ??= hashPassword('qademy-timing-equaliser');
    const ok = await verifyPassword(password, user?.passwordHash ?? (await this.dummyHash));

    if (!user?.passwordHash || !ok) {
      this.recordFailure(email);
      throw new UnauthorizedException({ code: AuthErrorCode.INVALID_CREDENTIALS, message: 'The email or password is incorrect.' });
    }
    // Only someone who knows the password learns that the account is suspended (FR-ADM-001).
    if (user.suspendedAt) {
      throw new ForbiddenException({ code: AuthErrorCode.ACCOUNT_SUSPENDED, message: 'This account is suspended. Check your email for the reason, or contact Qademy support.' });
    }
    this.failures.delete(email);
    return { id: user.id, name: user.name, email: user.email, avatarUrl: user.avatarUrl, roles: user.roles, adminRole: user.adminRole, timeZone: user.timeZone, courseLanguages: user.courseLanguages, currency: user.currency, country: user.country, twoStepEnabledAt: user.twoStepEnabledAt };
  }

  private assertNotLocked(email: string) {
    const entry = this.failures.get(email);
    if (!entry) return;
    const unlockAt = entry.since + LOCK_MINUTES * 60 * 1000;
    if (Date.now() >= unlockAt) {
      this.failures.delete(email);
      return;
    }
    if (entry.count >= MAX_FAILURES) {
      const minutes = Math.ceil((unlockAt - Date.now()) / 60000);
      throw new HttpException(
        {
          code: AuthErrorCode.TOO_MANY_ATTEMPTS,
          retryAfterSeconds: minutes * 60,
          message: `Too many failed attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}, or reset your password.`,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private recordFailure(email: string) {
    const entry = this.failures.get(email);
    if (entry) entry.count += 1;
    else this.failures.set(email, { count: 1, since: Date.now() });
    // Keep the map from growing without bound.
    if (this.failures.size > 10_000) {
      const cutoff = Date.now() - LOCK_MINUTES * 60 * 1000;
      for (const [key, value] of this.failures) if (value.since < cutoff) this.failures.delete(key);
    }
  }
}
