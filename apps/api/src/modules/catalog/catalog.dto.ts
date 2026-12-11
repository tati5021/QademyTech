import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { CATALOG_SORTS, CourseLevel, type CatalogSort } from '@qademy/shared';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Query string of GET /catalog/courses. Unknown values are rejected with 400. */
export class CourseListQuery {
  @IsOptional() @Matches(SLUG) @MaxLength(80) category?: string;
  @IsOptional() @Matches(SLUG) @MaxLength(80) sub?: string;
  @IsOptional() @IsIn(Object.values(CourseLevel)) level?: CourseLevel;
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  /** A topic link ("Cloud engineer", "Java"): a category of that name, or whole words in a course's title. */
  @IsOptional() @IsString() @MaxLength(100) topic?: string;
  @IsOptional() @IsIn(CATALOG_SORTS) sort?: CatalogSort;
}

export const isCourseSlug = (s: string) => SLUG.test(s) && s.length <= 120;
