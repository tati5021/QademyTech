import { Equals, IsBoolean, IsEmail, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';

export class LoginDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @Length(1, 200)
  password!: string;
}

export class SignupCodeDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

export class VerifySignupCodeDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @Matches(/^\d{6}$/, { message: 'Enter the 6-digit code.' })
  code!: string;
}

export class SignupDto {
  @IsString()
  @Length(20, 200)
  proof!: string;

  @IsString()
  @MaxLength(200)
  password!: string;

  @IsString()
  @Length(1, 60)
  firstName!: string;

  @IsString()
  @Length(1, 60)
  lastName!: string;

  @Matches(/^[A-Z]{2}$/, { message: 'Choose your country or region.' })
  country!: string;

  @IsBoolean()
  marketingOptIn!: boolean;

  @Equals(true, { message: 'Agree to the Terms of Use to create your account.' })
  termsAccepted!: boolean;
}

/** Finish creating an account after signing in with Google, LinkedIn or GitHub (FR-ACC-002). */
export class SocialSignupDto {
  @IsString()
  @Length(1, 60)
  firstName!: string;

  @IsString()
  @Length(1, 60)
  lastName!: string;

  @Matches(/^[A-Z]{2}$/, { message: 'Choose your country or region.' })
  country!: string;

  @IsBoolean()
  marketingOptIn!: boolean;

  @Equals(true, { message: 'Agree to the Terms of Use to create your account.' })
  termsAccepted!: boolean;
}

/** Two-step sign-in (FR-ACC-006): the emailed code, or a backup code. Shape only; TwoStepService reads them. */
export class TwoStepCodeDto {
  @IsOptional()
  @IsString()
  @MaxLength(20)
  code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  backupCode?: string;
}
