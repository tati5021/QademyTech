import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put, Req } from '@nestjs/common';
import { IsBoolean, IsIn, IsInt } from 'class-validator';
import { SUBSCRIPTION_PLANS, type SubscriptionPlan } from '@qademy/shared';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireFinance, requireSignedIn, requireTeacher } from '../auth/staff';
import { SubscriptionsService } from './subscriptions.service';

/** POST /api/subscription/checkout: the plan, and the price the learner saw. */
class SubscribeDto {
  @IsIn(SUBSCRIPTION_PLANS, { message: 'Choose the monthly or the annual subscription.' }) plan!: SubscriptionPlan;
  @IsInt({ message: 'Reload the page to see the price.' }) priceMinor!: number;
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
    return this.subscriptions.checkout(await requireSignedIn(this.sessions, req), body.plan, body.priceMinor);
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

  /** POST /api/admin/subscriptions/reminders: send the reminders due now instead of waiting for the hourly check. */
  @Post('reminders')
  @HttpCode(HttpStatus.OK)
  async remind(@Req() req: HttpRequest) {
    await requireFinance(this.sessions, req);
    return this.subscriptions.remind();
  }
}
