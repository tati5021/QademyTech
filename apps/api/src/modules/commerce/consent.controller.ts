import { Body, Controller, HttpCode, HttpStatus, Put, Res } from '@nestjs/common';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { AFFILIATE_COOKIE, CONSENT_COOKIE, CONSENT_DAYS, writeConsent, type ConsentChoices } from '@qademy/shared';
import { cookieOptions, type HttpResponse } from '../auth/session.service';
import { AffiliatesService } from './affiliates.service';

const DAY_MS = 86_400_000;

class ConsentDto {
  @IsBoolean() partners!: boolean;
  @IsBoolean() videos!: boolean;
  @IsBoolean() statistics!: boolean;
  /** The affiliate link the visitor came by before choosing. */
  @IsOptional() @IsString() @MaxLength(40) ref?: string;
}

/** Cookie consent (NFR-005), for everyone, logged in or not; on the site as PUT /cookies/choice. */
@Controller('consent')
export class ConsentController {
  constructor(private readonly affiliates: AffiliatesService) {}

  /** PUT /api/consent { partners, videos, statistics, ref? }: keep the choices, and remember or forget the affiliate link with them. */
  @Put()
  @HttpCode(HttpStatus.OK)
  async choose(@Body() { partners, videos, statistics, ref }: ConsentDto, @Res({ passthrough: true }) res: HttpResponse): Promise<ConsentChoices> {
    // Not httpOnly: the course player and promo videos read it.
    res.cookie(CONSENT_COOKIE, writeConsent({ partners, videos, statistics }), { ...cookieOptions(), httpOnly: false, maxAge: CONSENT_DAYS * DAY_MS });
    if (!partners) res.clearCookie(AFFILIATE_COOKIE, cookieOptions());
    else if (ref) {
      const ms = await this.affiliates.clickTimeLeft(ref);
      if (ms > 0) res.cookie(AFFILIATE_COOKIE, ref, { ...cookieOptions(), maxAge: ms });
    }
    return { partners, videos, statistics };
  }
}
