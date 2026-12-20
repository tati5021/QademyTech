import { BadRequestException, Body, Controller, Get, Headers, HttpCode, Param, Post, Put, Query, Req, Res } from '@nestjs/common';
import { IsBoolean, IsInt, IsOptional, IsString, MaxLength } from 'class-validator';
import { PAYOUT_STATUS_LABEL, type PayoutStatus, type TransactionQuery } from '@qademy/shared';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireFinance } from '../auth/staff';
import { PayoutsService } from './payouts.service';

const WHOLE = { message: 'Give whole numbers.' };

/** PUT /api/admin/payouts/settings */
class RulesDto {
  @IsInt(WHOLE) minimumMinor!: number;
  @IsInt(WHOLE) tdsBasisPoints!: number;
  @IsInt(WHOLE) payoutDay!: number;
}
/** POST /api/admin/payouts/runs */
class RunDto {
  @IsString({ message: 'Give the month as 2026-11.' }) @MaxLength(7, { message: 'Give the month as 2026-11.' }) month!: string;
}
/** POST /api/admin/payouts/:id/hold, PUT /api/admin/payouts/instructors/:id/hold */
class HoldDto {
  @IsOptional() @IsString() @MaxLength(2000) reason?: string;
}
class InstructorHoldDto extends HoldDto {
  @IsBoolean({ message: 'Say whether to hold or release.' }) held!: boolean;
}

type Reply = { setHeader(n: string, v: string): void; send(b: Buffer): void };
const asStatus = (s?: string): PayoutStatus | null => (s && s in PAYOUT_STATUS_LABEL ? (s as PayoutStatus) : null);
const asPage = (p?: string) => (/^\d{1,6}$/.test(p ?? '') ? Number(p) : 1);

/**
 * Admin › Payouts (FR-INS-020, FR-ADM-006): finance and super admins. Every change replies with the board as it is now.
 */
@Controller('admin/payouts')
export class PayoutsController {
  constructor(
    private readonly payouts: PayoutsService,
    private readonly sessions: SessionService,
  ) {}

  /** GET /api/admin/payouts?status=ON_HOLD&page=1 */
  @Get()
  async board(@Req() req: HttpRequest, @Query('status') status?: string, @Query('page') page?: string) {
    await requireFinance(this.sessions, req);
    return this.payouts.board(asPage(page), asStatus(status));
  }

  @Put('settings')
  async rules(@Req() req: HttpRequest, @Body() body: RulesDto) {
    return this.payouts.setRules(await requireFinance(this.sessions, req), body);
  }

  /** Start the run for a month that is over, when the automatic run is off or to pay before the payout day. */
  @Post('runs')
  @HttpCode(200)
  async run(@Req() req: HttpRequest, @Body() body: RunDto) {
    const admin = await requireFinance(this.sessions, req);
    const summary = await this.payouts.run(body.month, admin);
    return { summary, board: await this.payouts.board() };
  }

  @Post('instructors/:id/pay')
  @HttpCode(200)
  async payNow(@Req() req: HttpRequest, @Param('id') id: string) {
    return this.payouts.payNow(await requireFinance(this.sessions, req), id);
  }

  @Put('instructors/:id/hold')
  async holdInstructor(@Req() req: HttpRequest, @Param('id') id: string, @Body() body: InstructorHoldDto) {
    return this.payouts.holdInstructor(await requireFinance(this.sessions, req), id, body.held, body.reason);
  }

  @Post(':id/hold')
  @HttpCode(200)
  async hold(@Req() req: HttpRequest, @Param('id') id: string, @Body() body: HoldDto) {
    return this.payouts.hold(await requireFinance(this.sessions, req), id, body.reason);
  }

  @Post(':id/release')
  @HttpCode(200)
  async release(@Req() req: HttpRequest, @Param('id') id: string) {
    return this.payouts.release(await requireFinance(this.sessions, req), id);
  }
}

/** Admin › Transactions (FR-ADM-006): every order, for finance and super admins. */
@Controller('admin/transactions')
export class TransactionsController {
  constructor(
    private readonly payouts: PayoutsService,
    private readonly sessions: SessionService,
  ) {}

  /** GET /api/admin/transactions?status=PAID&q=&from=2026-12-01&to=2026-12-31&page=1 */
  @Get()
  async list(@Req() req: HttpRequest, @Query() q: Record<string, string>) {
    await requireFinance(this.sessions, req);
    return this.payouts.transactions(this.query(q));
  }

  /** GET /api/admin/transactions/export: the same filters, as CSV. */
  @Get('export')
  async export(@Req() req: HttpRequest, @Query() q: Record<string, string>, @Res() res: Reply) {
    await requireFinance(this.sessions, req);
    const csv = await this.payouts.transactionsCsv(this.query(q));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="qademy-transactions-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(Buffer.from(csv, 'utf8'));
  }

  private query(q: Record<string, string>): TransactionQuery {
    const one = (k: string) => (typeof q[k] === 'string' ? q[k].slice(0, 100) : undefined);
    return { status: one('status'), q: one('q'), from: one('from'), to: one('to'), page: asPage(one('page')) };
  }
}

/** POST /api/payouts/webhooks/razorpayx: RazorpayX tells how a payout ended. */
@Controller('payouts')
export class PayoutWebhookController {
  constructor(private readonly payouts: PayoutsService) {}

  @Post('webhooks/razorpayx')
  @HttpCode(200)
  async razorpayx(@Req() req: HttpRequest & { rawBody?: Buffer }, @Headers('x-razorpay-signature') signature?: string) {
    if (!(await this.payouts.webhook(req.rawBody, signature))) {
      throw new BadRequestException({ code: 'BAD_SIGNATURE', message: 'The webhook signature is not valid.' });
    }
    return { ok: true };
  }
}
