import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { SessionService, type HttpRequest } from './session.service';
import { requireSignedIn } from './staff';
import { TwoStepService } from './two-step.service';

/** Shape only; TwoStepService checks the values. */
class CodeRequestDto {
  @IsString()
  @MaxLength(20)
  purpose!: string;
}
class CodeDto {
  @IsOptional()
  @IsString()
  @MaxLength(20)
  code?: string;
}

/**
 * Two-step sign-in in Account › Signing in (FR-ACC-006): whether it is on, and turning it on or off or making new
 * backup codes, each after a code emailed for that purpose.
 */
@Controller('account/two-step')
export class AccountTwoStepController {
  constructor(
    private readonly twoStep: TwoStepService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async status(@Req() req: HttpRequest) {
    return this.twoStep.status(await requireSignedIn(this.sessions, req));
  }

  /** { purpose: TURN_ON | TURN_OFF | NEW_BACKUP_CODES }: emails a code for it. */
  @Post('code')
  @HttpCode(HttpStatus.OK)
  async code(@Body() body: CodeRequestDto, @Req() req: HttpRequest) {
    return this.twoStep.requestCode(await requireSignedIn(this.sessions, req), body.purpose);
  }

  /** { code }: turns it on, signs out other devices and returns the backup codes, shown once. */
  @Post('on')
  @HttpCode(HttpStatus.OK)
  async on(@Body() body: CodeDto, @Req() req: HttpRequest) {
    return this.twoStep.turnOn(await requireSignedIn(this.sessions, req), body.code, req);
  }

  /** { code }: turns it off (not for staff). */
  @Post('off')
  @HttpCode(HttpStatus.OK)
  async off(@Body() body: CodeDto, @Req() req: HttpRequest) {
    return this.twoStep.turnOff(await requireSignedIn(this.sessions, req), body.code);
  }

  /** { code }: new backup codes, shown once; the old ones stop working. */
  @Post('backup-codes')
  @HttpCode(HttpStatus.OK)
  async backupCodes(@Body() body: CodeDto, @Req() req: HttpRequest) {
    return this.twoStep.newBackupCodes(await requireSignedIn(this.sessions, req), body.code);
  }
}
