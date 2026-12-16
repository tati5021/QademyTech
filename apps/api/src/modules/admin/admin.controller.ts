import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';
import {
  ADMIN_BULK_ACTIONS,
  ADMIN_BULK_MAX,
  ADMIN_EDIT_LIMITS,
  ADMIN_ROLE_OPTIONS,
  ADMIN_USER_FILTERS,
  ADMIN_USER_LIMITS,
  ADMIN_USER_ROLES,
  type AdminBulkAction,
  type AdminRole,
  type AdminUserFilter,
  type AdminUserRoleFilter,
} from '@qademy/shared';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireAuditor, requireUserAdmin } from '../auth/staff';
import { AdminService } from './admin.service';
import { AuditService } from './audit.service';

const REASON = `Give a reason of at least ${ADMIN_USER_LIMITS.reasonMin} characters; the person is told it in an email.`;

/** POST /api/admin/users/:id/suspend and DELETE /api/admin/users/:id: why, for the person and the audit log. */
class ReasonDto {
  @IsString() @MinLength(ADMIN_USER_LIMITS.reasonMin, { message: REASON }) @MaxLength(ADMIN_USER_LIMITS.reasonMax) reason!: string;
}

/** PATCH /api/admin/users/:id: shape only; the rules are in @qademy/shared accountEditProblems. */
class UpdateUserDto {
  @IsOptional() @IsString() @MaxLength(500) name?: string;
  @IsOptional() @IsString() @MaxLength(500) email?: string;
  @IsOptional() @IsBoolean() emailVerified?: boolean;
  @IsOptional() @IsBoolean() instructor?: boolean;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsIn(ADMIN_ROLE_OPTIONS) adminRole?: AdminRole | null;
  @IsOptional() @IsString() @MaxLength(ADMIN_EDIT_LIMITS.note) note?: string;
}

/** POST /api/admin/users/bulk */
class BulkDto {
  @IsArray() @ArrayMinSize(1, { message: 'Choose at least one account.' }) @ArrayMaxSize(ADMIN_BULK_MAX, { message: `Choose at most ${ADMIN_BULK_MAX} accounts at a time.` }) @IsString({ each: true }) @MaxLength(40, { each: true }) ids!: string[];
  @IsIn(ADMIN_BULK_ACTIONS) action!: AdminBulkAction;
  @IsOptional() @IsString() @MaxLength(ADMIN_USER_LIMITS.reasonMax) reason?: string;
}

/** The parts of the HTTP response used to send the CSV. */
interface FileResponse {
  setHeader(name: string, value: string): unknown;
  end(body: string): unknown;
}

const pick = <T extends string>(value: unknown, allowed: readonly T[]): T | undefined => (allowed.includes(value as T) ? (value as T) : undefined);

/** User management (FR-ADM-001): super admins and support admins. */
@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly audit: AuditService,
    private readonly sessions: SessionService,
  ) {}

  @Get('status')
  status() {
    return { module: 'admin', ready: true };
  }

  /** GET /api/admin/users?q=&status=current|active|suspended|deleted&role=any|learner|instructor|staff&page= */
  @Get('users')
  async users(@Query('q') q: unknown, @Query('status') status: unknown, @Query('role') role: unknown, @Query('page') page: unknown, @Req() req: HttpRequest) {
    await requireUserAdmin(this.sessions, req);
    return this.admin.users({
      q: typeof q === 'string' ? q : undefined,
      status: pick<AdminUserFilter>(status, ADMIN_USER_FILTERS),
      role: pick<AdminUserRoleFilter>(role, ADMIN_USER_ROLES),
      page: Number(page) || 1,
    });
  }

  /** POST /api/admin/users/bulk { ids, action, reason }: suspend, reactivate or delete several accounts; says what happened to each. */
  @Post('users/bulk')
  @HttpCode(HttpStatus.OK)
  async bulk(@Body() body: BulkDto, @Req() req: HttpRequest) {
    return this.admin.bulk(await requireUserAdmin(this.sessions, req), body.ids, body.action, body.reason);
  }

  /** PATCH /api/admin/users/:id { name?, email?, emailVerified?, instructor?, adminRole?, note? } */
  @Patch('users/:id')
  async update(@Param('id') id: string, @Body() body: UpdateUserDto, @Req() req: HttpRequest) {
    return this.admin.update(await requireUserAdmin(this.sessions, req), id, body);
  }

  /** GET /api/admin/audit?action=&actor=&target=&from=&to=&page=: the audit log, 50 entries a page (super admins). */
  @Get('audit')
  async auditLog(@Query() q: Record<string, unknown>, @Req() req: HttpRequest) {
    await requireAuditor(this.sessions, req);
    return this.audit.list(auditQuery(q));
  }

  /** GET /api/admin/audit/export?...: the same entries as CSV (at most 5000), for a spreadsheet. */
  @Get('audit/export')
  async auditExport(@Query() q: Record<string, unknown>, @Req() req: HttpRequest, @Res() res: FileResponse) {
    await requireAuditor(this.sessions, req);
    const csv = await this.audit.csv(auditQuery(q));
    res.setHeader('content-type', 'text/csv; charset=utf-8');
    res.setHeader('content-disposition', `attachment; filename="qademy-audit-log-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.setHeader('cache-control', 'no-store');
    res.end(csv);
  }

  /** GET /api/admin/users/:id: the account, its history and what the admin may do. */
  @Get('users/:id')
  async user(@Param('id') id: string, @Req() req: HttpRequest) {
    return this.admin.user(await requireUserAdmin(this.sessions, req), id);
  }

  /** POST /api/admin/users/:id/suspend { reason } */
  @Post('users/:id/suspend')
  @HttpCode(HttpStatus.OK)
  async suspend(@Param('id') id: string, @Body() body: ReasonDto, @Req() req: HttpRequest) {
    return this.admin.suspend(await requireUserAdmin(this.sessions, req), id, body.reason);
  }

  /** POST /api/admin/users/:id/two-step-off { reason }: FR-ACC-006, for someone who lost their email and backup codes. */
  @Post('users/:id/two-step-off')
  @HttpCode(HttpStatus.OK)
  async turnOffTwoStep(@Param('id') id: string, @Body() body: ReasonDto, @Req() req: HttpRequest) {
    return this.admin.turnOffTwoStep(await requireUserAdmin(this.sessions, req), id, body.reason);
  }

  /** POST /api/admin/users/:id/reactivate */
  @Post('users/:id/reactivate')
  @HttpCode(HttpStatus.OK)
  async reactivate(@Param('id') id: string, @Req() req: HttpRequest) {
    return this.admin.reactivate(await requireUserAdmin(this.sessions, req), id);
  }

  /** DELETE /api/admin/users/:id { reason } */
  @Delete('users/:id')
  async remove(@Param('id') id: string, @Body() body: ReasonDto, @Req() req: HttpRequest) {
    return this.admin.remove(await requireUserAdmin(this.sessions, req), id, body.reason);
  }
}

const text = (v: unknown) => (typeof v === 'string' ? v : undefined);
const auditQuery = (q: Record<string, unknown>) => ({
  action: text(q.action),
  actor: text(q.actor),
  target: text(q.target),
  from: text(q.from),
  to: text(q.to),
  page: Number(q.page) || 1,
});
