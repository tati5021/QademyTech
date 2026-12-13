/** Course review lifecycle (FR-INS-006, FR-ADM-004). */
export const CourseStatus = {
  DRAFT: 'DRAFT',
  IN_REVIEW: 'IN_REVIEW',
  PUBLISHED: 'PUBLISHED',
  REJECTED: 'REJECTED',
  UNPUBLISHED: 'UNPUBLISHED',
} as const;
export type CourseStatus = (typeof CourseStatus)[keyof typeof CourseStatus];

export const CourseLevel = {
  BEGINNER: 'BEGINNER',
  INTERMEDIATE: 'INTERMEDIATE',
  ADVANCED: 'ADVANCED',
  ALL_LEVELS: 'ALL_LEVELS',
} as const;
export type CourseLevel = (typeof CourseLevel)[keyof typeof CourseLevel];

/** A lecture counts as complete at this share watched (FR-LRN-003). */
export const LECTURE_COMPLETE_THRESHOLD = 0.9;

/** Max upload size per video, in bytes (FR-INS-003). */
export const MAX_VIDEO_UPLOAD_BYTES = 4 * 1024 ** 3;
