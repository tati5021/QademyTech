import { Controller, Get, Header, NotFoundException, Param, Query } from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { CourseListQuery, isCourseSlug } from './catalog.dto';
import { ExchangeRatesService } from './exchange-rates.service';
import { SiteContentService } from './site-content.service';

/** Public catalog: no sign-in needed (FR-DSC-001..004). */
@Controller('catalog')
export class CatalogController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly content: SiteContentService,
    private readonly rates: ExchangeRatesService,
  ) {}

  /** GET /api/catalog/categories: the category tree with published-course counts. */
  @Get('categories')
  categories() {
    return this.catalog.categories();
  }

  /** GET /api/catalog/home: the home page's banners (FR-ADM-010) and rows of courses (FR-DSC-007). */
  @Get('home')
  home() {
    return this.catalog.home();
  }

  /** GET /api/catalog/currencies: exchange rates for approximate local prices (FR-PAY-003). */
  @Get('currencies')
  currencies() {
    return this.rates.current();
  }

  /** GET /api/catalog/pages/:slug: a published landing page with its courses (FR-ADM-010). */
  @Get('pages/:slug')
  page(@Param('slug') slug: string) {
    return this.content.page(slug);
  }

  /** GET /api/catalog/courses?category=&sub=&level=&q=&sort=: published courses. */
  @Get('courses')
  courses(@Query() query: CourseListQuery) {
    return this.catalog.courses(query);
  }

  /** GET /api/catalog/courses/:slug/promo-video: where an uploaded promo video plays from, for anyone (FR-INS-005, NFR-002). */
  @Get('courses/:slug/promo-video')
  @Header('Cache-Control', 'no-store')
  promoVideo(@Param('slug') slug: string) {
    if (!isCourseSlug(slug)) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no published course at this address.' });
    return this.catalog.promoVideo(slug);
  }

  /** GET /api/catalog/courses/:slug: one published course with its syllabus. */
  @Get('courses/:slug')
  course(@Param('slug') slug: string) {
    if (!isCourseSlug(slug)) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no published course at this address.' });
    return this.catalog.course(slug);
  }
}
