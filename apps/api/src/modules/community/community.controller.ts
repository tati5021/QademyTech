import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireTeacher } from '../auth/staff';
import { CommunityService } from './community.service';
import { ModerationService } from './moderation.service';

/** Course reviews (FR-COM-002): anyone can read them; enrolled learners write, change and delete their own. */
@Controller('catalog/courses/:slug/reviews')
export class CommunityController {
  constructor(
    private readonly community: CommunityService,
    private readonly moderation: ModerationService,
    private readonly sessions: SessionService,
  ) {}

  private async me(req: HttpRequest) {
    const user = await this.sessions.current(req);
    if (!user)
      throw new UnauthorizedException({
        code: 'NOT_SIGNED_IN',
        message: 'Log in to review this course.',
      });
    return user;
  }

  @Get()
  async list(
    @Param('slug') slug: string,
    @Query('cursor') cursor: string | undefined,
    @Req() req: HttpRequest,
  ) {
    return this.community.list(await this.sessions.current(req), slug, cursor || undefined);
  }

  /** { rating: 1..5, body?: string }: writes the review, or changes it. */
  @Put('mine')
  async save(@Param('slug') slug: string, @Body() body: unknown, @Req() req: HttpRequest) {
    return this.community.save(await this.me(req), slug, body);
  }

  @Delete('mine')
  async remove(@Param('slug') slug: string, @Req() req: HttpRequest) {
    return this.community.remove(await this.me(req), slug);
  }

  /** { reason, details? }: report someone's review as inappropriate (FR-COM-006). */
  @Post(':id/report')
  @HttpCode(HttpStatus.OK)
  async report(@Param('slug') slug: string, @Param('id') id: string, @Body() body: unknown, @Req() req: HttpRequest) {
    return this.moderation.reportReview(await this.sessions.current(req), slug, id, body);
  }

  /** { body }: the course's instructor replies to a review, or changes the reply (FR-INS-014). */
  @Put(':id/reply')
  async reply(@Param('slug') slug: string, @Param('id') id: string, @Body() body: unknown, @Req() req: HttpRequest) {
    return this.community.reply(await this.me(req), slug, id, body);
  }

  @Delete(':id/reply')
  async removeReply(@Param('slug') slug: string, @Param('id') id: string, @Req() req: HttpRequest) {
    return this.community.removeReply(await this.me(req), slug, id);
  }

  /** { reason, details? }: report the instructor's reply to a review (FR-COM-006, FR-INS-014). */
  @Post(':id/reply/report')
  @HttpCode(HttpStatus.OK)
  async reportReply(@Param('slug') slug: string, @Param('id') id: string, @Body() body: unknown, @Req() req: HttpRequest) {
    return this.moderation.reportReply(await this.sessions.current(req), slug, id, body);
  }
}

/** GET /studio/reviews?course=&cursor=: Instructor › Reviews (FR-INS-014), the reviews of the instructor's courses. */
@Controller('studio/reviews')
export class StudioReviewsController {
  constructor(
    private readonly community: CommunityService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async list(@Query('course') course: string | undefined, @Query('cursor') cursor: string | undefined, @Req() req: HttpRequest) {
    return this.community.forInstructor(await requireTeacher(this.sessions, req), course || undefined, cursor || undefined);
  }
}
