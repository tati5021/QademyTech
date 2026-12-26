import { Body, Controller, Delete, ForbiddenException, Get, HttpCode, HttpStatus, Param, Post, Query, Req, Res, UnauthorizedException } from '@nestjs/common';
import { APP_LIMITS, APP_USER_AGENT } from '@qademy/shared';
import { SessionService, type HttpRequest, type HttpResponse } from '../auth/session.service';
import { AppService } from './app.service';

interface PageResponse extends HttpResponse {
  redirect(status: number, url: string): void;
  setHeader(name: string, value: string): void;
}

/**
 * The mobile app (NFR-014, FR-LRN-012, FR-NOT-006). It sends its session as "Authorization: Bearer …".
 *  - POST   /api/app/authorize { challenge }       on the site, signed in: a code for the app that asked
 *  - POST   /api/app/token { code, verifier }      the app: the code for a session
 *  - POST   /api/app/page-code                     a code that signs a page shown inside the app in
 *  - GET    /api/app/enter?code=…&to=/learn/…      that page (reached through the site as /app/enter)
 *  - GET    /api/app/courses/:slug                 the contents of a course
 *  - GET    /api/app/courses/:slug/pages/:id       a page to keep on the phone
 *  - GET    /api/app/courses/:slug/pages/:id/video its video as one file
 *  - POST   /api/app/devices { token, platform }   send push notifications to this phone; DELETE to stop
 */
@Controller()
export class AppController {
  constructor(
    private readonly app: AppService,
    private readonly sessions: SessionService,
  ) {}

  private async user(req: HttpRequest) {
    const user = await this.sessions.current(req);
    if (!user) throw new UnauthorizedException({ code: 'SIGNED_OUT', message: 'Log in to continue.' });
    return user;
  }

  @Post('app/authorize')
  @HttpCode(HttpStatus.OK)
  async authorize(@Body() body: { challenge?: unknown }, @Req() req: HttpRequest) {
    return this.app.signInCode(await this.user(req), body?.challenge);
  }

  @Post('app/token')
  @HttpCode(HttpStatus.OK)
  async token(@Body() body: { code?: unknown; verifier?: unknown }, @Req() req: HttpRequest) {
    const userId = await this.app.signInWith(body?.code, body?.verifier);
    return { token: await this.sessions.create(userId, req), user: await this.sessions.userOf(userId) };
  }

  @Post('app/page-code')
  @HttpCode(HttpStatus.OK)
  async pageCode(@Req() req: HttpRequest) {
    return this.app.pageCode(await this.user(req));
  }

  @Get('app/enter')
  async enter(@Query('code') code: unknown, @Query('to') to: unknown, @Req() req: HttpRequest, @Res() res: PageResponse) {
    // Only inside the app: a link like this sent to someone must not sign their browser in as another person.
    if (!String(req.headers['user-agent'] ?? '').includes(APP_USER_AGENT)) throw new ForbiddenException({ code: 'APP_ONLY', message: 'This address works in the Qademy app only.' });
    const path = typeof to === 'string' && /^\/(?![/\\])[^\\\s]*$/.test(to) ? to : '/my-learning';
    await this.sessions.start(await this.app.pageUser(code), req, res, APP_LIMITS.pageHours);
    res.setHeader('Cache-Control', 'no-store');
    res.redirect(303, path);
  }

  @Get('app/courses/:slug')
  async course(@Param('slug') slug: string, @Req() req: HttpRequest) {
    return this.app.course(await this.user(req), slug);
  }

  @Get('app/courses/:slug/pages/:id')
  async page(@Param('slug') slug: string, @Param('id') id: string, @Req() req: HttpRequest) {
    return this.app.page(await this.user(req), slug, id);
  }

  @Get('app/courses/:slug/pages/:id/video')
  async video(@Param('slug') slug: string, @Param('id') id: string, @Req() req: HttpRequest) {
    return this.app.video(await this.user(req), slug, id);
  }

  @Post('app/devices')
  @HttpCode(HttpStatus.NO_CONTENT)
  async addDevice(@Body() body: { token?: unknown; platform?: unknown }, @Req() req: HttpRequest) {
    const user = await this.user(req);
    await this.app.addDevice(user, (await this.sessions.idOf(req))!, body?.token, body?.platform);
  }

  @Delete('app/devices')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeDevice(@Body() body: { token?: unknown }, @Req() req: HttpRequest) {
    await this.app.removeDevice(await this.user(req), body?.token);
  }
}
