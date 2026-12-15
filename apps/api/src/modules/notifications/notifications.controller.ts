import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { NotificationsService } from './notifications.service';

/**
 * Unsubscribing from optional emails without logging in (FR-NOT-007). The link in each email is signed, so it can turn
 * off only that person's emails of that one topic.
 */
@Controller('notifications/unsubscribe')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  /** What the link is for and whether it is on. Changes nothing, because mail scanners open links. */
  @Get()
  status(@Query('token') token?: string) {
    return this.notifications.unsubscribeStatus(token);
  }

  /** The unsubscribe page's buttons: { token, subscribed }. */
  @Post()
  @HttpCode(200)
  set(@Body() body: { token?: string; subscribed?: unknown }) {
    return this.notifications.setSubscribed(body?.token, body?.subscribed === true);
  }

  /**
   * One-click unsubscribe from a mail app (RFC 8058): it POSTs "List-Unsubscribe=One-Click" to the address in the
   * List-Unsubscribe header. Nothing to show, so an empty 200.
   */
  @Post('one-click')
  @HttpCode(200)
  async oneClick(@Query('token') token?: string) {
    await this.notifications.setSubscribed(token, false);
    return {};
  }
}
