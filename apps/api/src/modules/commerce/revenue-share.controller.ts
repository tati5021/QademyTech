import { Body, Controller, Get, Param, Put, Req } from '@nestjs/common';
import { IsDefined, IsInt, Max, Min, ValidateIf } from 'class-validator';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireFinance } from '../auth/staff';
import { RevenueShareService } from './revenue-share.service';

const WHOLE = { message: 'Give the share as a whole number from 0 to 100.' };

/** PUT /api/admin/revenue-share: the instructor's percentage for each kind of sale. */
class RatesDto {
  @IsInt(WHOLE) @Min(0, WHOLE) @Max(100, WHOLE) STANDARD!: number;
  @IsInt(WHOLE) @Min(0, WHOLE) @Max(100, WHOLE) INSTRUCTOR_COUPON!: number;
  @IsInt(WHOLE) @Min(0, WHOLE) @Max(100, WHOLE) AFFILIATE!: number;
}

/** PUT /api/admin/revenue-share/instructors/:id: null goes back to the standard share. */
class OwnShareDto {
  @ValidateIf((_, v) => v !== null) @IsDefined(WHOLE) @IsInt(WHOLE) @Min(0, WHOLE) @Max(100, WHOLE) pct!: number | null;
}

/** Admin › Revenue share (FR-PAY-007): finance and super admins. Every change replies with the settings as they are now. */
@Controller('admin/revenue-share')
export class RevenueShareController {
  constructor(
    private readonly share: RevenueShareService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async read(@Req() req: HttpRequest) {
    await requireFinance(this.sessions, req);
    return this.share.settings();
  }

  @Put()
  async setRates(@Req() req: HttpRequest, @Body() body: RatesDto) {
    return this.share.setRates(await requireFinance(this.sessions, req), body);
  }

  @Put('instructors/:id')
  async setOwn(@Req() req: HttpRequest, @Param('id') id: string, @Body() body: OwnShareDto) {
    return this.share.setOwn(await requireFinance(this.sessions, req), id, body.pct);
  }
}
