import { Body, Controller, Delete, Get, Header, HttpCode, HttpStatus, Param, Post, Put, Req, Res } from '@nestjs/common';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, IsOptional, IsString, Matches, MaxLength, ValidateNested } from 'class-validator';
import { AFFILIATE_COOKIE } from '@qademy/shared';
import { readCookie, SessionService, type HttpRequest } from '../auth/session.service';
import { requireSignedIn } from '../auth/staff';
import { BusinessService } from './business.service';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Checked by companyProblems, which says what is wrong by field. */
class CompanyDto {
  @IsString({ message: 'Give the company’s name.' }) @MaxLength(1000) name!: string;
  @IsOptional() @IsString() @MaxLength(100) gstin?: string | null;
  @IsOptional() @IsString() @MaxLength(2000) address?: string | null;
}
class SeatDto {
  @IsString() @Matches(SLUG, { message: 'slug is not a course address' }) slug!: string;
  @IsInt({ message: 'Give a whole number of seats.' }) seats!: number;
}
class QuoteDto {
  @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => SeatDto) items!: SeatDto[];
}
class SeatCheckoutDto extends QuoteDto {
  @IsInt({ message: 'Reload the page to see the price.' }) totalMinor!: number;
}
class CoursesDto {
  @IsArray() @ArrayMaxSize(100) @Matches(SLUG, { each: true, message: 'Choose from the courses you have seats for.' }) slugs!: string[];
}
class InviteDto extends CoursesDto {
  @IsString({ message: 'Enter at least one email address.' }) @MaxLength(30_000) people!: string;
}
interface Reply {
  setHeader(name: string, value: string): void;
  send(body: Buffer): void;
}

/** Seats for teams (FR-PAY-012): a company's manager, and the employees who join. Everyone acts only on their own. */
@Controller('business')
export class BusinessController {
  constructor(
    private readonly business: BusinessService,
    private readonly sessions: SessionService,
  ) {}

  private me(req: HttpRequest) {
    return requireSignedIn(this.sessions, req);
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async view(@Req() req: HttpRequest) {
    return this.business.view(await this.me(req));
  }

  @Put('company')
  async company(@Req() req: HttpRequest, @Body() body: CompanyDto) {
    return this.business.saveCompany(await this.me(req), body);
  }

  @Post('quote')
  @HttpCode(HttpStatus.OK)
  async quote(@Req() req: HttpRequest, @Body() body: QuoteDto) {
    return this.business.quote(await this.me(req), body.items);
  }

  @Post('checkout')
  @HttpCode(HttpStatus.OK)
  async checkout(@Req() req: HttpRequest, @Body() body: SeatCheckoutDto) {
    return this.business.checkout(await this.me(req), body.items, body.totalMinor, readCookie(req, AFFILIATE_COOKIE));
  }

  @Get('report')
  async report(@Req() req: HttpRequest, @Res() res: Reply) {
    const csv = await this.business.report(await this.me(req));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="qademy-team-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(Buffer.from(csv, 'utf8'));
  }

  @Post('people')
  async invite(@Req() req: HttpRequest, @Body() body: InviteDto) {
    return this.business.invite(await this.me(req), body.people, body.slugs);
  }

  @Post('people/:id/send')
  @HttpCode(HttpStatus.OK)
  async resend(@Req() req: HttpRequest, @Param('id') id: string) {
    return this.business.resend(await this.me(req), id);
  }

  @Post('people/:id/courses')
  @HttpCode(HttpStatus.OK)
  async give(@Req() req: HttpRequest, @Param('id') id: string, @Body() body: CoursesDto) {
    return this.business.give(await this.me(req), id, body.slugs);
  }

  @Delete('people/:id/courses/:slug')
  async takeBack(@Req() req: HttpRequest, @Param('id') id: string, @Param('slug') slug: string) {
    return this.business.takeBack(await this.me(req), id, slug);
  }

  @Delete('people/:id')
  async remove(@Req() req: HttpRequest, @Param('id') id: string) {
    return this.business.remove(await this.me(req), id);
  }

  @Delete('memberships/:id')
  async leave(@Req() req: HttpRequest, @Param('id') id: string) {
    return this.business.leave(await this.me(req), id);
  }

  @Get('join/:token')
  @Header('Cache-Control', 'private, no-store')
  async invitation(@Req() req: HttpRequest, @Param('token') token: string) {
    return this.business.invitation(token, await this.sessions.current(req));
  }

  @Post('join/:token')
  @HttpCode(HttpStatus.OK)
  async join(@Req() req: HttpRequest, @Param('token') token: string) {
    return this.business.join(token, await this.me(req));
  }
}
