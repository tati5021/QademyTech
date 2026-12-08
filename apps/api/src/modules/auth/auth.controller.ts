import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { LoginDto, SignupCodeDto, SignupDto, VerifySignupCodeDto } from './auth.dto';
import { AuthService } from './auth.service';
import { CheckResetTokenDto, ForgotPasswordDto, ResetPasswordDto } from './password-reset.dto';
import { PasswordResetService } from './password-reset.service';
import { SessionService, toSessionUser, type HttpRequest, type HttpResponse } from './session.service';
import { SignupService } from './signup.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly passwordReset: PasswordResetService,
    private readonly signup: SignupService,
    private readonly sessions: SessionService,
  ) {}

  @Get('status')
  status() {
    return { module: 'auth', ready: true };
  }

  // ------------------------------------------------------------ session

  /** The signed-in user, or `{ user: null }`. */
  @Get('me')
  async me(@Req() req: HttpRequest) {
    return { user: await this.sessions.current(req) };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() body: LoginDto, @Req() req: HttpRequest, @Res({ passthrough: true }) res: HttpResponse) {
    const user = await this.authService.login(body.email, body.password);
    await this.sessions.start(user.id, req, res);
    return { user: toSessionUser(user) };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Req() req: HttpRequest, @Res({ passthrough: true }) res: HttpResponse) {
    await this.sessions.end(req, res);
    return { ok: true };
  }

  // ------------------------------------------------------------ sign-up

  /** Same 202 whether or not the email already has an account. */
  @Post('signup/code')
  @HttpCode(HttpStatus.ACCEPTED)
  async sendSignupCode(@Body() body: SignupCodeDto) {
    await this.signup.sendCode(body.email);
    return { ok: true };
  }

  @Post('signup/verify')
  @HttpCode(HttpStatus.OK)
  verifySignupCode(@Body() body: VerifySignupCodeDto) {
    return this.signup.verifyCode(body.email, body.code);
  }

  /** Creates the account and signs the person in. */
  @Post('signup')
  @HttpCode(HttpStatus.CREATED)
  async createAccount(@Body() body: SignupDto, @Req() req: HttpRequest, @Res({ passthrough: true }) res: HttpResponse) {
    const user = await this.signup.createAccount(body);
    await this.sessions.start(user.id, req, res);
    return { user: toSessionUser(user) };
  }

  // ------------------------------------------------------------ forgot password

  /** Always 202 with the same body, whether or not the email has an account. */
  @Post('password/forgot')
  @HttpCode(HttpStatus.ACCEPTED)
  async forgotPassword(@Body() body: ForgotPasswordDto) {
    await this.passwordReset.requestReset(body.email);
    return { ok: true };
  }

  @Post('password/reset/check')
  @HttpCode(HttpStatus.OK)
  checkResetToken(@Body() body: CheckResetTokenDto) {
    return this.passwordReset.checkToken(body.token);
  }

  @Post('password/reset')
  @HttpCode(HttpStatus.OK)
  async resetPassword(@Body() body: ResetPasswordDto) {
    await this.passwordReset.resetPassword(body.token, body.password);
    return { ok: true };
  }
}
