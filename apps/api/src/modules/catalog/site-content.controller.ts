import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Req } from '@nestjs/common';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireReviewer } from '../auth/staff';
import { BannerDto, BannerOrderDto, CreateLandingPageDto, FeaturedDto, UpdateLandingPageDto } from './site-content.dto';
import { SiteContentService } from './site-content.service';

/** Admin › Site content (FR-ADM-010): super admins and content moderators. Every change replies with all of it as it is now. */
@Controller('admin/site-content')
export class SiteContentController {
  constructor(
    private readonly content: SiteContentService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async read(@Req() req: HttpRequest) {
    await requireReviewer(this.sessions, req);
    return this.content.board();
  }

  @Post('banners')
  async addBanner(@Req() req: HttpRequest, @Body() body: BannerDto) {
    return this.content.addBanner(await requireReviewer(this.sessions, req), body);
  }

  /** PUT /api/admin/site-content/banners/order { ids }: every banner, in its new order. */
  @Put('banners/order')
  async orderBanners(@Req() req: HttpRequest, @Body() body: BannerOrderDto) {
    return this.content.orderBanners(await requireReviewer(this.sessions, req), body.ids);
  }

  @Patch('banners/:id')
  async updateBanner(@Req() req: HttpRequest, @Param('id') id: string, @Body() body: BannerDto) {
    return this.content.updateBanner(await requireReviewer(this.sessions, req), id, body);
  }

  @Delete('banners/:id')
  async removeBanner(@Req() req: HttpRequest, @Param('id') id: string) {
    return this.content.removeBanner(await requireReviewer(this.sessions, req), id);
  }

  /** PUT /api/admin/site-content/featured { courses }: the featured courses' addresses, in order; none empties the row. */
  @Put('featured')
  async setFeatured(@Req() req: HttpRequest, @Body() body: FeaturedDto) {
    return this.content.setFeatured(await requireReviewer(this.sessions, req), body.courses);
  }

  @Post('pages')
  async addPage(@Req() req: HttpRequest, @Body() body: CreateLandingPageDto) {
    return this.content.addPage(await requireReviewer(this.sessions, req), body.slug, body);
  }

  /** GET /api/admin/site-content/pages/:slug/preview: a landing page as visitors would see it, published or not. */
  @Get('pages/:slug/preview')
  async preview(@Req() req: HttpRequest, @Param('slug') slug: string) {
    await requireReviewer(this.sessions, req);
    return this.content.page(slug, { any: true });
  }

  @Patch('pages/:id')
  async updatePage(@Req() req: HttpRequest, @Param('id') id: string, @Body() body: UpdateLandingPageDto) {
    return this.content.updatePage(await requireReviewer(this.sessions, req), id, body);
  }

  @Delete('pages/:id')
  async removePage(@Req() req: HttpRequest, @Param('id') id: string) {
    return this.content.removePage(await requireReviewer(this.sessions, req), id);
  }
}
