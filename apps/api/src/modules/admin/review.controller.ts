import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Req } from '@nestjs/common';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireReviewer } from '../auth/staff';
import { ApproveDto, CreateCategoryDto, RejectDto } from '../courses/courses.dto';
import { ReviewService } from '../courses/review.service';

/** Course review (FR-ADM): admins and content moderators approve or reject submitted courses. */
@Controller('admin')
export class ReviewController {
  constructor(
    private readonly review: ReviewService,
    private readonly sessions: SessionService,
  ) {}

  /** GET /api/admin/review/drafts?status=IN_REVIEW|DONE: courses waiting (oldest first), or recently decided. */
  @Get('review/drafts')
  async queue(@Query('status') status: string | undefined, @Req() req: HttpRequest) {
    await requireReviewer(this.sessions, req);
    return this.review.queue(status === 'DONE' ? 'DONE' : 'IN_REVIEW');
  }

  /** POST /api/admin/review/drafts/:id/approve { categoryId }: publish the course into that subcategory's folder. */
  @Post('review/drafts/:id/approve')
  @HttpCode(HttpStatus.OK)
  async approve(@Param('id') id: string, @Body() body: ApproveDto, @Req() req: HttpRequest) {
    return this.review.approve(await requireReviewer(this.sessions, req), id, body.categoryId);
  }

  /** POST /api/admin/review/drafts/:id/reject { note }: send it back to the instructor with what to change. */
  @Post('review/drafts/:id/reject')
  @HttpCode(HttpStatus.OK)
  async reject(@Param('id') id: string, @Body() body: RejectDto, @Req() req: HttpRequest) {
    return this.review.reject(await requireReviewer(this.sessions, req), id, body.note);
  }

  /** POST /api/admin/categories { name, parentId? }: add a category or subcategory; returns them all. */
  @Post('categories')
  async createCategory(@Body() body: CreateCategoryDto, @Req() req: HttpRequest) {
    await requireReviewer(this.sessions, req);
    return this.review.createCategory(body.name, body.parentId);
  }
}
