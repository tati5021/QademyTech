import { randomBytes, createHash } from 'node:crypto';
import { Body, Controller, Get, HttpCode, HttpStatus, NotFoundException, Param, Post, Query, Req, Res, UnauthorizedException } from '@nestjs/common';
import { homePathFor, isOAuthProvider, OAUTH_PROVIDER_NAMES, type OAuthErrorCode, type OAuthProviderId, type SocialSignupPending } from '@qademy/shared';
import { SocialSignupDto } from './auth.dto';
import { authorizeUrl, availableProviders, exchangeCode, pkceChallenge, providerMode } from './oauth-providers';
import { OAuthService, type PendingSignup } from './oauth.service';
import { cookieOptions, readCookie, SessionService, toSessionUser, type HttpRequest, type HttpResponse } from './session.service';
import { TwoStepService } from './two-step.service';
import { readToken, signToken } from './signed-token';

const STATE_COOKIE = 'qademy_oauth';
const SIGNUP_COOKIE = 'qademy_oauth_signup';
const STATE_MINUTES = 10;
const SIGNUP_MINUTES = 30;

const appUrl = () => (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');
/** Where providers send the person back: on the site's own address (the web app passes /auth/oauth/* to the API). */
const callbackUrl = (p: OAuthProviderId) => `${appUrl()}/auth/oauth/${p}/callback`;
/** A path on this site, or null (never another site). */
const safeNext = (v: unknown) => (typeof v === 'string' && v.startsWith('/') && !v.startsWith('//') && !v.startsWith('/\\') ? v.slice(0, 500) : null);
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

interface RedirectResponse extends HttpResponse {
  redirect(status: number, url: string): void;
  type(t: string): RedirectResponse;
  send(body: string): void;
}
interface StateCookie {
  provider: OAuthProviderId;
  state: string;
  verifier: string;
  next: string | null;
  from: 'login' | 'signup';
}

/**
 * Social sign-in (FR-ACC-002). The browser goes to /auth/oauth/<provider>/start on the site, then to the provider,
 * then back to /auth/oauth/<provider>/callback. The attempt is tied to the browser by a random state in a short-lived
 * signed cookie (with the PKCE verifier where the provider supports it); a callback without it is refused.
 */
@Controller('auth/oauth')
export class OAuthController {
  constructor(
    private readonly oauth: OAuthService,
    private readonly sessions: SessionService,
    private readonly twoStep: TwoStepService,
  ) {}

  /** The providers offered on the log-in and sign-up pages. */
  @Get('providers')
  providers() {
    return availableProviders();
  }

  @Get(':provider/start')
  start(@Param('provider') provider: string, @Query('next') next: unknown, @Query('from') from: unknown, @Res() res: RedirectResponse) {
    const origin = from === 'signup' ? 'signup' : 'login';
    const back = safeNext(next);
    if (!isOAuthProvider(provider) || !providerMode(provider)) return res.redirect(302, this.errorUrl(origin, 'NOT_AVAILABLE', back));
    const saved: StateCookie = { provider, state: randomBytes(24).toString('base64url'), verifier: randomBytes(48).toString('base64url'), next: back, from: origin };
    res.cookie(STATE_COOKIE, signToken('oauth-state', saved, STATE_MINUTES * 60), { ...cookieOptions(), maxAge: STATE_MINUTES * 60 * 1000 });
    const url =
      providerMode(provider) === 'test'
        ? `${appUrl()}/auth/oauth/test/authorize?${new URLSearchParams({ provider, state: saved.state, redirect_uri: callbackUrl(provider) })}`
        : authorizeUrl(provider, callbackUrl(provider), saved.state, pkceChallenge(saved.verifier));
    res.redirect(302, url);
  }

  @Get(':provider/callback')
  async callback(
    @Param('provider') provider: string,
    @Query('code') code: unknown,
    @Query('state') state: unknown,
    @Query('error') error: unknown,
    @Req() req: HttpRequest,
    @Res() res: RedirectResponse,
  ) {
    const saved = readToken<StateCookie>('oauth-state', readCookie(req, STATE_COOKIE));
    res.clearCookie(STATE_COOKIE, cookieOptions());
    const origin = saved?.from ?? 'login';
    if (!saved || saved.provider !== provider || typeof state !== 'string' || state !== saved.state) {
      return res.redirect(302, this.errorUrl(origin, 'EXPIRED', saved?.next ?? null));
    }
    const p = saved.provider;
    if (error || typeof code !== 'string' || !code) return res.redirect(302, this.errorUrl(origin, error ? 'CANCELLED' : 'FAILED', saved.next));

    let outcome;
    try {
      outcome = await this.oauth.signIn(await exchangeCode(p, code, callbackUrl(p), saved.verifier));
    } catch (e) {
      console.warn(`[oauth] ${OAUTH_PROVIDER_NAMES[p]} sign-in failed: ${(e as Error).message}`);
      return res.redirect(302, this.errorUrl(origin, 'FAILED', saved.next));
    }
    if ('error' in outcome) return res.redirect(302, this.errorUrl(origin, outcome.error, saved.next));
    if ('userId' in outcome) {
      res.clearCookie(SIGNUP_COOKIE, cookieOptions());
      // FR-ACC-006: with two-step sign-in on, the provider alone doesn't sign in; a code is emailed instead.
      if (await this.twoStep.needed(outcome.userId)) {
        await this.twoStep.startSignIn(outcome.userId, saved.next ?? null, res);
        return res.redirect(302, `${appUrl()}/login/two-step${saved.next ? `?next=${encodeURIComponent(saved.next)}` : ''}`);
      }
      await this.sessions.start(outcome.userId, req, res);
      return res.redirect(302, `${appUrl()}${saved.next ?? homePathFor(await this.sessions.userOf(outcome.userId))}`);
    }
    res.cookie(SIGNUP_COOKIE, signToken('oauth-signup', { ...outcome.pending, next: saved.next }, SIGNUP_MINUTES * 60), {
      ...cookieOptions(),
      maxAge: SIGNUP_MINUTES * 60 * 1000,
    });
    res.redirect(302, `${appUrl()}/signup/social`);
  }

  /** The new person's details from the provider, for the "finish signing up" page. */
  @Get('pending')
  pending(@Req() req: HttpRequest): SocialSignupPending {
    const p = this.pendingOf(req);
    return { provider: p.provider, providerName: p.providerName, email: p.email, firstName: p.firstName, lastName: p.lastName };
  }

  /** Create the account (after the Terms are accepted) and sign in. */
  @Post('complete')
  @HttpCode(HttpStatus.CREATED)
  async complete(@Body() body: SocialSignupDto, @Req() req: HttpRequest, @Res({ passthrough: true }) res: HttpResponse) {
    const p = this.pendingOf(req);
    const user = await this.oauth.completeSignup(p, body);
    res.clearCookie(SIGNUP_COOKIE, cookieOptions());
    await this.sessions.start(user.id, req, res);
    return { user: toSessionUser(user), next: p.next ?? '/my-learning' };
  }

  // ------------------------------------------------------------------------------- test provider (development only)

  /** A stand-in for the provider's sign-in page when its keys are not set (never in production). */
  @Get('test/authorize')
  testPage(@Query('provider') provider: unknown, @Query('state') state: unknown, @Res() res: RedirectResponse) {
    if (!isOAuthProvider(provider) || providerMode(provider) !== 'test' || typeof state !== 'string') throw new NotFoundException();
    const name = OAUTH_PROVIDER_NAMES[provider];
    const key = `${provider.toUpperCase()}_CLIENT_ID and ${provider.toUpperCase()}_CLIENT_SECRET`;
    res.type('html').send(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Test sign-in with ${name}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;background:#f4f6f8;color:#16181d;margin:0;display:grid;place-items:center;min-height:100vh}
main{background:#fff;border:1px solid #d5d9de;border-radius:12px;padding:28px;width:min(420px,92vw)}
h1{font-size:22px;margin:0 0 6px}p.note{background:#fff7e0;border:1px solid #f0d58a;border-radius:8px;padding:10px 12px;font-size:14px}
label{display:block;margin-top:14px;font-weight:600;font-size:14px}input[type=text],input[type=email]{width:100%;box-sizing:border-box;height:42px;border:1px solid #b9c0c8;border-radius:8px;padding:0 10px;font:inherit;margin-top:4px}
.check{display:flex;gap:8px;align-items:center;font-weight:400}.row{display:flex;gap:10px;margin-top:22px}
button{height:42px;border-radius:8px;border:1px solid #0f6e63;background:#0f6e63;color:#fff;font:inherit;font-weight:600;padding:0 18px;cursor:pointer}
button.ghost{background:#fff;color:#16181d;border-color:#b9c0c8}</style></head><body><main>
<h1>Test sign-in with ${name}</h1>
<p class="note">For development only. This page stands in for ${name}, because ${esc(key)} are not set. With them set, the real ${name} page opens instead.</p>
<form method="post" action="/auth/oauth/test/authorize">
<input type="hidden" name="provider" value="${provider}"><input type="hidden" name="state" value="${esc(state)}">
<label for="email">Email</label><input id="email" name="email" type="email" required autocomplete="off">
<label for="firstName">First name</label><input id="firstName" name="firstName" type="text" autocomplete="off">
<label for="lastName">Last name</label><input id="lastName" name="lastName" type="text" autocomplete="off">
<label class="check"><input type="checkbox" name="verified" value="1" checked> ${name} has verified this email</label>
<div class="row"><button type="submit" name="action" value="allow">Continue</button><button class="ghost" type="submit" name="action" value="cancel" formnovalidate>Cancel</button></div>
</form></main></body></html>`);
  }

  @Post('test/authorize')
  testAuthorize(@Body() body: Record<string, string | undefined>, @Res() res: RedirectResponse) {
    const provider = body.provider;
    if (!isOAuthProvider(provider) || providerMode(provider) !== 'test' || !body.state) throw new NotFoundException();
    const back = new URL(callbackUrl(provider));
    back.searchParams.set('state', body.state);
    if (body.action === 'cancel') {
      back.searchParams.set('error', 'access_denied');
      return res.redirect(302, back.toString());
    }
    const email = (body.email ?? '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new UnauthorizedException({ message: 'Enter an email.' });
    const code = signToken(
      'oauth-test-code',
      {
        provider,
        // The same email always gives the same test account at this provider.
        providerAccountId: `test-${createHash('sha256').update(`${provider}:${email}`).digest('hex').slice(0, 20)}`,
        email: body.verified ? email : null,
        firstName: (body.firstName ?? '').trim().slice(0, 60),
        lastName: (body.lastName ?? '').trim().slice(0, 60),
      },
      5 * 60,
    );
    back.searchParams.set('code', code);
    res.redirect(302, back.toString());
  }

  // ----------------------------------------------------------------------------------------------------- helpers

  private pendingOf(req: HttpRequest): PendingSignup & { next: string | null } {
    const p = readToken<PendingSignup & { next: string | null }>('oauth-signup', readCookie(req, SIGNUP_COOKIE));
    if (!p) throw new NotFoundException({ code: 'OAUTH_SIGNUP_EXPIRED', message: 'Your sign-in has expired. Please start again.' });
    return p;
  }

  private errorUrl(origin: 'login' | 'signup', code: OAuthErrorCode, next: string | null) {
    const q = new URLSearchParams({ oauth_error: code });
    if (next) q.set('next', next);
    return `${appUrl()}/${origin}?${q}`;
  }
}
