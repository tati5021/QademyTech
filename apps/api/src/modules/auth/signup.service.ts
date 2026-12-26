import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { hashPassword, prisma } from '@qademy/db';
import { AuthErrorCode, failedPasswordRules, PasswordErrorCode, SIGNUP_CODE_LENGTH } from '@qademy/shared';
import { NotificationsService } from '../notifications/notifications.service';
import { SESSION_USER_FIELDS, toSessionUser } from './session.service';
import { track } from '../../product-events';

const CODE_TTL_MINUTES = 10;
const MAX_CODE_ATTEMPTS = 5;
const RESEND_COOLDOWN_SECONDS = 60;
const MAX_CODES_PER_HOUR = 5;
/** After the code is confirmed, the person has this long to finish the remaining steps. */
const PROOF_TTL_MINUTES = 60;

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const appUrl = () => (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');

let warnedSecret = false;
const fallbackSecret = randomBytes(32).toString('hex');
/** Codes are only 6 digits, so they're stored as an HMAC with a server secret rather than a plain hash. */
function codeHmac(email: string, code: string) {
  const secret = process.env.AUTH_SECRET ?? process.env.JWT_ACCESS_SECRET;
  if (!secret && !warnedSecret) {
    warnedSecret = true;
    new Logger('SignupService').warn('AUTH_SECRET is not set; sign-up codes stop working when the API restarts.');
  }
  return createHmac('sha256', secret ?? fallbackSecret).update(`${email}:${code}`).digest('hex');
}

export interface SignupDetails {
  proof: string;
  password: string;
  firstName: string;
  lastName: string;
  country: string;
  marketingOptIn: boolean;
}

/**
 * Sign-up with email verification (FR-ACC-001):
 * 1. sendCode emails a 6-digit code. If the email already has an account, it gets an "you already have an account"
 *    email instead, and the reply is the same, so the form can't be used to find out who is registered.
 * 2. verifyCode checks the code and returns a one-time proof token.
 * 3. createAccount needs the proof, so only someone who read the email can create the account.
 */
@Injectable()
export class SignupService {
  private readonly logger = new Logger(SignupService.name);

  constructor(private readonly notifications: NotificationsService) {}

  async sendCode(rawEmail: string): Promise<void> {
    const email = rawEmail.trim().toLowerCase();
    const now = Date.now();
    const recent = await prisma.emailVerification.findMany({
      where: { email, createdAt: { gt: new Date(now - 60 * 60 * 1000) } },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    const wait = recent[0] ? Math.ceil((recent[0].createdAt.getTime() + RESEND_COOLDOWN_SECONDS * 1000 - now) / 1000) : 0;
    if (wait > 0 || recent.length >= MAX_CODES_PER_HOUR) {
      throw new HttpException(
        {
          code: AuthErrorCode.TOO_MANY_ATTEMPTS,
          retryAfterSeconds: wait > 0 ? wait : 60 * 60,
          message: wait > 0 ? `Please wait ${wait} seconds before asking for another code.` : 'Too many codes were requested. Try again in an hour.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const code = String(randomInt(0, 10 ** SIGNUP_CODE_LENGTH)).padStart(SIGNUP_CODE_LENGTH, '0');
    await prisma.$transaction([
      // Only the newest code works.
      prisma.emailVerification.updateMany({ where: { email, verifiedAt: null, usedAt: null }, data: { usedAt: new Date() } }),
      prisma.emailVerification.create({ data: { email, codeHash: codeHmac(email, code), expiresAt: new Date(now + CODE_TTL_MINUTES * 60 * 1000) } }),
    ]);

    const existing = await prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' }, deletedAt: null }, select: { name: true } });
    await this.notifications.sendEmail(
      existing
        ? { to: email, template: 'account-exists', data: { name: existing.name, loginUrl: `${appUrl()}/login`, resetUrl: `${appUrl()}/forgot-password` } }
        : { to: email, template: 'signup-code', data: { code, expiresInMinutes: CODE_TTL_MINUTES } },
    );
  }

  /** Check the code; on success return a proof token for createAccount. */
  async verifyCode(rawEmail: string, code: string): Promise<{ proof: string }> {
    const email = rawEmail.trim().toLowerCase();
    const record = await prisma.emailVerification.findFirst({
      where: { email, verifiedAt: null, usedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    // The try is counted, in one step in the database, before the code is compared: tries sent at the same moment can't get
    // past the limit (NFR-004).
    const [tried] = record
      ? await prisma.emailVerification.updateManyAndReturn({
          where: { id: record.id, verifiedAt: null, usedAt: null, attempts: { lt: MAX_CODE_ATTEMPTS } },
          data: { attempts: { increment: 1 } },
          select: { attempts: true },
        })
      : [];
    if (!record || !tried) {
      throw new BadRequestException({ code: AuthErrorCode.CODE_EXPIRED, message: 'This code has expired. Send a new code to continue.' });
    }

    const expected = Buffer.from(record.codeHash, 'hex');
    const actual = Buffer.from(codeHmac(email, code), 'hex');
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      const left = MAX_CODE_ATTEMPTS - tried.attempts;
      throw new BadRequestException(
        left > 0
          ? { code: AuthErrorCode.CODE_INVALID, message: `That code isn't right. ${left} ${left === 1 ? 'try' : 'tries'} left.` }
          : { code: AuthErrorCode.CODE_EXPIRED, message: 'Too many wrong codes. Send a new code to continue.' },
      );
    }

    const proof = randomBytes(32).toString('base64url');
    await prisma.emailVerification.update({ where: { id: record.id }, data: { verifiedAt: new Date(), proofHash: sha256(proof) } });
    return { proof };
  }

  /** Create the account from a verified email. Returns the new user's id. */
  async createAccount(d: SignupDetails): Promise<Parameters<typeof toSessionUser>[0]> {
    const failed = failedPasswordRules(d.password);
    if (failed.length) throw new BadRequestException({ code: PasswordErrorCode.RULES, failed, message: 'The password does not meet the rules.' });

    const verification = await prisma.emailVerification.findFirst({
      where: { proofHash: sha256(d.proof), usedAt: null, verifiedAt: { gt: new Date(Date.now() - PROOF_TTL_MINUTES * 60 * 1000) } },
    });
    if (!verification) {
      throw new BadRequestException({ code: AuthErrorCode.VERIFICATION_REQUIRED, message: 'Your email check has expired. Verify your email again to continue.' });
    }
    const { email } = verification;
    if (d.password.toLowerCase() === email) {
      throw new BadRequestException({ code: PasswordErrorCode.RULES, failed: [], message: 'Choose a password that is different from your email.' });
    }

    const taken = await prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } }, select: { id: true } });
    if (taken) throw new ConflictException({ code: AuthErrorCode.EMAIL_TAKEN, message: 'An account with this email already exists. Log in instead.' });

    const passwordHash = await hashPassword(d.password);
    const now = new Date();
    try {
      const [user] = await prisma.$transaction([
        prisma.user.create({
          data: {
            email,
            name: `${d.firstName.trim()} ${d.lastName.trim()}`.trim(),
            passwordHash,
            emailVerifiedAt: verification.verifiedAt,
            country: d.country,
            marketingOptIn: d.marketingOptIn,
            termsAcceptedAt: now,
            passwordHistory: { create: { passwordHash, createdAt: now } },
          },
          select: SESSION_USER_FIELDS,
        }),
        prisma.emailVerification.update({ where: { id: verification.id }, data: { usedAt: now } }),
      ]);
      this.logger.log(`New account ${user.id}`);
      track('signed_up', user.id, { with: 'email' });
      // Welcome email (FR-NOT-001). The account exists either way: a failure to queue it is logged, not shown.
      await this.notifications
        .sendEmail({ to: user.email, template: 'welcome', data: { name: user.name, coursesUrl: `${appUrl()}/courses`, learningUrl: `${appUrl()}/my-learning` } })
        .catch((e: unknown) => this.logger.warn(`Welcome email for ${user.id} was not queued: ${(e as Error).message}`));
      return user;
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') {
        throw new ConflictException({ code: AuthErrorCode.EMAIL_TAKEN, message: 'An account with this email already exists. Log in instead.' });
      }
      throw err;
    }
  }
}
