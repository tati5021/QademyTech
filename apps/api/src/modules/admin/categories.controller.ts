import { Body, Controller, Get, Param, Patch, Post, Put, Req } from '@nestjs/common';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireReviewer } from '../auth/staff';
import { CategoriesService } from '../courses/categories.service';
import { CategoryOrderDto, CreateCategoryDto, UpdateCategoryDto } from '../courses/courses.dto';

/** Categories and subcategories (FR-ADM-002), for admins and content moderators. Every route returns the whole list. */
@Controller('admin/categories')
export class CategoriesController {
  constructor(
    private readonly categories: CategoriesService,
    private readonly sessions: SessionService,
  ) {}

  /** GET /api/admin/categories: every category in order, also those without courses. */
  @Get()
  async list(@Req() req: HttpRequest) {
    await requireReviewer(this.sessions, req);
    return this.categories.list();
  }

  /** POST /api/admin/categories { name, parentId? }: add a category or subcategory. */
  @Post()
  async create(@Body() body: CreateCategoryDto, @Req() req: HttpRequest) {
    return this.categories.create(await requireReviewer(this.sessions, req), body.name, body.parentId);
  }

  /** PUT /api/admin/categories/order { parentId, ids }: the order of the top level (parentId null) or one category. */
  @Put('order')
  async reorder(@Body() body: CategoryOrderDto, @Req() req: HttpRequest) {
    return this.categories.reorder(await requireReviewer(this.sessions, req), body.parentId, body.ids);
  }

  /** PATCH /api/admin/categories/:id { name?, parentId? }: rename it, or move a subcategory under another category. */
  @Patch(':id')
  async update(@Param('id') id: string, @Body() body: UpdateCategoryDto, @Req() req: HttpRequest) {
    return this.categories.update(await requireReviewer(this.sessions, req), id, body);
  }
}
