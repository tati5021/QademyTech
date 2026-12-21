import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { CourseListQuery, isCourseSlug } from './catalog.dto';

/** Public catalog: no sign-in needed (FR-DSC-001..004). */
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  /** GET /api/catalog/categories: the category tree with published-course counts. */
  @Get('categories')
  categories() {
    return this.catalog.categories();
  }

  /** GET /api/catalog/home: the home page's rows of courses (FR-DSC-007). */
  @Get('home')
  home() {
    return this.catalog.home();
  }

  /** GET /api/catalog/courses?category=&sub=&level=&q=&sort=: published courses. */
  @Get('courses')
  courses(@Query() query: CourseListQuery) {
    return this.catalog.courses(query);
  }

  /** GET /api/catalog/courses/:slug: one published course with its syllabus. */
  @Get('courses/:slug')
  course(@Param('slug') slug: string) {
    if (!isCourseSlug(slug)) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no published course at this address.' });
    return this.catalog.course(slug);
  }
}
