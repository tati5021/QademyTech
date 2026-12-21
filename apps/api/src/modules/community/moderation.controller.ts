import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireReviewer } from '../auth/staff';
import { ModerationService } from './moderation.service';

/**
 * Admin › Reported content (FR-ADM-005), for content moderators and super admins:
 *
 *   GET  /admin/moderation                                   posts with open reports, and hidden posts
 *   POST /admin/moderation/:type/:id { action, reason?, note? }   hide | remove | dismiss | restore a review, question or answer
 */
@Controller('admin/moderation')
export class ModerationController {
  constructor(
    private readonly moderation: ModerationService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async queue(@Req() req: HttpRequest) {
    await requireReviewer(this.sessions, req);
    return this.moderation.queue();
  }

  @Post(':type/:id')
  @HttpCode(HttpStatus.OK)
  async act(@Param('type') type: string, @Param('id') id: string, @Body() body: unknown, @Req() req: HttpRequest) {
    return this.moderation.act(await requireReviewer(this.sessions, req), type, id, body);
  }
}
