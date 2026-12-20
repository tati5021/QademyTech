import { BadRequestException, Body, Controller, Delete, Get, Param, Post, Req } from '@nestjs/common';
import { IsInt } from 'class-validator';
import { PriceTierErrorCode } from '@qademy/shared';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireFinance } from '../auth/staff';
import { PriceTiersService } from './price-tiers.service';

/** POST /api/admin/price-tiers: the new tier in paise; priceTierProblem checks the rest. */
class AddTierDto {
  @IsInt({ message: 'Give the tier in whole rupees, such as 1500.' }) amountMinor!: number;
}

/** Admin › Price tiers (FR-INS-010): finance and super admins. Every change replies with the tiers as they are now. */
@Controller('admin/price-tiers')
export class PriceTiersController {
  constructor(
    private readonly tiers: PriceTiersService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async read(@Req() req: HttpRequest) {
    await requireFinance(this.sessions, req);
    return this.tiers.board();
  }

  @Post()
  async add(@Req() req: HttpRequest, @Body() body: AddTierDto) {
    return this.tiers.add(await requireFinance(this.sessions, req), body.amountMinor);
  }

  @Delete(':amountMinor')
  async remove(@Req() req: HttpRequest, @Param('amountMinor') amount: string) {
    const admin = await requireFinance(this.sessions, req);
    if (!/^\d{1,9}$/.test(amount)) throw new BadRequestException({ code: PriceTierErrorCode.INVALID, message: 'Give the tier in paise, such as 150000.' });
    return this.tiers.remove(admin, Number(amount));
  }
}
