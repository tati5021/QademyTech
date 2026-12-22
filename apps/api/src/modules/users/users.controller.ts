import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Patch, Post, Put, Req, Res, UnauthorizedException, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ArrayMaxSize, IsArray, IsOptional, IsString, MaxLength } from 'class-validator';
import { PROFILE_LIMITS, SESSION_COOKIE } from '@qademy/shared';
import { cookieOptions, SessionService, type HttpRequest, type HttpResponse } from '../auth/session.service';
import { NotificationsService } from '../notifications/notifications.service';
import { UsersService } from './users.service';

class DeleteAccountDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  password?: string;

  @IsOptional()
  @IsString()
  @MaxLength(320)
  confirmEmail?: string;
}

/** Shape only; the rules (a real time zone, language codes, at most 10) are in @qademy/shared preferenceProblems. */
class PreferencesDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  timeZone?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(12, { each: true })
  courseLanguages?: string[];

  /** Null follows the person's country (FR-PAY-003). */
  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string | null;
}

/** Shape only; the profile rules themselves (lengths, cleaning) are in @qademy/shared profileErrors. */
class ProfileDto {
  @IsString()
  @MaxLength(500)
  name!: string;

  @IsString()
  @MaxLength(500)
  headline!: string;

  @IsString()
  @MaxLength(5000)
  bio!: string;

  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  interests!: string[];
}

interface DownloadResponse {
  setHeader(name: string, value: string): void;
  send(body: string): void;
}

/** The signed-in person's account: profile (FR-ACC-005), notification choices (FR-NOT-007), data download and deletion (FR-ACC-008). */
@Controller('account')
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly sessions: SessionService,
    private readonly notifications: NotificationsService,
  ) {}

  private async me(req: HttpRequest) {
    const user = await this.sessions.current(req);
    if (!user) throw new UnauthorizedException({ code: 'NOT_SIGNED_IN', message: 'Log in to continue.' });
    return user;
  }

  @Get()
  async summary(@Req() req: HttpRequest) {
    return this.users.summary(await this.me(req));
  }

  @Patch('profile')
  async updateProfile(@Body() body: ProfileDto, @Req() req: HttpRequest) {
    return this.users.updateProfile(await this.me(req), body);
  }

  /** multipart/form-data with one file field, "photo". */
  @Post('photo')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: PROFILE_LIMITS.photoBytes, files: 1, fields: 0 } }))
  async setPhoto(@UploadedFile() file: { buffer: Buffer; size: number } | undefined, @Req() req: HttpRequest) {
    return this.users.setPhoto(await this.me(req), file);
  }

  @Delete('photo')
  async removePhoto(@Req() req: HttpRequest) {
    return this.users.removePhoto(await this.me(req));
  }

  /** Which optional notifications the person gets, on each channel (FR-NOT-007). */
  @Get('notifications')
  async notificationSettings(@Req() req: HttpRequest) {
    return this.notifications.settings(await this.me(req));
  }

  /** Change some of them: { topics: { "<topic>": { email?: boolean, inApp?: boolean } } }. */
  @Patch('notifications')
  async updateNotifications(@Body() body: unknown, @Req() req: HttpRequest) {
    return this.notifications.update(await this.me(req), body);
  }

  /** The time zone dates are shown in and the languages the person learns in (FR-ACC-007), and their currency (FR-PAY-003). */
  @Get('preferences')
  async preferences(@Req() req: HttpRequest) {
    return this.users.preferences(await this.me(req));
  }

  /** Change any of them: { timeZone?: "Asia/Kolkata", courseLanguages?: ["en", "hi"], currency?: "USD" | null }. */
  @Put('preferences')
  async updatePreferences(@Body() body: PreferencesDto, @Req() req: HttpRequest) {
    return this.users.updatePreferences(await this.me(req), body);
  }

  /** A JSON file with everything Qademy keeps about the person. */
  @Get('export')
  async export(@Req() req: HttpRequest, @Res() res: DownloadResponse) {
    const data = await this.users.export(await this.me(req));
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="qademy-data-${data.exportedAt.slice(0, 10)}.json"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(JSON.stringify(data, null, 2));
  }

  @Post('delete')
  @HttpCode(HttpStatus.OK)
  async delete(@Body() body: DeleteAccountDto, @Req() req: HttpRequest, @Res({ passthrough: true }) res: HttpResponse) {
    await this.users.delete(await this.me(req), body);
    res.clearCookie(SESSION_COOKIE, cookieOptions());
    return { ok: true };
  }
}
