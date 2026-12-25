import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { prisma, type TwoStepPurpose } from '@qademy/db';
import {
  BACKUP_CODE_ALPHABET,
  formatBackupCode,
  maskEmail,
  readBackupCode,
  readTwoStepCode,
  SESSION_COOKIE,
  TWO_STEP,
  TWO_STEP_COOKIE,
  TWO_STEP_PURPOSE_TEXT,
  TwoStepErrorCode,
  twoStepRequired,
  type BackupCodesIssued,
  type SessionUser,
  type TwoStepPending,
  type TwoStepSignIn,
  type TwoStepStatus,
} from '@qademy/shared';
import { NotificationsService } from '../notifications/notifications.service';
import { cookieOptions, readCookie, type HttpRequest, type HttpResponse } from './session.service';
import { readToken, signToken } from './signed-token';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const appUrl = () => (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');

let warned = false;
const fallbackSecret = randomBytes(32).toString('hex');
/** Codes are only 6 digits, so they are kept as an HMAC with a server secret, tied to the person and the purpose. */
function codeHmac(userId: string, purpose: TwoStepPurpose, code: string) {
  const secret = process.env.AUTH_SECRET ?? process.env.JWT_ACCESS_SECRET;
  if (!secret && !warned) {
    warned = true;
    new Logger('TwoStepService').warn('AUTH_SECRET is not set; two-step codes stop working when the API restarts.');
  }
  return createHmac('sha256', secret ?? fallbackSecret).update(`two-step:${userId}:${purpose}:${code}`).digest('hex');
}
const sameHash = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const newCode = () => String(randomInt(0, 10 ** TWO_STEP.codeLength)).padStart(TWO_STEP.codeLength, '0');
const newBackupCode = () => Array.from({ length: 10 }, () => BACKUP_CODE_ALPHABET[randomInt(BACKUP_CODE_ALPHABET.length)]).join('');

/** What the sign-in cookie carries: the random token whose hash finds the code, and where to go afterwards. */
interface SignInCookie {
  token: string;
  next: string | null;
}

type Person = { id: string; name: string; email: string };

/**
 * Two-step sign-in (FR-ACC-006). With it on, a right password (or Google, LinkedIn or GitHub) doesn't sign the person
 * in: a 6-digit code is emailed, and a signed, httpOnly cookie carries the sign-in to the code page, where the code
 * (or a one-time backup code) finishes it. Turning it on or off, and new backup codes, each need a code emailed then,
 * so a session left open on someone else's computer can't change it. Staff must have it on (staff.ts).
 */
@Injectable()
export class TwoStepService {
  private readonly logger = new Logger(TwoStepService.name);

  constructor(private readonly notifications: NotificationsService) {}

  // ------------------------------------------------------------------------------------------------ signing in

  /** Whether this person must enter a code before getting a session. */
  async needed(userId: string): Promise<boolean> {
    const u = await prisma.user.findUnique({ where: { id: userId }, select: { twoStepEnabledAt: true } });
    return !!u?.twoStepEnabledAt;
  }

  /** The password (or provider) was right: email a code and set the cookie that carries the sign-in to the code page. */
  async startSignIn(userId: string, next: string | null, res: HttpResponse): Promise<TwoStepPending> {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { id: true, name: true, email: true } });
    const token = randomBytes(32).toString('base64url');
    const code = newCode();
    const now = Date.now();
    await prisma.$transaction([
      // An earlier sign-in waiting for its code stops working.
      prisma.twoStepChallenge.updateMany({ where: { userId, purpose: 'SIGN_IN', usedAt: null }, data: { usedAt: new Date(now) } }),
      prisma.twoStepChallenge.create({
        data: { userId, purpose: 'SIGN_IN', codeHash: codeHmac(userId, 'SIGN_IN', code), tokenHash: sha256(token), expiresAt: new Date(now + TWO_STEP.codeMinutes * 60_000) },
      }),
    ]);
    res.cookie(TWO_STEP_COOKIE, signToken('two-step', { token, next } satisfies SignInCookie, TWO_STEP.signInMinutes * 60), {
      ...cookieOptions(),
      maxAge: TWO_STEP.signInMinutes * 60_000,
    });
    await this.sendCode(user, 'SIGN_IN', code);
    return { twoStep: true, email: maskEmail(user.email), expiresInMinutes: TWO_STEP.codeMinutes };
  }

  /** The sign-in waiting for its code, for the code page. */
  async pendingSignIn(req: HttpRequest): Promise<TwoStepSignIn> {
    const { challenge } = await this.signInOf(req);
    return { email: maskEmail(challenge.user.email), resendInSeconds: this.wait(challenge.sentAt) };
  }

  /** Another sign-in code, after a minute, at most five in all. */
  async resendSignIn(req: HttpRequest): Promise<TwoStepSignIn> {
    const { challenge } = await this.signInOf(req);
    const wait = this.wait(challenge.sentAt);
    if (wait > 0) throw this.tooMany(`Please wait ${wait} seconds before asking for another code.`, wait);
    if (challenge.sends >= TWO_STEP.maxSends) throw this.tooMany('Too many codes were sent. Log in again to get a new one.');
    const code = newCode();
    await prisma.twoStepChallenge.update({
      where: { id: challenge.id },
      data: { codeHash: codeHmac(challenge.userId, 'SIGN_IN', code), attempts: 0, sends: { increment: 1 }, sentAt: new Date(), expiresAt: new Date(Date.now() + TWO_STEP.codeMinutes * 60_000) },
    });
    await this.sendCode(challenge.user, 'SIGN_IN', code);
    return { email: maskEmail(challenge.user.email), resendInSeconds: TWO_STEP.resendSeconds };
  }

  /**
   * Check the emailed code or a backup code. Right: the sign-in is used up and the person's id returned, to start the
   * session. Wrong: counted, and after five the sign-in stops working and they must log in again.
   */
  async finishSignIn(req: HttpRequest, res: HttpResponse, body: { code?: unknown; backupCode?: unknown }): Promise<{ userId: string; next: string | null }> {
    const { challenge, cookie } = await this.signInOf(req);
    const code = readTwoStepCode(body.code);
    const backup = code ? null : readBackupCode(body.backupCode);
    if (!code && !backup) {
      throw new BadRequestException({
        code: TwoStepErrorCode.WRONG_CODE,
        message: body.backupCode !== undefined ? 'Enter a backup code: 10 letters and numbers, such as k7q2m-x9pab.' : 'Enter the 6-digit code from the email.',
      });
    }

    // Counted before it is compared, so tries sent at the same moment can't get past the limit (NFR-004).
    const attempts = await this.countTry(challenge.id);
    if (attempts === null) throw this.expired();
    let usedBackup: string | null = null;
    let right = false;
    if (code) {
      right = challenge.expiresAt > new Date() && sameHash(challenge.codeHash, codeHmac(challenge.userId, 'SIGN_IN', code));
    } else {
      const found = await prisma.twoStepBackupCode.findUnique({ where: { codeHash: sha256(backup!) } });
      if (found && found.userId === challenge.userId && !found.usedAt) {
        // Used once: a second request with the same code finds it used.
        const taken = await prisma.twoStepBackupCode.updateMany({ where: { id: found.id, usedAt: null }, data: { usedAt: new Date() } });
        right = taken.count === 1;
        if (right) usedBackup = found.id;
      }
    }

    if (!right) {
      if (attempts >= TWO_STEP.maxAttempts) {
        await this.endChallenge(challenge.id);
        res.clearCookie(TWO_STEP_COOKIE, cookieOptions());
        throw this.tooMany('Too many wrong codes. Log in again to get a new one.');
      }
      const expired = code && challenge.expiresAt <= new Date();
      throw new UnauthorizedException({
        code: TwoStepErrorCode.WRONG_CODE,
        message: expired ? 'That code has expired. Send a new code.' : code ? 'That code isn’t right. Check the newest email from Qademy.' : 'That backup code isn’t right, or was used already.',
        attemptsLeft: TWO_STEP.maxAttempts - attempts,
      });
    }

    const used = await prisma.twoStepChallenge.updateMany({ where: { id: challenge.id, usedAt: null }, data: { usedAt: new Date() } });
    if (used.count !== 1) throw this.expired();
    res.clearCookie(TWO_STEP_COOKIE, cookieOptions());
    if (usedBackup) {
      const left = await prisma.twoStepBackupCode.count({ where: { userId: challenge.userId, usedAt: null } });
      await this.mail(challenge.user, 'backup-code-used', { backupCodesLeft: left });
    }
    return { userId: challenge.userId, next: cookie.next };
  }

  /** The sign-in this request carries, if it is still open; otherwise 401 asking to log in again. */
  private async signInOf(req: HttpRequest) {
    const cookie = readToken<SignInCookie>('two-step', readCookie(req, TWO_STEP_COOKIE));
    if (!cookie?.token) throw this.expired();
    const challenge = await prisma.twoStepChallenge.findUnique({
      where: { tokenHash: sha256(cookie.token) },
      include: { user: { select: { id: true, name: true, email: true, twoStepEnabledAt: true, deletedAt: true, suspendedAt: true } } },
    });
    const tooOld = challenge && challenge.createdAt.getTime() + TWO_STEP.signInMinutes * 60_000 <= Date.now();
    if (!challenge || challenge.usedAt || tooOld || challenge.purpose !== 'SIGN_IN' || !challenge.user.twoStepEnabledAt || challenge.user.deletedAt || challenge.user.suspendedAt) throw this.expired();
    return { challenge, cookie };
  }

  // ------------------------------------------------------------------------------------------------ the account

  async status(me: SessionUser): Promise<TwoStepStatus> {
    const u = await prisma.user.findUniqueOrThrow({ where: { id: me.id }, select: { email: true, roles: true, adminRole: true, twoStepEnabledAt: true } });
    const left = u.twoStepEnabledAt ? await prisma.twoStepBackupCode.count({ where: { userId: me.id, usedAt: null } }) : 0;
    return {
      enabled: !!u.twoStepEnabledAt,
      enabledAt: u.twoStepEnabledAt?.toISOString() ?? null,
      required: twoStepRequired(u.roles, u.adminRole),
      backupCodesLeft: left,
      email: maskEmail(u.email),
    };
  }

  /** Email a code to turn two-step sign-in on or off, or to make new backup codes. */
  async requestCode(me: SessionUser, purpose: unknown): Promise<{ email: string; resendInSeconds: number }> {
    const p = this.accountPurpose(purpose);
    const u = await this.person(me.id);
    this.allowed(u, p);
    const last = await prisma.twoStepChallenge.findFirst({ where: { userId: me.id, purpose: p }, orderBy: { createdAt: 'desc' }, select: { sentAt: true } });
    const wait = last ? this.wait(last.sentAt) : 0;
    if (wait > 0) throw this.tooMany(`Please wait ${wait} seconds before asking for another code.`, wait);
    const hour = await prisma.twoStepChallenge.count({ where: { userId: me.id, purpose: { not: 'SIGN_IN' }, createdAt: { gt: new Date(Date.now() - 3_600_000) } } });
    if (hour >= TWO_STEP.maxSends) throw this.tooMany('Too many codes were sent. Try again in an hour.', 3600);
    const code = newCode();
    await prisma.$transaction([
      prisma.twoStepChallenge.updateMany({ where: { userId: me.id, purpose: p, usedAt: null }, data: { usedAt: new Date() } }),
      prisma.twoStepChallenge.create({ data: { userId: me.id, purpose: p, codeHash: codeHmac(me.id, p, code), expiresAt: new Date(Date.now() + TWO_STEP.codeMinutes * 60_000) } }),
    ]);
    await this.sendCode(u, p, code);
    return { email: maskEmail(u.email), resendInSeconds: TWO_STEP.resendSeconds };
  }

  /** Turn two-step sign-in on: the code proves the email works. Signs out every other session and issues backup codes. */
  async turnOn(me: SessionUser, code: unknown, req: HttpRequest): Promise<BackupCodesIssued> {
    const u = await this.person(me.id);
    this.allowed(u, 'TURN_ON');
    await this.useCode(me.id, 'TURN_ON', code);
    const current = readCookie(req, SESSION_COOKIE);
    const codes = Array.from({ length: TWO_STEP.backupCodes }, newBackupCode);
    await prisma.$transaction([
      prisma.user.update({ where: { id: me.id }, data: { twoStepEnabledAt: new Date() } }),
      prisma.twoStepBackupCode.deleteMany({ where: { userId: me.id } }),
      prisma.twoStepBackupCode.createMany({ data: codes.map((c) => ({ userId: me.id, codeHash: sha256(c) })) }),
      prisma.session.deleteMany({ where: { userId: me.id, ...(current ? { NOT: { refreshTokenHash: sha256(current) } } : {}) } }),
    ]);
    this.logger.log(`Two-step sign-in turned on for ${me.id}`);
    await this.mail(u, 'on');
    return { backupCodes: codes.map(formatBackupCode) };
  }

  /** Turn it off (not for staff, who must keep it). Backup codes stop working. */
  async turnOff(me: SessionUser, code: unknown): Promise<TwoStepStatus> {
    const u = await this.person(me.id);
    this.allowed(u, 'TURN_OFF');
    await this.useCode(me.id, 'TURN_OFF', code);
    await prisma.$transaction([
      prisma.user.update({ where: { id: me.id }, data: { twoStepEnabledAt: null } }),
      prisma.twoStepBackupCode.deleteMany({ where: { userId: me.id } }),
    ]);
    this.logger.log(`Two-step sign-in turned off for ${me.id}`);
    await this.mail(u, 'off');
    return this.status(me);
  }

  /** New backup codes; the old ones stop working. */
  async newBackupCodes(me: SessionUser, code: unknown): Promise<BackupCodesIssued> {
    const u = await this.person(me.id);
    this.allowed(u, 'NEW_BACKUP_CODES');
    await this.useCode(me.id, 'NEW_BACKUP_CODES', code);
    const codes = Array.from({ length: TWO_STEP.backupCodes }, newBackupCode);
    await prisma.$transaction([
      prisma.twoStepBackupCode.deleteMany({ where: { userId: me.id } }),
      prisma.twoStepBackupCode.createMany({ data: codes.map((c) => ({ userId: me.id, codeHash: sha256(c) })) }),
    ]);
    await this.mail(u, 'backup-codes');
    return { backupCodes: codes.map(formatBackupCode) };
  }

  /**
   * Support's way back in for someone who can reach neither their email nor a backup code (AdminService checks who may
   * do it and writes the audit log): two-step sign-in off, backup codes and waiting codes gone, the person emailed.
   */
  async turnOffBySupport(user: Person, reason: string): Promise<void> {
    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { twoStepEnabledAt: null } }),
      prisma.twoStepBackupCode.deleteMany({ where: { userId: user.id } }),
      prisma.twoStepChallenge.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } }),
    ]);
    await this.mail(user, 'off-by-support', { reason });
  }

  // ------------------------------------------------------------------------------------------------ helpers

  private accountPurpose(purpose: unknown): Exclude<TwoStepPurpose, 'SIGN_IN'> {
    if (purpose === 'TURN_ON' || purpose === 'TURN_OFF' || purpose === 'NEW_BACKUP_CODES') return purpose;
    throw new BadRequestException({ code: 'TWO_STEP_PURPOSE', message: 'Say what the code is for: TURN_ON, TURN_OFF or NEW_BACKUP_CODES.' });
  }

  private person(id: string) {
    return prisma.user.findUniqueOrThrow({ where: { id }, select: { id: true, name: true, email: true, roles: true, adminRole: true, twoStepEnabledAt: true } });
  }

  private allowed(u: Awaited<ReturnType<TwoStepService['person']>>, purpose: Exclude<TwoStepPurpose, 'SIGN_IN'>) {
    if (purpose === 'TURN_ON' && u.twoStepEnabledAt) throw new ConflictException({ code: TwoStepErrorCode.ALREADY_ON, message: 'Two-step sign-in is already on.' });
    if (purpose !== 'TURN_ON' && !u.twoStepEnabledAt) throw new ConflictException({ code: TwoStepErrorCode.NOT_ON, message: 'Two-step sign-in is off.' });
    if (purpose === 'TURN_OFF' && twoStepRequired(u.roles, u.adminRole)) {
      throw new ForbiddenException({ code: TwoStepErrorCode.CANT_TURN_OFF, message: 'Staff accounts must keep two-step sign-in on.' });
    }
  }

  /** Check and use up the newest code for this purpose; wrong ones are counted, and five end it. */
  private async useCode(userId: string, purpose: Exclude<TwoStepPurpose, 'SIGN_IN'>, raw: unknown) {
    const code = readTwoStepCode(raw);
    if (!code) throw new BadRequestException({ code: TwoStepErrorCode.WRONG_CODE, message: 'Enter the 6-digit code from the email.' });
    const c = await prisma.twoStepChallenge.findFirst({ where: { userId, purpose, usedAt: null }, orderBy: { createdAt: 'desc' } });
    if (!c || c.expiresAt <= new Date()) {
      throw new UnauthorizedException({ code: TwoStepErrorCode.EXPIRED, message: 'That code has expired, or none was sent. Send a new code.' });
    }
    const attempts = await this.countTry(c.id);
    if (attempts === null) throw new UnauthorizedException({ code: TwoStepErrorCode.EXPIRED, message: 'That code has expired, or none was sent. Send a new code.' });
    if (!sameHash(c.codeHash, codeHmac(userId, purpose, code))) {
      if (attempts >= TWO_STEP.maxAttempts) {
        await this.endChallenge(c.id);
        throw this.tooMany('Too many wrong codes. Send a new code.');
      }
      throw new UnauthorizedException({ code: TwoStepErrorCode.WRONG_CODE, message: 'That code isn’t right. Check the newest email from Qademy.', attemptsLeft: TWO_STEP.maxAttempts - attempts });
    }
    const used = await prisma.twoStepChallenge.updateMany({ where: { id: c.id, usedAt: null }, data: { usedAt: new Date() } });
    if (used.count !== 1) throw new UnauthorizedException({ code: TwoStepErrorCode.EXPIRED, message: 'That code was already used. Send a new code.' });
  }

  /** Count a try at a code in one step in the database: which try it is, or null when the code is used up or has had all its tries. */
  private async countTry(id: string): Promise<number | null> {
    const [row] = await prisma.twoStepChallenge.updateManyAndReturn({
      where: { id, usedAt: null, attempts: { lt: TWO_STEP.maxAttempts } },
      data: { attempts: { increment: 1 } },
      select: { attempts: true },
    });
    return row?.attempts ?? null;
  }

  private async endChallenge(id: string) {
    await prisma.twoStepChallenge.updateMany({ where: { id, usedAt: null }, data: { usedAt: new Date() } });
  }

  private wait(sentAt: Date) {
    return Math.max(0, Math.ceil((sentAt.getTime() + TWO_STEP.resendSeconds * 1000 - Date.now()) / 1000));
  }

  private expired() {
    return new UnauthorizedException({ code: TwoStepErrorCode.EXPIRED, message: 'Your sign-in has expired. Log in again.' });
  }

  private tooMany(message: string, retryAfterSeconds?: number) {
    return new HttpException({ code: TwoStepErrorCode.TOO_MANY, message, ...(retryAfterSeconds ? { retryAfterSeconds } : {}) }, HttpStatus.TOO_MANY_REQUESTS);
  }

  private async sendCode(user: Person, purpose: TwoStepPurpose, code: string) {
    await this.notifications.sendEmail({
      to: user.email,
      template: 'two-step-code',
      data: { name: user.name, code, purpose, purposeText: TWO_STEP_PURPOSE_TEXT[purpose], expiresInMinutes: TWO_STEP.codeMinutes },
    });
  }

  private async mail(user: Person, change: string, extra: Record<string, unknown> = {}) {
    await this.notifications
      .sendEmail({ to: user.email, template: 'two-step-changed', data: { name: user.name, change, accountUrl: `${appUrl()}/account#two-step`, ...extra } })
      .catch((e: unknown) => this.logger.warn(`"two-step-changed" email for ${user.id} was not queued: ${(e as Error).message}`));
  }
}
