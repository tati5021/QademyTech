import { Body, Controller, Get, Header, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import { IsInt, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { AFFILIATE_COOKIE } from '@qademy/shared';
import { readCookie, SessionService, type HttpRequest } from '../auth/session.service';
import { requireSignedIn } from '../auth/staff';
import { GiftsService } from './gifts.service';

/** Who it is for: checked by giftProblems, which says what is wrong by field. */
class GiftToDto {
  @IsString({ message: 'Enter the email address to send the gift to.' }) @MaxLength(1000) email!: string;
  @IsOptional() @IsString() @MaxLength(1000) name?: string | null;
  @IsOptional() @IsString() @MaxLength(5000) message?: string | null;
}
class GiftCheckoutDto extends GiftToDto {
  @IsString() @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { message: 'slug is not a course address' }) slug!: string;
  @IsInt({ message: 'Reload the page to see the price.' }) priceMinor!: number;
}

/** Courses bought as a gift (FR-PAY-010). */
@Controller('gifts')
export class GiftsController {
  constructor(
    private readonly gifts: GiftsService,
    private readonly sessions: SessionService,
  ) {}

  /** GET /api/gifts: the gifts this person bought. */
  @Get()
  async sent(@Req() req: HttpRequest) {
    return this.gifts.sent(await requireSignedIn(this.sessions, req));
  }

  @Post('checkout')
  @HttpCode(HttpStatus.OK)
  async checkout(@Req() req: HttpRequest, @Body() body: GiftCheckoutDto) {
    return this.gifts.checkout(await requireSignedIn(this.sessions, req), body.slug, body.priceMinor, body, readCookie(req, AFFILIATE_COOKIE));
  }

  @Post(':id/send')
  @HttpCode(HttpStatus.OK)
  async resend(@Req() req: HttpRequest, @Param('id') id: string, @Body() body: GiftToDto) {
    return this.gifts.resend(await requireSignedIn(this.sessions, req), id, body);
  }

  /** GET /api/gifts/open/:token: what the link shows, before logging in too. */
  @Get('open/:token')
  @Header('Cache-Control', 'private, no-store')
  async view(@Req() req: HttpRequest, @Param('token') token: string) {
    return this.gifts.view(token, await this.sessions.current(req));
  }

  @Post('open/:token')
  @HttpCode(HttpStatus.OK)
  async accept(@Req() req: HttpRequest, @Param('token') token: string) {
    return this.gifts.accept(token, await requireSignedIn(this.sessions, req));
  }
}
