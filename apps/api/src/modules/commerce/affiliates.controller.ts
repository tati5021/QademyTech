import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put, Req, Res } from '@nestjs/common';
import { IsBoolean, IsNumber, IsOptional, IsString, MaxLength } from 'class-validator';
import { AFFILIATE_COOKIE, CONSENT_COOKIE, readConsent } from '@qademy/shared';
import { cookieOptions, readCookie, SessionService, type HttpRequest, type HttpResponse } from '../auth/session.service';
import { requireFinance, requireSignedIn } from '../auth/staff';
import { AffiliatesService } from './affiliates.service';

class JoinDto {
  @IsOptional() @IsBoolean() acceptTerms?: boolean;
  @IsOptional() @IsString() @MaxLength(20) termsVersion?: string;
}
class ProgramDto {
  @IsNumber() commissionPct!: number;
  @IsNumber() windowDays!: number;
  @IsNumber() tdsBasisPoints!: number;
}
class SuspendDto {
  @IsBoolean() suspended!: boolean;
  @IsOptional() @IsString() @MaxLength(2000) reason?: string;
}

type Reply = HttpResponse & { redirect(status: number, url: string): void; setHeader(n: string, v: string): void };

/** The affiliate program (FR-PAY-011). */
@Controller('affiliate')
export class AffiliateController {
  constructor(
    private readonly affiliates: AffiliatesService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async home(@Req() req: HttpRequest) {
    return this.affiliates.home(await requireSignedIn(this.sessions, req));
  }

  @Get('link')
  async link(@Req() req: HttpRequest) {
    return this.affiliates.link(await requireSignedIn(this.sessions, req));
  }

  @Post('join')
  @HttpCode(HttpStatus.OK)
  async join(@Req() req: HttpRequest, @Body() body: JoinDto) {
    return this.affiliates.join(await requireSignedIn(this.sessions, req), body);
  }

  /** GET /api/affiliate/go/:code, on the site as /r/:code: remembers the link and opens the page it is for. */
  @Get('go/:code')
  async go(@Param('code') code: string, @Req() req: HttpRequest, @Res() res: Reply) {
    return this.follow(code, '/', req, res);
  }

  @Get('go/:code/courses')
  async goCatalog(@Param('code') code: string, @Req() req: HttpRequest, @Res() res: Reply) {
    return this.follow(code, '/courses', req, res);
  }

  @Get('go/:code/courses/:slug')
  async goCourse(@Param('code') code: string, @Param('slug') slug: string, @Req() req: HttpRequest, @Res() res: Reply) {
    return this.follow(code, `/courses/${slug}`, req, res);
  }

  private async follow(code: string, path: string, req: HttpRequest, res: Reply) {
    // Only a page being opened counts, not a picture or frame on another site that points at the link.
    const opened = [undefined, 'document'].includes(req.headers['sec-fetch-dest'] as string | undefined);
    const { url, click } = await this.affiliates.follow(code, path, opened ? String(req.headers['user-agent'] ?? '') : '');
    // Only with the visitor's consent (NFR-005). Before they choose, the page gets the click, for the banner to send back.
    const consent = readConsent(readCookie(req, CONSENT_COOKIE));
    if (click && consent?.partners) res.cookie(AFFILIATE_COOKIE, click.id, { ...cookieOptions(), maxAge: click.days * 86_400_000 });
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex');
    res.redirect(302, click && !consent ? `${url}?ref=${click.id}` : url);
  }
}

/** Admin › Affiliates: finance and super admins. Every change replies with the board as it is now. */
@Controller('admin/affiliates')
export class AdminAffiliatesController {
  constructor(
    private readonly affiliates: AffiliatesService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async board(@Req() req: HttpRequest) {
    await requireFinance(this.sessions, req);
    return this.affiliates.board();
  }

  @Put('settings')
  async settings(@Req() req: HttpRequest, @Body() body: ProgramDto) {
    return this.affiliates.setProgram(await requireFinance(this.sessions, req), body);
  }

  @Put(':id/suspended')
  async suspend(@Req() req: HttpRequest, @Param('id') id: string, @Body() body: SuspendDto) {
    return this.affiliates.setSuspended(await requireFinance(this.sessions, req), id, body.suspended, body.reason);
  }
}
