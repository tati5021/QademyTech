import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Param, Post, Req, Res, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { AFFILIATE_COOKIE, type PaymentsConfig, type SessionUser } from '@qademy/shared';
import { readCookie, SessionService, type HttpRequest } from '../auth/session.service';
import { BuyDto, CouponCheckDto, SandboxDto, VerifyDto } from './commerce.dto';
import { CommerceService } from './commerce.service';

/** Checkout, payment confirmation, the Razorpay webhook and the purchase history (FR-PAY-001, FR-PAY-002). */
@Controller('payments')
export class CommerceController {
  constructor(
    private readonly commerce: CommerceService,
    private readonly sessions: SessionService,
  ) {}

  private async requireUser(req: HttpRequest): Promise<SessionUser> {
    const user = await this.sessions.current(req);
    if (!user) throw new UnauthorizedException({ code: 'NOT_SIGNED_IN', message: 'Log in to continue.' });
    return user;
  }

  /** GET /api/payments/config: which checkout the site uses (RAZORPAY, SANDBOX, or null when off). */
  @Get('config')
  config(): PaymentsConfig {
    return { gateway: this.commerce.gateway() };
  }

  /** POST /api/payments/checkout { slug }: an order for a paid course, ready to pay. */
  @Post('checkout')
  @HttpCode(HttpStatus.OK)
  async checkout(@Body() body: BuyDto, @Req() req: HttpRequest) {
    return this.commerce.checkout(await this.requireUser(req), body.slug, body.coupon, readCookie(req, AFFILIATE_COOKIE));
  }

  /** POST /api/payments/coupon { code, slugs }: what a coupon takes off these courses, or why it can't be used (FR-PAY-005). */
  @Post('coupon')
  @HttpCode(HttpStatus.OK)
  async coupon(@Body() body: CouponCheckDto, @Req() req: HttpRequest) {
    return this.commerce.couponCheck(await this.requireUser(req), body.code, body.slugs);
  }

  /** POST /api/payments/verify: Razorpay Checkout's reply; enrols the learner when the signature is valid. */
  @Post('verify')
  @HttpCode(HttpStatus.OK)
  async verify(@Body() body: VerifyDto, @Req() req: HttpRequest) {
    return this.commerce.verify(await this.requireUser(req), body);
  }

  /** POST /api/payments/sandbox/complete { orderId, outcome }: the local test checkout (404 unless it is in use). */
  @Post('sandbox/complete')
  @HttpCode(HttpStatus.OK)
  async sandbox(@Body() body: SandboxDto, @Req() req: HttpRequest) {
    return this.commerce.sandboxComplete(await this.requireUser(req), body.orderId, body.outcome, body);
  }

  /** POST /api/payments/webhooks/razorpay: Razorpay's server-to-server events, checked against the raw body. */
  @Post('webhooks/razorpay')
  @HttpCode(HttpStatus.OK)
  async razorpayWebhook(@Req() req: HttpRequest & { rawBody?: Buffer }, @Headers('x-razorpay-signature') signature?: string) {
    if (!(await this.commerce.webhook(req.rawBody, signature))) {
      throw new BadRequestException({ code: 'BAD_SIGNATURE', message: 'The webhook signature is not valid.' });
    }
    return { ok: true };
  }

  /** GET /api/payments/orders: the learner's purchase history. */
  @Get('orders')
  async orders(@Req() req: HttpRequest) {
    return this.commerce.orders(await this.requireUser(req));
  }

  /** GET /api/payments/orders/:id/invoice: the tax invoice (or receipt) PDF of a paid order (FR-DSH-003). */
  @Get('orders/:id/invoice')
  async invoice(@Param('id') id: string, @Req() req: HttpRequest, @Res() res: { setHeader(n: string, v: string): void; send(b: Buffer): void }) {
    const { pdf, filename } = await this.commerce.invoiceFor(await this.requireUser(req), id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(Buffer.from(pdf));
  }
}
