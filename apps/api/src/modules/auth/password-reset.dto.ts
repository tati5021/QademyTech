import { IsEmail, IsString, Length, MaxLength } from 'class-validator';

export class ForgotPasswordDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

export class CheckResetTokenDto {
  @IsString()
  @Length(20, 200)
  token!: string;
}

export class ResetPasswordDto {
  @IsString()
  @Length(20, 200)
  token!: string;

  // Length and character rules are checked by the shared password policy so the error lists every failed rule.
  @IsString()
  @MaxLength(200)
  password!: string;
}
