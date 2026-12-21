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
}
