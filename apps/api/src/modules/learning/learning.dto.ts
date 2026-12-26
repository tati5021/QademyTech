import { CHECK_LIMITS, WATCHED_PARTS_MAX, type WatchedPart } from '@qademy/shared';
import { Type } from 'class-transformer';
import { ArrayMaxSize, Equals, IsArray, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateBy, ValidateNested } from 'class-validator';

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
  /** No longer taken: quizzes are marked on the server (FR-LRN-007). Sent by players loaded before then; refused with 400. */
  @IsOptional() @IsInt() @Min(0) @Max(100) scorePct?: number;
  /** The learner marks the page complete (FR-LRN-003). */
  @IsOptional() @Equals(true) complete?: true;
}

const DAY = 86_400;
const isPart = (p: unknown) => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number' && n >= 0 && n <= DAY) && p[0] <= p[1];
const IsWatchedParts = () =>
  ValidateBy({
    name: 'isWatchedParts',
    validator: {
      validate: (v: unknown) => Array.isArray(v) && v.length <= WATCHED_PARTS_MAX && v.every(isPart),
      defaultMessage: () => `parts must be up to ${WATCHED_PARTS_MAX} [from, to] pairs of seconds`,
    },
  });

/** The parts of a page's video played so far (FR-LRN-003). */
export class WatchedDto {
  /** The video's address, as the player knows it. */
  @IsString() @MinLength(1) @MaxLength(500) video!: string;
  @IsNumber() @Min(0.1) @Max(DAY) duration!: number;
  @IsWatchedParts() parts!: WatchedPart[];
}

/** POST /api/learning/player/:slug/position, sent by the video player (FR-LRN-002, FR-LRN-003). */
export class PositionDto {
  @IsString() @Matches(/^[A-Za-z0-9_-]{1,120}$/) pageId!: string;
  /** Whole seconds into the page's video; 0 once it has been watched to the end. */
  @IsInt() @Min(0) @Max(DAY) seconds!: number;
  @IsOptional() @ValidateNested() @Type(() => WatchedDto) watched?: WatchedDto;
}

/** POST /api/learning/player/:slug/checks: what the learner's program did in each check of a lab (FR-LRN-011); looked at by the service. */
export class ChecksDto {
  @IsString() @Matches(/^[A-Za-z0-9_-]{1,120}$/) pageId!: string;
  @IsArray() @ArrayMaxSize(CHECK_LIMITS.perPage) runs!: unknown[];
}

/** POST /api/learning/player/:slug/quiz/start, sent by the player when a try at a quiz starts (FR-LRN-007). */
export class QuizStartDto {
  @IsString() @Matches(/^[A-Za-z0-9_-]{1,120}$/) pageId!: string;
}

/**
 * POST /api/learning/player/:slug/quiz/submit: the learner's answers, one list per question (the numbers of the options
 * chosen, or the typed text); checked against the quiz itself by the service (FR-LRN-007).
 */
export class QuizSubmitDto {
  @IsString() @Matches(/^[A-Za-z0-9_-]{1,120}$/) pageId!: string;
  @IsArray() @ArrayMaxSize(500) answers!: unknown[];
}
