import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { LoginDto, SignupCodeDto, SignupDto, TwoStepCodeDto, VerifySignupCodeDto } from './auth.dto';
import { AuthService } from './auth.service';
import { CheckResetTokenDto, ForgotPasswordDto, ResetPasswordDto } from './password-reset.dto';
import { PasswordResetService } from './password-reset.service';
import { SessionService, toSessionUser, type HttpRequest, type HttpResponse } from './session.service';
import { SignupService } from './signup.service';
import { TwoStepService } from './two-step.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly passwordReset: PasswordResetService,
    private readonly signup: SignupService,
    private readonly sessions: SessionService,
    private readonly twoStep: TwoStepService,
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
    const user = await this.authService.login(body.email, body.password, req.ip);
    // FR-ACC-006: with two-step sign-in on, the password alone doesn't sign in; a code is emailed instead.
    if (user.twoStepEnabledAt) return this.twoStep.startSignIn(user.id, null, res);
    await this.sessions.start(user.id, req, res);
    return { user: toSessionUser(user) };
  }

  // ------------------------------------------------------------ two-step sign-in (FR-ACC-006)

  /** The sign-in waiting for its emailed code (from the cookie the password step set): the masked email. */
  @Get('two-step')
  pendingTwoStep(@Req() req: HttpRequest) {
    return this.twoStep.pendingSignIn(req);
  }

  /** { code } or { backupCode }: finishes the sign-in and starts the session. */
  @Post('two-step')
  @HttpCode(HttpStatus.OK)
  async finishTwoStep(@Body() body: TwoStepCodeDto, @Req() req: HttpRequest, @Res({ passthrough: true }) res: HttpResponse) {
    const { userId, next } = await this.twoStep.finishSignIn(req, res, body);
    await this.sessions.start(userId, req, res);
    return { user: await this.sessions.userOf(userId), next };
  }

  @Post('two-step/resend')
  @HttpCode(HttpStatus.OK)
  resendTwoStep(@Req() req: HttpRequest) {
    return this.twoStep.resendSignIn(req);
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
