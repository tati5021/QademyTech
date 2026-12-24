import { Controller, Delete, Get, HttpCode, Param, Post, Query, Req } from '@nestjs/common';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireSignedIn } from '../auth/staff';
import { InboxService } from './inbox.service';

/**
 * The signed-in person's own notifications (FR-NOT-003):
 *
 *   GET    /notifications?cursor=&unread=1   newest first, 20 at a time, with the unread count
 *   GET    /notifications/unread-count       for the bell, which asks once a minute
 *   POST   /notifications/:id/read           opened
 *   POST   /notifications/read-all
 *   DELETE /notifications/:id
 *   DELETE /notifications                    all of them, read and unread
 *
 * (Unsubscribing from emails is /notifications/unsubscribe, in the notifications module.)
 */
@Controller('notifications')
export class InboxController {
  constructor(
    private readonly inbox: InboxService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async list(@Query('cursor') cursor: string | undefined, @Query('unread') unread: string | undefined, @Req() req: HttpRequest) {
    return this.inbox.list(await requireSignedIn(this.sessions, req), cursor || undefined, unread === '1' || unread === 'true');
  }

  @Get('unread-count')
  async unreadCount(@Req() req: HttpRequest) {
    return this.inbox.unreadCount(await requireSignedIn(this.sessions, req));
  }

  @Post('read-all')
  @HttpCode(200)
  async readAll(@Req() req: HttpRequest) {
    return this.inbox.readAll(await requireSignedIn(this.sessions, req));
  }

  @Post(':id/read')
  @HttpCode(200)
  async read(@Param('id') id: string, @Req() req: HttpRequest) {
    return this.inbox.read(await requireSignedIn(this.sessions, req), id);
  }

  @Delete()
  async removeAll(@Req() req: HttpRequest) {
    return this.inbox.removeAll(await requireSignedIn(this.sessions, req));
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: HttpRequest) {
    return this.inbox.remove(await requireSignedIn(this.sessions, req), id);
  }
}
