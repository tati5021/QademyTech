import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Req, UnauthorizedException } from '@nestjs/common';
import { AFFILIATE_COOKIE, type SessionUser } from '@qademy/shared';
import { readCookie, SessionService, type HttpRequest } from '../auth/session.service';
import { CartCheckoutDto, CheckoutDto } from './commerce.dto';
import { CartService } from './cart.service';

/** The learner's cart (FR-PAY-001). Every change replies with the cart as it is now. */
@Controller('cart')
export class CartController {
  constructor(
    private readonly cart: CartService,
    private readonly sessions: SessionService,
  ) {}

  private async requireUser(req: HttpRequest): Promise<SessionUser> {
    const user = await this.sessions.current(req);
    if (!user) throw new UnauthorizedException({ code: 'NOT_SIGNED_IN', message: 'Log in to continue.' });
    return user;
  }

  /** GET /api/cart */
  @Get()
  async read(@Req() req: HttpRequest) {
    return this.cart.read(await this.requireUser(req));
  }

  /** POST /api/cart { slug }: add a paid course. */
  @Post()
  @HttpCode(HttpStatus.OK)
  async add(@Body() body: CheckoutDto, @Req() req: HttpRequest) {
    return this.cart.add(await this.requireUser(req), body.slug);
  }

  /** POST /api/cart/checkout { slugs, totalMinor }: one order for the whole cart, ready to pay (see payments/verify). */
  @Post('checkout')
  @HttpCode(HttpStatus.OK)
  async checkout(@Body() body: CartCheckoutDto, @Req() req: HttpRequest) {
    return this.cart.checkout(await this.requireUser(req), body, readCookie(req, AFFILIATE_COOKIE));
  }

  /** DELETE /api/cart/:slug */
  @Delete(':slug')
  async remove(@Param('slug') slug: string, @Req() req: HttpRequest) {
    return this.cart.remove(await this.requireUser(req), slug);
  }
}
