import { Body, Controller, Delete, Get, Put, Req, UnauthorizedException } from '@nestjs/common';
import { LEARNING_GOAL_RULES, type SessionUser } from '@qademy/shared';
import { IsInt, Max, Min } from 'class-validator';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { GoalsService } from './goals.service';

const { minDays, maxDays } = LEARNING_GOAL_RULES;
const message = `Choose a goal of ${minDays} to ${maxDays} days a week.`;

/** PUT /api/learning/goal */
export class GoalDto {
  @IsInt({ message }) @Min(minDays, { message }) @Max(maxDays, { message }) daysPerWeek!: number;
}

/** The signed-in learner's weekly learning goal (FR-DSH-004). Each route replies with the goal and this week's days. */
@Controller('learning/goal')
export class GoalsController {
  constructor(
    private readonly goals: GoalsService,
    private readonly sessions: SessionService,
  ) {}

  private async requireUser(req: HttpRequest): Promise<SessionUser> {
    const user = await this.sessions.current(req);
    if (!user) throw new UnauthorizedException({ code: 'NOT_SIGNED_IN', message: 'Log in to continue.' });
    return user;
  }

  @Get()
  async view(@Req() req: HttpRequest) {
    return this.goals.view(await this.requireUser(req));
  }

  @Put()
  async set(@Body() body: GoalDto, @Req() req: HttpRequest) {
    return this.goals.set(await this.requireUser(req), body.daysPerWeek);
  }

  @Delete()
  async remove(@Req() req: HttpRequest) {
    return this.goals.remove(await this.requireUser(req));
  }
}
