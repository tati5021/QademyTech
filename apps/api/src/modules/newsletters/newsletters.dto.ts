import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsDefined, IsIn, IsOptional, IsString, Matches, MaxLength, ValidateNested } from 'class-validator';
import { AUDIENCE_GROUPS, type AudienceGroup } from '@qademy/shared';

export class AudienceDto {
  @IsIn(AUDIENCE_GROUPS.map((g) => g.key)) group!: AudienceGroup;
  @IsOptional() @IsString() @MaxLength(120) category!: string | null;
  @IsArray() @ArrayMaxSize(300) @Matches(/^[A-Z]{2}$/, { each: true }) countries!: string[];
}

/** The shapes only; newsletterProblem checks the rest and says what is wrong in plain words. */
export class NewsletterDto {
  @IsString() @MaxLength(1000) subject!: string;
  @IsString() @MaxLength(50_000) body!: string;
  @IsString() @MaxLength(1000) buttonLabel!: string;
  @IsString() @MaxLength(2000) link!: string;
  @IsDefined() @ValidateNested() @Type(() => AudienceDto) audience!: AudienceDto;
}
