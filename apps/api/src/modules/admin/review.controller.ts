import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put, Query, Req } from '@nestjs/common';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireReviewer } from '../auth/staff';
import { ApproveDto, AssignInstructorDto, CreateCategoryDto, RejectDto } from '../courses/courses.dto';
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

  /** GET /api/admin/review/board: the review page's groups (under review, awaiting review, sent back, published). */
  @Get('review/board')
  async board(@Req() req: HttpRequest) {
    await requireReviewer(this.sessions, req);
    return this.review.board();
  }

  /** POST /api/admin/review/drafts/:id/start: a reviewer opened the course, so it is under review. */
  @Post('review/drafts/:id/start')
  @HttpCode(HttpStatus.OK)
  async start(@Param('id') id: string, @Req() req: HttpRequest) {
    return this.review.start(await requireReviewer(this.sessions, req), id);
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

  /** GET /api/admin/courses: every course with its instructor. */
  @Get('courses')
  async courses(@Req() req: HttpRequest) {
    await requireReviewer(this.sessions, req);
    return this.review.courses();
  }

  /** GET /api/admin/instructors: accounts courses can be assigned to. */
  @Get('instructors')
  async instructors(@Req() req: HttpRequest) {
    await requireReviewer(this.sessions, req);
    return this.review.instructors();
  }

  /** PUT /api/admin/courses/:slug/instructor { instructorId }: hand the course to that instructor; returns all courses. */
  @Put('courses/:slug/instructor')
  async assign(@Param('slug') slug: string, @Body() body: AssignInstructorDto, @Req() req: HttpRequest) {
    return this.review.assign(await requireReviewer(this.sessions, req), slug, body.instructorId);
  }

  /** POST /api/admin/categories { name, parentId? }: add a category or subcategory; returns them all. */
  @Post('categories')
  async createCategory(@Body() body: CreateCategoryDto, @Req() req: HttpRequest) {
    await requireReviewer(this.sessions, req);
    return this.review.createCategory(body.name, body.parentId);
  }
}
