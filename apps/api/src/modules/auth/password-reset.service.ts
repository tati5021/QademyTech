import { createHash, randomBytes } from 'node:crypto';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { hashPassword, prisma, verifyPassword } from '@qademy/db';
import { failedPasswordRules, PASSWORD_HISTORY_DEPTH, PasswordErrorCode } from '@qademy/shared';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthService } from './auth.service';

const TOKEN_TTL_MINUTES = 30;
/** Ignore repeat requests for the same account within this window (the reply is the same either way). */
const RESEND_COOLDOWN_SECONDS = 60;

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const appUrl = () => (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');

/** "learner@qademy.test" -> "le•••••@qademy.test", so the reset page can confirm the account without exposing it. */
function maskEmail(email: string) {
  const [local, domain] = email.split('@');
  return `${local.slice(0, 2)}${'•'.repeat(Math.max(3, local.length - 2))}@${domain}`;
}

/**
 * Forgot-password flow (FR-ACC-004): request a one-time link by email, check it, set a new password.
 * The request step never reveals whether an account exists.
 */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly notifications: NotificationsService,
    private readonly auth: AuthService,
  ) {}

  async requestReset(rawEmail: string): Promise<void> {
    const email = rawEmail.trim().toLowerCase();
    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' }, deletedAt: null, suspendedAt: null },
      select: { id: true, email: true, name: true, passwordHash: true },
    });
    // Accounts that only use Google, LinkedIn or GitHub (FR-ACC-002) have no password to reset; treat them like unknown emails.
    if (!user?.passwordHash) return;

    const recent = await prisma.passwordResetToken.findFirst({
      where: { userId: user.id, createdAt: { gt: new Date(Date.now() - RESEND_COOLDOWN_SECONDS * 1000) } },
    });
    if (recent) return;

    const token = randomBytes(32).toString('base64url');
    await prisma.$transaction([
      // Only the newest link works.
      prisma.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } }),
      prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + TOKEN_TTL_MINUTES * 60 * 1000) },
      }),
    ]);

    await this.notifications.sendEmail({
      to: user.email,
      template: 'password-reset',
      data: { name: user.name, resetUrl: `${appUrl()}/reset-password?token=${token}`, expiresInMinutes: TOKEN_TTL_MINUTES },
    });
  }

  /** Whether a reset link can still be used, with the masked email it belongs to. */
  async checkToken(token: string): Promise<{ valid: boolean; email?: string }> {
    const record = await this.findUsableToken(token);
    return record ? { valid: true, email: maskEmail(record.user.email) } : { valid: false };
  }

  async resetPassword(token: string, password: string): Promise<void> {
    const failed = failedPasswordRules(password);
    if (failed.length) {
      throw new BadRequestException({ code: PasswordErrorCode.RULES, failed, message: 'The password does not meet the rules.' });
    }

    const record = await this.findUsableToken(token);
    if (!record) {
      throw new BadRequestException({ code: PasswordErrorCode.TOKEN_INVALID, message: 'This reset link has expired or was already used.' });
    }
    const { user } = record;

    // The last N passwords, newest first. Fall back to the current hash for accounts without history rows.
    const history = await prisma.passwordHistory.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: PASSWORD_HISTORY_DEPTH,
      select: { passwordHash: true },
    });
    const recentHashes = history.length ? history.map((h) => h.passwordHash) : user.passwordHash ? [user.passwordHash] : [];
    for (const hash of recentHashes) {
      if (await verifyPassword(password, hash)) {
        throw new BadRequestException({
          code: PasswordErrorCode.REUSED,
          failed: ['history'],
          message: `Choose a password you haven't used for your last ${PASSWORD_HISTORY_DEPTH} passwords.`,
        });
      }
    }

    const passwordHash = await hashPassword(password);
    const now = new Date();
    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
      prisma.passwordHistory.create({ data: { userId: user.id, passwordHash, createdAt: now } }),
      prisma.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: now } }),
      // Sign out everywhere: whoever had the old password loses access.
      prisma.session.deleteMany({ where: { userId: user.id } }),
    ]);
    // Wrong tries before the reset no longer keep them out, as the log-in page says.
    await this.auth.unlock(user.email);

    await this.notifications
      .sendEmail({ to: user.email, template: 'password-changed', data: { name: user.name, loginUrl: `${appUrl()}/login` } })
      .catch((err: Error) => this.logger.error(`Could not queue password-changed email: ${err.message}`));
  }

  private async findUsableToken(token: string) {
    return prisma.passwordResetToken.findFirst({
      where: { tokenHash: sha256(token), usedAt: null, expiresAt: { gt: new Date() } },
      include: { user: { select: { id: true, email: true, name: true, passwordHash: true } } },
    });
  }
}
