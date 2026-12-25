import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import {
  CATALOG_SORTS,
  CourseLevel,
  DURATION_FILTERS,
  LANGUAGE_CODE,
  PRICE_FILTERS,
  RATING_FILTERS,
  type CatalogSort,
  type DurationFilter,
  type PriceFilter,
  type RatingFilter,
} from '@qademy/shared';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** One to ten course language codes, comma-separated: "en,hi". */
const COURSE_LANGUAGE_LIST = /^[a-z]{2,3}(-[A-Z]{2})?(,[a-z]{2,3}(-[A-Z]{2})?){0,9}$/;

/** Query string of GET /catalog/courses. Unknown values are rejected with 400. */
export class CourseListQuery {
  @IsOptional() @Matches(SLUG) @MaxLength(80) category?: string;
  @IsOptional() @Matches(SLUG) @MaxLength(80) sub?: string;
  @IsOptional() @IsIn(Object.values(CourseLevel)) level?: CourseLevel;
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  /** A topic link ("Cloud engineer", "Java"): a category of that name, or whole words in a course's title. */
  @IsOptional() @IsString() @MaxLength(100) topic?: string;
  @IsOptional() @IsIn(CATALOG_SORTS) sort?: CatalogSort;
  /** Which page of COURSES_PER_PAGE courses, from 1; one past the end gives the last. */
  @IsOptional() @Matches(/^[1-9]\d{0,4}$/) page?: string;
  @IsOptional() @IsIn(PRICE_FILTERS.map((f) => f.value)) price?: PriceFilter;
  /** The lowest average rating: 4.5, 4, 3.5 or 3. */
  @IsOptional() @IsIn(RATING_FILTERS.map((f) => f.value)) rating?: RatingFilter;
  /** Study time in hours: 0-1, 1-3, 3-6, 6-17 or 17+. */
  @IsOptional() @IsIn(DURATION_FILTERS.map((f) => f.value)) duration?: DurationFilter;
  @IsOptional() @Matches(LANGUAGE_CODE) @MaxLength(10) language?: string;
  /** Courses with subtitles in this language (FR-ADV-008), whatever its region: "hi". */
  @IsOptional() @Matches(/^[a-z]{2,3}$/) subtitles?: string;
  /**
   * The person's course languages (FR-ACC-007), comma-separated ("en,hi"): courses in any of them. A chosen
   * `language` wins over this. Up to 10 codes.
   */
  @IsOptional() @Matches(COURSE_LANGUAGE_LIST) @MaxLength(120) languages?: string;
}

export const isCourseSlug = (s: string) => SLUG.test(s) && s.length <= 120;
