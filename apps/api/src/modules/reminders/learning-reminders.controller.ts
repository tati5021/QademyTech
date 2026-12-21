import { Controller, HttpCode, Post, Req } from '@nestjs/common';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireUserAdmin } from '../auth/staff';
import { LearningRemindersService } from './learning-reminders.service';

/**
 * Learning reminders (FR-NOT-004). The run starts by itself each day in production; super admins and support admins
 * can start today's run by hand (when LEARNING_REMINDERS_AUTO_RUN is off, say). Repeating it sends nothing twice.
 */
@Controller('admin/learning-reminders')
export class LearningRemindersController {
  constructor(
    private readonly reminders: LearningRemindersService,
    private readonly sessions: SessionService,
  ) {}

  /** POST /api/admin/learning-reminders/runs: today's run; replies with what it sent. */
  @Post('runs')
  @HttpCode(200)
  async run(@Req() req: HttpRequest) {
    return this.reminders.run(await requireUserAdmin(this.sessions, req));
  }
}
