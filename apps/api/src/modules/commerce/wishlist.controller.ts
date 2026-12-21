import { Controller, Delete, Get, HttpCode, HttpStatus, NotFoundException, Param, Put, Req, UnauthorizedException } from '@nestjs/common';
import type { SessionUser } from '@qademy/shared';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { isCourseSlug } from '../catalog/catalog.dto';
import { WishlistService } from './wishlist.service';

/** The learner's wishlist (FR-DSC-006). Every change replies with the slugs on it now. */
@Controller('wishlist')
export class WishlistController {
  constructor(
    private readonly wishlist: WishlistService,
    private readonly sessions: SessionService,
  ) {}

  private async requireUser(req: HttpRequest): Promise<SessionUser> {
    const user = await this.sessions.current(req);
    if (!user) throw new UnauthorizedException({ code: 'NOT_SIGNED_IN', message: 'Log in to keep a wishlist.' });
    return user;
  }

  private static slug(slug: string): string {
    if (!isCourseSlug(slug)) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no published course at this address.' });
    return slug;
  }

  /** GET /api/wishlist */
  @Get()
  async list(@Req() req: HttpRequest) {
    return this.wishlist.list(await this.requireUser(req));
  }

  /** GET /api/wishlist/slugs */
  @Get('slugs')
  async slugs(@Req() req: HttpRequest) {
    return this.wishlist.slugs(await this.requireUser(req));
  }

  /** PUT /api/wishlist/:slug */
  @Put(':slug')
  @HttpCode(HttpStatus.OK)
  async add(@Param('slug') slug: string, @Req() req: HttpRequest) {
    return this.wishlist.add(await this.requireUser(req), WishlistController.slug(slug));
  }

  /** DELETE /api/wishlist/:slug */
  @Delete(':slug')
  async remove(@Param('slug') slug: string, @Req() req: HttpRequest) {
    return this.wishlist.remove(await this.requireUser(req), WishlistController.slug(slug));
  }
}
