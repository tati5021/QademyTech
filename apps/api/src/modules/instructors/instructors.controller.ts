import { Body, Controller, Get, HttpCode, HttpStatus, Post, Put, Req } from '@nestjs/common';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PAYOUT_METHODS, type PayoutMethod } from '@qademy/shared';
import { requireSignedIn } from '../auth/staff';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { InstructorsService } from './instructors.service';

/** Shape only; the rules (IFSC, account number, UPI ID, terms version) are in @qademy/shared applicationProblems. */
class ApplicationDto {
  @IsOptional()
  @IsBoolean()
  acceptTerms?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  termsVersion?: string;

  @IsIn(PAYOUT_METHODS)
  method!: PayoutMethod;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  holderName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  accountNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  confirmAccountNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  ifsc?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  upiId?: string;
}

/** Becoming an instructor and payout details (FR-INS-001). */
@Controller('instructor')
export class InstructorsController {
  constructor(
    private readonly instructors: InstructorsService,
    private readonly sessions: SessionService,
  ) {}

  /** GET /api/instructor/status: instructor or not, whether they can apply, and their (masked) payout details. */
  @Get('status')
  async status(@Req() req: HttpRequest) {
    return this.instructors.status(await requireSignedIn(this.sessions, req));
  }

  /** POST /api/instructor/apply: accept the Instructor Terms, give payout details, become an instructor. */
  @Post('apply')
  @HttpCode(HttpStatus.OK)
  async apply(@Req() req: HttpRequest, @Body() body: ApplicationDto) {
    return this.instructors.apply(await requireSignedIn(this.sessions, req), body);
  }

  /** PUT /api/instructor/payout: an instructor's new payout details. */
  @Put('payout')
  async payout(@Req() req: HttpRequest, @Body() body: ApplicationDto) {
    return this.instructors.changePayout(await requireSignedIn(this.sessions, req), body);
  }
}
