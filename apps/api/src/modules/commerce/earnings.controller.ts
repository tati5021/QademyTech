import { Controller, Get, Param, Query, Req, Res } from '@nestjs/common';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireSignedIn } from '../auth/staff';
import { EarningsService } from './earnings.service';
import { statementCsv, statementPdf } from './statement';

type Reply = { setHeader(n: string, v: string): void; send(b: Buffer): void };

/** Instructor › Earnings (FR-INS-019): always the signed-in person's own. */
@Controller('instructor/earnings')
export class EarningsController {
  constructor(
    private readonly earnings: EarningsService,
    private readonly sessions: SessionService,
  ) {}

  /** GET /api/instructor/earnings?page=1: the balance, months, payouts and a page of sales. */
  @Get()
  async overview(@Req() req: HttpRequest, @Query('page') page?: string) {
    return this.earnings.overview(await requireSignedIn(this.sessions, req), /^\d{1,6}$/.test(page ?? '') ? Number(page) : 1);
  }

  /** GET /api/instructor/earnings/statements/2026-12/pdf */
  @Get('statements/:month/pdf')
  async pdf(@Req() req: HttpRequest, @Param('month') month: string, @Res() res: Reply) {
    const s = await this.earnings.statement(await requireSignedIn(this.sessions, req), month);
    this.send(res, 'application/pdf', `qademy-statement-${s.month}.pdf`, Buffer.from(await statementPdf(s)));
  }

  /** GET /api/instructor/earnings/statements/2026-12/csv */
  @Get('statements/:month/csv')
  async csv(@Req() req: HttpRequest, @Param('month') month: string, @Res() res: Reply) {
    const s = await this.earnings.statement(await requireSignedIn(this.sessions, req), month);
    this.send(res, 'text/csv; charset=utf-8', `qademy-statement-${s.month}.csv`, Buffer.from(statementCsv(s), 'utf8'));
  }

  private send(res: Reply, type: string, filename: string, body: Buffer) {
    res.setHeader('Content-Type', type);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(body);
  }
}
