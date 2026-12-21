import { BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import { Allow } from 'class-validator';
import { CouponErrorCode, type NewCoupon } from '@qademy/shared';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireTeacher } from '../auth/staff';
import { CouponsService } from './coupons.service';

/** POST /api/studio/coupons. Any values are let through here: couponProblems checks them and says what is wrong. */
class NewCouponDto implements NewCoupon {
  @Allow() courseSlug!: string;
  @Allow() code!: string;
  @Allow() percentOff?: number | null;
  @Allow() amountOffMinor?: number | null;
  @Allow() lastDay!: string;
  @Allow() maxUses!: number;
}

const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Instructor › Coupons (FR-INS-011). Every change replies with the instructor's coupons as they are now. */
@Controller('studio/coupons')
export class CouponsController {
  constructor(
    private readonly coupons: CouponsService,
    private readonly sessions: SessionService,
  ) {}

  /** GET /api/studio/coupons */
  @Get()
  async list(@Req() req: HttpRequest) {
    return this.coupons.list(await requireTeacher(this.sessions, req));
  }

  /** POST /api/studio/coupons { courseSlug, code, percentOff | amountOffMinor, lastDay, maxUses } */
  @Post()
  async create(@Req() req: HttpRequest, @Body() body: NewCouponDto) {
    return this.coupons.create(await requireTeacher(this.sessions, req), body);
  }

  /** POST /api/studio/coupons/:id/end */
  @Post(':id/end')
  @HttpCode(HttpStatus.OK)
  async end(@Req() req: HttpRequest, @Param('id') id: string) {
    const user = await requireTeacher(this.sessions, req);
    if (!ID.test(id)) throw new BadRequestException({ code: CouponErrorCode.NOT_FOUND, message: 'There is no such coupon.' });
    return this.coupons.end(user, id);
  }
}
