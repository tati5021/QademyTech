import { Controller, Get, Param, Query, Req } from '@nestjs/common';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireStaff, requireTeacher } from '../auth/staff';
import { AnalyticsService } from './analytics.service';

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : undefined);
const periodOf = (q: Record<string, unknown>) => ({ period: text(q.period, 10), from: text(q.from, 10), to: text(q.to, 10) });

/** Learning analytics for instructors (FR-INS-018) and the admin dashboard (FR-ADM-008). */
@Controller()
export class AnalyticsController {
  constructor(
    private readonly analytics: AnalyticsService,
    private readonly sessions: SessionService,
  ) {}

  @Get('analytics/status')
  status() {
    return { module: 'analytics', ready: true };
  }

  /** GET /api/instructor/analytics?period=30d|7d|90d|12m|all|custom&from=YYYY-MM-DD&to=YYYY-MM-DD: each course's completion. */
  @Get('instructor/analytics')
  async instructor(@Query() q: Record<string, unknown>, @Req() req: HttpRequest) {
    return this.analytics.instructor(await requireTeacher(this.sessions, req), periodOf(q));
  }

  /** GET /api/instructor/analytics/:slug?period=…: where the period's learners stopped, and their quiz results. */
  @Get('instructor/analytics/:slug')
  async course(@Param('slug') slug: string, @Query() q: Record<string, unknown>, @Req() req: HttpRequest) {
    return this.analytics.course(await requireTeacher(this.sessions, req), slug.slice(0, 200), periodOf(q));
  }

  /** GET /api/admin/dashboard?period=…: users, learners, enrolments, revenue (finance and super admins) and top courses. */
  @Get('admin/dashboard')
  async admin(@Query() q: Record<string, unknown>, @Req() req: HttpRequest) {
    return this.analytics.admin(await requireStaff(this.sessions, req), periodOf(q));
  }
}
