import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { OAuthController } from './oauth.controller';
import { OAuthService } from './oauth.service';
import { PasswordResetService } from './password-reset.service';
import { SessionService } from './session.service';
import { SignupService } from './signup.service';

@Module({
  imports: [NotificationsModule],
  controllers: [AuthController, OAuthController],
  providers: [AuthService, OAuthService, PasswordResetService, SignupService, SessionService],
  exports: [AuthService, SessionService],
})
export class AuthModule {}
