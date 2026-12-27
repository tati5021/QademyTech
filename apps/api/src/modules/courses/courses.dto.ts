import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested } from 'class-validator';
import { type CourseTranslations, COURSE_THUMBNAIL, LANGUAGE_CODE, LIMITS, PREVIEW_ALL, SLUG, type CodeLanguage, type CourseLevelValue, type DraftCaption, type DraftDetails, VIDEO_LIMITS } from '@qademy/shared';

/** POST /api/studio/drafts */
export class CreateDraftDto {
  @IsString() @MaxLength(LIMITS.title) title!: string;
}

export class DraftDetailsDto implements DraftDetails {
  @IsString() @Matches(SLUG, { message: 'The web address may only use lowercase letters, digits and single dashes.' }) @MaxLength(LIMITS.slug) slug!: string;
  @IsString() @MaxLength(LIMITS.title) title!: string;
  @IsString() @MaxLength(LIMITS.subtitle) subtitle!: string;
  @IsString() @MaxLength(LIMITS.description) description!: string;
  @IsIn(['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'ALL_LEVELS']) level!: CourseLevelValue;
  @IsArray() @ArrayMaxSize(LIMITS.listItems) @IsString({ each: true }) @MaxLength(LIMITS.listItem, { each: true }) outcomes!: string[];
  @IsArray() @ArrayMaxSize(LIMITS.listItems) @IsString({ each: true }) @MaxLength(LIMITS.listItem, { each: true }) requirements!: string[];
  /** In paise; 0 is free. */
  @IsInt() @Min(0) @Max(10_000_000) priceMinor!: number;
  @IsIn(['NONE', 'PYTHON', 'C', 'CPP', 'JAVASCRIPT']) codeLanguage!: CodeLanguage;
  /** Any number of pages the instructor chooses, or PREVIEW_ALL for every page. */
  @IsInt() @Min(0) @Max(PREVIEW_ALL) previewPages!: number;
  @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(40) categoryId!: string | null;
  /** Checked by parseTranslations (@qademy/shared). */
  @IsOptional() @IsObject() translations?: CourseTranslations;
  @IsOptional() @Matches(LANGUAGE_CODE, { message: 'Choose the course language from the list.' }) language?: string;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Matches(COURSE_THUMBNAIL, { message: 'Upload the thumbnail to Qademy.' }) thumbnailUrl?: string | null;
  /** Kept as typed; submitting asks for a video address. */
  @IsOptional() @IsString() @MaxLength(VIDEO_LIMITS.url) promoVideoUrl?: string;
  /** Checked by parseCaptions (@qademy/shared). */
  @IsOptional() @IsArray() @ArrayMaxSize(VIDEO_LIMITS.captions) promoCaptions?: DraftCaption[];
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(60) newCategoryName?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(40) newCategoryParentId?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(60) newCategoryParentName?: string | null;
}

/** PUT /api/studio/drafts/:id: the whole draft. The curriculum is checked by parseDraftContent (@qademy/shared). */
export class SaveDraftDto {
  @ValidateNested() @Type(() => DraftDetailsDto) details!: DraftDetailsDto;
  @IsObject() content!: Record<string, unknown>;
}

/** POST /api/admin/review/drafts/:id/approve */
export class ApproveDto {
  /** The subcategory the course goes into (the moderator can change the instructor's choice). */
  @IsString() @MaxLength(40) categoryId!: string;
  /** The quality checklist (FR-ADM-004), with every point OK. */
  @IsOptional() @IsObject() checklist?: Record<string, unknown>;
  /** When the version the reviewer looked at was submitted: a newer one isn't approved unseen. */
  @IsOptional() @IsString() @MaxLength(40) submittedAt?: string;
}

/** PUT /api/admin/review/drafts/:id/checklist: how far the reviewer is. */
export class ChecklistDto {
  @IsObject() checklist!: Record<string, unknown>;
  @IsOptional() @IsString() @MaxLength(40) submittedAt?: string;
}

/** POST /api/admin/review/drafts/:id/reject: a note, checklist points that need changes, or both. */
export class RejectDto {
  @IsOptional() @IsString() @MaxLength(LIMITS.reviewNote) note?: string;
  @IsOptional() @IsObject() checklist?: Record<string, unknown>;
  @IsOptional() @IsString() @MaxLength(40) submittedAt?: string;
}

/** POST /api/admin/courses/:slug/unpublish: why, for the instructor who gets the course back to check. */
export class UnpublishDto {
  @IsString() @MinLength(10, { message: 'Tell the instructor why the course is unpublished and what to check (at least 10 characters).' }) @MaxLength(LIMITS.reviewNote) reason!: string;
}

/** POST /api/admin/courses/:slug/edit: edit a course directly; takeOver continues an edit another reviewer has open. */
export class StaffEditDto {
  @IsOptional() @IsBoolean() takeOver?: boolean;
}

/** POST /api/admin/drafts/:id/publish: what was changed, for the course's instructor. */
export class PublishEditDto {
  @IsString() @MinLength(10, { message: 'Tell the instructor what you changed (at least 10 characters).' }) @MaxLength(LIMITS.reviewNote) note!: string;
}

/** PUT /api/admin/courses/:slug/instructor */
export class AssignInstructorDto {
  @IsString() @MaxLength(40) instructorId!: string;
}

/** POST /api/admin/categories: a category, or a subcategory of parentId. */
export class CreateCategoryDto {
  @IsString() @MinLength(2) @MaxLength(LIMITS.categoryName) name!: string;
  @IsOptional() @IsString() @MaxLength(40) parentId?: string;
}

/** PATCH /api/admin/categories/:id: a new name, or the category to move a subcategory under. */
export class UpdateCategoryDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(LIMITS.categoryName) name?: string;
  @IsOptional() @IsString() @MaxLength(40) parentId?: string;
}

/** PUT /api/admin/categories/order: every category at the top level (parentId null) or under one category, in order. */
export class CategoryOrderDto {
  @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(40) parentId!: string | null;
  @IsArray() @ArrayMaxSize(500) @IsString({ each: true }) @MaxLength(40, { each: true }) ids!: string[];
}
