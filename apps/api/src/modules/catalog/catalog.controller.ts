import { Controller, Get, Header, NotFoundException, Param, Query, Req, Res } from '@nestjs/common';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireSignedIn } from '../auth/staff';
import { sendSubtitles } from '../learning/player.service';
import { CatalogService } from './catalog.service';
import { CourseListQuery, isCourseSlug } from './catalog.dto';
import { ExchangeRatesService } from './exchange-rates.service';
import { RecommendationsService } from './recommendations.service';
import { SiteContentService } from './site-content.service';

/** Public catalog: no sign-in needed (FR-DSC-001..004), except for recommendations. Courses come at the visitor's prices (FR-PAY-013). */
@Controller('catalog')
export class CatalogController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly content: SiteContentService,
    private readonly recommendations: RecommendationsService,
    private readonly rates: ExchangeRatesService,
    private readonly sessions: SessionService,
  ) {}

  /** GET /api/catalog/categories: the category tree with published-course counts. */
  @Get('categories')
  categories() {
    return this.catalog.categories();
  }

  /** GET /api/catalog/home: the home page's banners (FR-ADM-010) and rows of courses (FR-DSC-007). */
  @Get('home')
  async home(@Req() req: HttpRequest) {
    return this.catalog.home(await this.sessions.priceCountry(req));
  }

  /** GET /api/catalog/recommendations: courses suggested to the signed-in person, each with why (FR-DSC-008). */
  @Get('recommendations')
  @Header('Cache-Control', 'no-store')
  async recommended(@Req() req: HttpRequest) {
    return this.recommendations.forUser(await requireSignedIn(this.sessions, req));
  }

  /** GET /api/catalog/currencies: exchange rates for approximate local prices (FR-PAY-003). */
  @Get('currencies')
  currencies() {
    return this.rates.current();
  }

  /** GET /api/catalog/sitemap: every public page worth finding, for /sitemap.xml and /sitemap (NFR-011). */
  @Get('sitemap')
  sitemap() {
    return this.catalog.sitemap();
  }

  /** GET /api/catalog/pages/:slug: a published landing page with its courses (FR-ADM-010). */
  @Get('pages/:slug')
  async page(@Param('slug') slug: string, @Req() req: HttpRequest) {
    return this.content.page(slug, { country: await this.sessions.priceCountry(req) });
  }

  /** GET /api/catalog/courses?category=&sub=&level=&q=&sort=: published courses. */
  @Get('courses')
  async courses(@Query() query: CourseListQuery, @Req() req: HttpRequest) {
    return this.catalog.courses(query, await this.sessions.priceCountry(req));
  }

  /** GET /api/catalog/courses/:slug/promo-video: where an uploaded promo video plays from, for anyone (FR-INS-005, NFR-002). */
  @Get('courses/:slug/promo-video')
  @Header('Cache-Control', 'no-store')
  promoVideo(@Param('slug') slug: string) {
    if (!isCourseSlug(slug)) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no published course at this address.' });
    return this.catalog.promoVideo(slug);
  }

  /** GET /api/catalog/courses/:slug/promo-subtitles/:file: uploaded subtitles of the promo video, for anyone (FR-ADV-008). */
  @Get('courses/:slug/promo-subtitles/:file')
  async promoSubtitles(@Param('slug') slug: string, @Param('file') file: string, @Res() res: { setHeader(name: string, value: string): void; sendFile(path: string): void }) {
    if (!isCourseSlug(slug)) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no published course at this address.' });
    sendSubtitles(res, await this.catalog.promoSubtitles(slug, file));
  }

  /** GET /api/catalog/courses/:slug: one published course with its syllabus. */
  @Get('courses/:slug')
  async course(@Param('slug') slug: string, @Req() req: HttpRequest) {
    if (!isCourseSlug(slug)) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no published course at this address.' });
    return this.catalog.course(slug, await this.sessions.priceCountry(req));
  }
}
