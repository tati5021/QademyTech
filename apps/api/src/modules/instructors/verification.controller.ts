import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Req, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { VERIFICATION_LIMITS, VERIFICATION_STATUSES, type VerificationStatus } from '@qademy/shared';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireSignedIn, requireVerifier } from '../auth/staff';
import { VerificationService } from './verification.service';

class VerificationDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  legalName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  pan?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  gstin?: string;
}

class DecisionDto {
  @IsOptional()
  @IsString()
  @MaxLength(VERIFICATION_LIMITS.noteMax + 200)
  note?: string;
}

interface FileResponse {
  setHeader(name: string, value: string): unknown;
  end(body: Buffer): unknown;
}

/** An instructor's own identity and tax details (FR-ADM-009). */
@Controller('instructor/verification')
export class InstructorVerificationController {
  constructor(
    private readonly verification: VerificationService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async mine(@Req() req: HttpRequest) {
    return { verification: await this.verification.mine(await requireSignedIn(this.sessions, req)) };
  }

  /** multipart/form-data: legalName, pan, gstin (optional) and the PAN card as "document". */
  @Post()
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('document', { limits: { fileSize: VERIFICATION_LIMITS.documentBytes + 1, files: 1, fields: 3 } }))
  async submit(@Req() req: HttpRequest, @Body() body: VerificationDto, @UploadedFile() file: { buffer: Buffer; size: number } | undefined) {
    return this.verification.submit(await requireSignedIn(this.sessions, req), body, file);
  }
}

/** Checking instructors' identity and tax details: finance admins and super admins (FR-ADM-009). */
@Controller('admin/verifications')
export class VerificationAdminController {
  constructor(
    private readonly verification: VerificationService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async list(@Req() req: HttpRequest, @Query('status') status?: string) {
    await requireVerifier(this.sessions, req);
    const s = (VERIFICATION_STATUSES as readonly string[]).includes(status ?? '') ? (status as VerificationStatus) : 'IN_REVIEW';
    return { status: s, items: await this.verification.list(s), waiting: await this.verification.waiting() };
  }

  @Get(':userId')
  async detail(@Req() req: HttpRequest, @Param('userId') userId: string) {
    return this.verification.detail(await requireVerifier(this.sessions, req), userId);
  }

  /** The PAN card, shown inline to the reviewer and never cached. */
  @Get(':userId/document')
  async document(@Req() req: HttpRequest, @Param('userId') userId: string, @Res() res: FileResponse) {
    await requireVerifier(this.sessions, req);
    const { data, type } = await this.verification.document(userId);
    res.setHeader('content-type', type);
    res.setHeader('content-disposition', 'inline');
    res.setHeader('cache-control', 'no-store, private');
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('content-security-policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'");
    res.end(data);
  }

  @Post(':userId/approve')
  @HttpCode(HttpStatus.OK)
  async approve(@Req() req: HttpRequest, @Param('userId') userId: string, @Body() body: DecisionDto) {
    return this.verification.approve(await requireVerifier(this.sessions, req), userId, body.note);
  }

  @Post(':userId/reject')
  @HttpCode(HttpStatus.OK)
  async reject(@Req() req: HttpRequest, @Param('userId') userId: string, @Body() body: DecisionDto) {
    return this.verification.reject(await requireVerifier(this.sessions, req), userId, body.note);
  }
}
