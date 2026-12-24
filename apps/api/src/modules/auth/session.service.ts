import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { prisma, type AdminRole, type UserRole } from '@qademy/db';
import { canManageUsers, canReview, canVerifyInstructors, canViewAudit, canTeach, currencyOfCountry, DEFAULT_TIME_ZONE, initialsOf, isDisplayCurrency, isTimeZone, priceCountryOf, SESSION_COOKIE, twoStepRequired, visitorCountry, type SessionUser } from '@qademy/shared';

const SESSION_DAYS = 30;
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

/** The parts of the Express request/response the auth controller uses (avoids a dependency on @types/express). */
export interface HttpRequest {
  headers: Record<string, string | string[] | undefined>;
  ip?: string;
}
export interface HttpResponse {
  cookie(name: string, value: string, options: Record<string, unknown>): void;
  clearCookie(name: string, options: Record<string, unknown>): void;
}

export function cookieOptions() {
  return {
    httpOnly: true, // not readable by page scripts
    sameSite: 'lax', // not sent on cross-site POSTs
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    // Set COOKIE_DOMAIN (e.g. .qademy.com) when the web app and API are on different subdomains.
    ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}),
  };
}

/** Read one cookie from the raw Cookie header. */
export function readCookie(req: HttpRequest, name: string): string | undefined {
  const header = req.headers.cookie;
  const raw = Array.isArray(header) ? header.join('; ') : header;
  for (const part of raw?.split(';') ?? []) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

/** The fields of a User that make up a SessionUser (select these wherever a SessionUser is built). */
export const SESSION_USER_FIELDS = { id: true, name: true, email: true, avatarUrl: true, roles: true, adminRole: true, timeZone: true, courseLanguages: true, currency: true, country: true, twoStepEnabledAt: true } as const;

/** `seen`: the country the request came from, where the content network says (FR-PAY-013). */
export const toSessionUser = (u: {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  roles: UserRole[];
  adminRole: AdminRole | null;
  timeZone: string;
  courseLanguages: string[];
  currency: string | null;
  country: string | null;
  twoStepEnabledAt: Date | null;
}, seen: string | null = null): SessionUser => ({
  id: u.id,
  name: u.name,
  email: u.email,
  initials: initialsOf(u.name, u.email),
  avatarUrl: u.avatarUrl,
  canTeach: canTeach(u.roles),
  canReview: canReview(u.roles, u.adminRole),
  canManageUsers: canManageUsers(u.roles, u.adminRole),
  canViewAudit: canViewAudit(u.roles, u.adminRole),
  canVerifyInstructors: canVerifyInstructors(u.roles, u.adminRole),
  timeZone: isTimeZone(u.timeZone) ? u.timeZone : DEFAULT_TIME_ZONE,
  courseLanguages: u.courseLanguages,
  currency: isDisplayCurrency(u.currency) ? u.currency : null,
  homeCurrency: currencyOfCountry(u.country),
  priceCountry: priceCountryOf(u, seen),
  twoStep: !!u.twoStepEnabledAt,
  mustTurnOnTwoStep: !u.twoStepEnabledAt && twoStepRequired(u.roles, u.adminRole),
});

/**
 * Server-side sessions: a random token in an httpOnly cookie; only its SHA-256 is stored
 * (Session.refreshTokenHash), so a database leak doesn't hand out working sessions.
 */
@Injectable()
export class SessionService {
  async start(userId: string, req: HttpRequest, res: HttpResponse): Promise<void> {
    const token = randomBytes(32).toString('base64url');
    const userAgent = req.headers['user-agent'];
    await prisma.session.create({
      data: {
        userId,
        refreshTokenHash: sha256(token),
        userAgent: (Array.isArray(userAgent) ? userAgent[0] : userAgent)?.slice(0, 500),
        ipAddress: req.ip?.slice(0, 64),
        expiresAt: new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000),
      },
    });
    res.cookie(SESSION_COOKIE, token, { ...cookieOptions(), maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000 });
  }

  /** The signed-in user for this request, or null. */
  async current(req: HttpRequest): Promise<SessionUser | null> {
    const token = readCookie(req, SESSION_COOKIE);
    if (!token) return null;
    const session = await prisma.session.findUnique({
      where: { refreshTokenHash: sha256(token) },
      include: { user: { select: { ...SESSION_USER_FIELDS, deletedAt: true, suspendedAt: true } } },
    });
    if (!session) return null;
    if (session.expiresAt <= new Date() || session.user.deletedAt || session.user.suspendedAt) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
      return null;
    }
    return toSessionUser(session.user, visitorCountry((name) => req.headers[name]));
  }

  /** The country whose prices to show this visitor (FR-PAY-013), signed in or not; null for the usual prices. */
  async priceCountry(req: HttpRequest): Promise<string | null> {
    const user = await this.current(req);
    return user ? user.priceCountry : priceCountryOf(null, visitorCountry((name) => req.headers[name]));
  }

  /** The SessionUser for an account (after a sign-in finishes). */
  async userOf(userId: string): Promise<SessionUser> {
    return toSessionUser(await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: SESSION_USER_FIELDS }));
  }

  async end(req: HttpRequest, res: HttpResponse): Promise<void> {
    const token = readCookie(req, SESSION_COOKIE);
    if (token) await prisma.session.deleteMany({ where: { refreshTokenHash: sha256(token) } });
    res.clearCookie(SESSION_COOKIE, cookieOptions());
  }
}
