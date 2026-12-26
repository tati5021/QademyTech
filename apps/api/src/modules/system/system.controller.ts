import { Controller, Get, Header, Headers, Req, Res } from '@nestjs/common';
import type { PublicHealth, SystemStatus } from '@qademy/shared';
import { createHash, timingSafeEqual } from 'node:crypto';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireAuditor } from '../auth/staff';
import { SystemService } from './system.service';

const digest = (s: string) => createHash('sha256').update(s).digest();
/** HEALTH_TOKEN, as "Bearer <token>". */
const mayKnow = (header: string | undefined) => {
  const token = process.env.HEALTH_TOKEN?.trim();
  return !!token && timingSafeEqual(digest(header ?? ''), digest(`Bearer ${token}`));
};

@Controller()
export class SystemController {
  constructor(
    private readonly system: SystemService,
    private readonly sessions: SessionService,
  ) {}

  /** GET /api/health: this process answers. For what starts and stops it; a missing database is no reason to restart it. */
  @Get('health')
  alive() {
    return { status: 'ok', time: new Date().toISOString() };
  }

  /** GET /api/health/full (on the site /health): every part works. 503 when something needs looking at. */
  @Get('health/full')
  @Header('Cache-Control', 'no-store')
  async full(@Headers('authorization') authorization: string | undefined, @Res({ passthrough: true }) res: { status(code: number): unknown }): Promise<PublicHealth> {
    const { problems } = await this.system.status();
    if (problems.length) res.status(503);
    return { status: problems.length ? 'problems' : 'ok', ...(mayKnow(authorization) ? { problems } : {}) };
  }

  /** GET /api/admin/system: all of it, for super admins. */
  @Get('admin/system')
  async details(@Req() req: HttpRequest): Promise<SystemStatus> {
    await requireAuditor(this.sessions, req);
    return this.system.status();
  }
}
