import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsString, MaxLength, ValidateIf } from 'class-validator';
import { BANNER_ARTS, type BannerArt } from '@qademy/shared';

/** The shapes only; bannerProblem and landingPageProblem check the rest and say what is wrong in plain words. */
export class BannerDto {
  @IsString() @MaxLength(1000) title!: string;
  @IsString() @MaxLength(2000) body!: string;
  @IsString() @MaxLength(1000) buttonLabel!: string;
  @IsString() @MaxLength(1000) link!: string;
  @IsIn(BANNER_ARTS) art!: BannerArt;
  @IsBoolean() visible!: boolean;
}

export class BannerOrderDto {
  @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) @MaxLength(40, { each: true }) ids!: string[];
}

export class FeaturedDto {
  @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) @MaxLength(120, { each: true }) courses!: string[];
}

export class UpdateLandingPageDto {
  @IsString() @MaxLength(1000) heading!: string;
  @IsString() @MaxLength(1000) seoTitle!: string;
  @IsString() @MaxLength(2000) seoDescription!: string;
  @IsString() @MaxLength(50_000) body!: string;
  @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(80) category!: string | null;
  @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) @MaxLength(120, { each: true }) courses!: string[];
  @IsBoolean() published!: boolean;
}

export class CreateLandingPageDto extends UpdateLandingPageDto {
  @IsString() @MaxLength(200) slug!: string;
}
