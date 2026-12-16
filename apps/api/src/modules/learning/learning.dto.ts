import { IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const isCourseSlug = (s: string) => SLUG.test(s) && s.length <= 120;

/** POST /api/learning/enrollments */
export class EnrollDto {
  @IsString() @Matches(SLUG) @MaxLength(120) slug!: string;
}

/** POST /api/learning/player/:slug/progress, sent by the player bridge. */
export class ProgressDto {
  /** The package's page id (letters, digits, dashes and underscores). */
  @IsString() @Matches(/^[A-Za-z0-9_-]{1,120}$/) pageId!: string;
  /** A quiz score in percent, sent when the player records a new best score. */
  @IsOptional() @IsInt() @Min(0) @Max(100) scorePct?: number;
}

/** POST /api/learning/player/:slug/position, sent by the video player (FR-LRN-002). */
export class PositionDto {
  @IsString() @Matches(/^[A-Za-z0-9_-]{1,120}$/) pageId!: string;
  /** Whole seconds into the page's video; 0 once it has been watched to the end. */
  @IsInt() @Min(0) @Max(86_400) seconds!: number;
}
