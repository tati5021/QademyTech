import { Body, Controller, Get, Put, Req, UnauthorizedException } from '@nestjs/common';
import type { SessionUser } from '@qademy/shared';
import { IsBoolean } from 'class-validator';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { AchievementsService } from './achievements.service';

/** PUT /api/learning/leaderboard */
export class LeaderboardDto {
  @IsBoolean({ message: 'Say whether to join the leaderboard: true or false.' }) joined!: boolean;
}

/** The signed-in person's streak, points and badges, and the weekly leaderboard (FR-COM-005). */
@Controller('learning')
export class AchievementsController {
  constructor(
    private readonly achievements: AchievementsService,
    private readonly sessions: SessionService,
  ) {}

  private async requireUser(req: HttpRequest): Promise<SessionUser> {
    const user = await this.sessions.current(req);
    if (!user) throw new UnauthorizedException({ code: 'NOT_SIGNED_IN', message: 'Log in to continue.' });
    return user;
  }

  @Get('achievements')
  async view(@Req() req: HttpRequest) {
    return this.achievements.view(await this.requireUser(req));
  }

  @Get('leaderboard')
  async leaderboard(@Req() req: HttpRequest) {
    return this.achievements.leaderboard(await this.requireUser(req));
  }

  @Put('leaderboard')
  async join(@Body() body: LeaderboardDto, @Req() req: HttpRequest) {
    return this.achievements.setJoined(await this.requireUser(req), body.joined);
  }
}
