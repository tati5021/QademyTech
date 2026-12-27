import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put, Req } from '@nestjs/common';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches } from 'class-validator';
import { SUBSCRIPTION_PLANS, type SubscriptionPlan } from '@qademy/shared';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireFinance, requireSignedIn, requireTeacher } from '../auth/staff';
import { RenewalsService } from './renewals.service';
import { SubscriptionsService } from './subscriptions.service';

/** POST /api/subscription/checkout: the plan, and the price the learner saw. */
class SubscribeDto {
  @IsIn(SUBSCRIPTION_PLANS, { message: 'Choose the monthly or the annual subscription.' }) plan!: SubscriptionPlan;
  @IsInt({ message: 'Reload the page to see the price.' }) priceMinor!: number;
  /** Charge the next periods automatically, until they cancel. */
  @IsOptional() @IsBoolean() autoRenew?: boolean;
}

/** POST /api/subscription/auto-renew: the price the learner saw, for their own plan. */
class AutoRenewDto {
  @IsInt({ message: 'Reload the page to see the price.' }) priceMinor!: number;
}

/** POST /api/subscription/auto-renew/confirm: Razorpay Checkout's reply, or the test checkout's button. */
class ConfirmRenewalDto {
  @IsString() @Matches(/^[A-Za-z0-9_]{1,64}$/) mandateId!: string;
  @IsOptional() @IsIn(['paid', 'failed']) outcome?: 'paid' | 'failed';
  @IsOptional() @IsString() @Matches(/^pay_[A-Za-z0-9]{1,40}$/) razorpayPaymentId?: string;
  @IsOptional() @IsString() @Matches(/^[0-9a-f]{64}$/i) razorpaySignature?: string;
}

const CHOICE = { message: 'Say for both whether the course is in: the subscription catalog, and platform-wide sales.' };
class ProgramDto {
  @IsBoolean(CHOICE) inSubscription!: boolean;
  @IsBoolean(CHOICE) inSales!: boolean;
}

/** The values themselves are checked by subscriptionRulesProblems. */
class RulesDto {
  @IsBoolean({ message: 'Say whether subscriptions are on sale.' }) open!: boolean;
  @IsInt({ message: 'Give the monthly price in whole rupees.' }) monthlyMinor!: number;
  @IsInt({ message: 'Give the annual price in whole rupees.' }) annualMinor!: number;
  @IsInt({ message: 'Give the instructors’ share as a whole number from 0 to 100.' }) poolPct!: number;
}

/** The subscription offer and the learner's own subscription (FR-PAY-008, FR-PAY-009). */
@Controller('subscription')
export class SubscriptionController {
  constructor(
    private readonly subscriptions: SubscriptionsService,
    private readonly renewals: RenewalsService,
    private readonly sessions: SessionService,
  ) {}

  /** GET /api/subscription: for everyone; with the person's own subscription when signed in. */
  @Get()
  async offer(@Req() req: HttpRequest) {
    return this.subscriptions.offer(await this.sessions.current(req));
  }

  @Post('checkout')
  @HttpCode(HttpStatus.OK)
  async checkout(@Req() req: HttpRequest, @Body() body: SubscribeDto) {
    return this.subscriptions.checkout(await requireSignedIn(this.sessions, req), body.plan, body.priceMinor, body.autoRenew ?? false);
  }

  /** Turn automatic renewal on for a running subscription: agreed to at the checkout, and charged from its end. */
  @Post('auto-renew')
  @HttpCode(HttpStatus.OK)
  async autoRenew(@Req() req: HttpRequest, @Body() body: AutoRenewDto) {
    return this.subscriptions.turnOnRenewal(await requireSignedIn(this.sessions, req), body.priceMinor);
  }

  @Post('auto-renew/confirm')
  @HttpCode(HttpStatus.OK)
  async confirmRenewal(@Req() req: HttpRequest, @Body() body: ConfirmRenewalDto) {
    return this.renewals.confirm(await requireSignedIn(this.sessions, req), body);
  }

  @Post('cancel')
  @HttpCode(HttpStatus.OK)
  async cancel(@Req() req: HttpRequest) {
    return this.subscriptions.setCancelled(await requireSignedIn(this.sessions, req), true);
  }

  @Post('resume')
  @HttpCode(HttpStatus.OK)
  async resume(@Req() req: HttpRequest) {
    return this.subscriptions.setCancelled(await requireSignedIn(this.sessions, req), false);
  }
}

/** Instructor › Subscriptions and sales (FR-INS-012): which of their courses are in the subscription catalog and in sales. */
@Controller('instructor/programs')
export class ProgramsController {
  constructor(
    private readonly subscriptions: SubscriptionsService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async read(@Req() req: HttpRequest) {
    return this.subscriptions.programs(await requireTeacher(this.sessions, req));
  }

  @Put(':slug')
  async set(@Req() req: HttpRequest, @Param('slug') slug: string, @Body() body: ProgramDto) {
    return this.subscriptions.setProgram(await requireTeacher(this.sessions, req), slug, body);
  }
}

/** Admin › Subscriptions (FR-PAY-008): finance and super admins. */
@Controller('admin/subscriptions')
export class AdminSubscriptionsController {
  constructor(
    private readonly subscriptions: SubscriptionsService,
    private readonly renewals: RenewalsService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async read(@Req() req: HttpRequest) {
    await requireFinance(this.sessions, req);
    return this.subscriptions.board();
  }

  @Put()
  async setRules(@Req() req: HttpRequest, @Body() body: RulesDto) {
    return this.subscriptions.setRules(await requireFinance(this.sessions, req), body);
  }

  @Put('courses/:slug')
  async setHouse(@Req() req: HttpRequest, @Param('slug') slug: string, @Body() body: ProgramDto) {
    return this.subscriptions.setHouse(await requireFinance(this.sessions, req), slug, body);
  }

  /** POST /api/admin/subscriptions/reminders: make the renewals and send the reminders due now instead of waiting for the hourly check. */
  @Post('reminders')
  @HttpCode(HttpStatus.OK)
  async remind(@Req() req: HttpRequest) {
    await requireFinance(this.sessions, req);
    const renewals = await this.renewals.check();
    return { ...(await this.subscriptions.remind()), renewals };
  }
}
