import { Controller, Get, Query, Req } from '@nestjs/common';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireSignedIn } from '../auth/staff';
import { DashboardService } from './dashboard.service';

const text = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max ? v : undefined);

/** Instructor › Dashboard (FR-INS-017): always the signed-in instructor's own courses. */
@Controller('instructor/dashboard')
export class DashboardController {
  constructor(
    private readonly dashboard: DashboardService,
    private readonly sessions: SessionService,
  ) {}

  /** GET /api/instructor/dashboard?period=30d|7d|90d|12m|all|custom&from=YYYY-MM-DD&to=YYYY-MM-DD&course=<slug> */
  @Get()
  async read(@Req() req: HttpRequest, @Query() q: Record<string, unknown>) {
    const me = await requireSignedIn(this.sessions, req);
    return this.dashboard.dashboard(me, { period: text(q.period, 10), from: text(q.from, 10), to: text(q.to, 10), course: text(q.course, 200) || undefined });
  }
}
