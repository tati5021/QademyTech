import { BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import { Allow } from 'class-validator';
import { CouponErrorCode, SaleErrorCode, type NewPlatformCoupon, type NewSale } from '@qademy/shared';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireFinance } from '../auth/staff';
import { PromotionsService } from './promotions.service';

/** Any values are let through here: couponProblems and saleProblems check them and say what is wrong. */
class NewPlatformCouponDto implements NewPlatformCoupon {
  @Allow() code!: string;
  @Allow() percentOff?: number | null;
  @Allow() amountOffMinor?: number | null;
  @Allow() lastDay!: string;
  @Allow() maxUses!: number;
}

class NewSaleDto implements NewSale {
  @Allow() name!: string;
  @Allow() percentOff!: number;
  @Allow() firstDay!: string;
  @Allow() lastDay!: string;
  @Allow() categories!: string[];
}

const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Admin › Coupons and sales (FR-ADM-007): finance and super admins. Every change replies with the page as it is now. */
@Controller('admin')
export class PromotionsController {
  constructor(
    private readonly promotions: PromotionsService,
    private readonly sessions: SessionService,
  ) {}

  /** GET /api/admin/coupons: platform coupons, sales and the categories a sale can cover. */
  @Get('coupons')
  async board(@Req() req: HttpRequest) {
    await requireFinance(this.sessions, req);
    return this.promotions.board();
  }

  @Post('coupons')
  async createCoupon(@Req() req: HttpRequest, @Body() body: NewPlatformCouponDto) {
    return this.promotions.createCoupon(await requireFinance(this.sessions, req), body);
  }

  @Post('coupons/:id/end')
  @HttpCode(HttpStatus.OK)
  async endCoupon(@Req() req: HttpRequest, @Param('id') id: string) {
    const admin = await requireFinance(this.sessions, req);
    if (!ID.test(id)) throw new BadRequestException({ code: CouponErrorCode.NOT_FOUND, message: 'There is no such platform coupon.' });
    return this.promotions.endCoupon(admin, id);
  }

  @Post('sales')
  async createSale(@Req() req: HttpRequest, @Body() body: NewSaleDto) {
    return this.promotions.createSale(await requireFinance(this.sessions, req), body);
  }

  @Post('sales/:id/end')
  @HttpCode(HttpStatus.OK)
  async endSale(@Req() req: HttpRequest, @Param('id') id: string) {
    const admin = await requireFinance(this.sessions, req);
    if (!ID.test(id)) throw new BadRequestException({ code: SaleErrorCode.NOT_FOUND, message: 'There is no such sale.' });
    return this.promotions.endSale(admin, id);
  }
}
