/** Catalog replies shared by the API (apps/api catalog module) and the web app (FR-DSC-001, FR-DSC-004). */
import type { CourseLevel } from './course';

/** A category with its published-course count; top-level categories hold their subcategories. */
export interface CategoryNode {
  slug: string;
  name: string;
  courseCount: number;
  children: CategoryNode[];
}

/** Counts shown for a course, worked out from its content when it was imported. */
export interface CourseStats {
  modules: number;
  pages: number;
  labs: number;
  codePages: number;
  quizzes: number;
  questions: number;
  /** Estimated study time in minutes. */
  minutes: number;
}

/** What a course card in the catalog shows. */
export interface CourseSummary {
  slug: string;
  title: string;
  subtitle: string | null;
  level: CourseLevel;
  /** Price in the currency's minor unit (paise for INR); 0 means free. */
  priceMinor: number;
  currency: string;
  ratingAvg: number;
  ratingCount: number;
  enrollmentCount: number;
  instructor: string;
  category: { slug: string; name: string } | null;
  stats: CourseStats | null;
  updatedAt: string | null;
}

export interface LectureOutline {
  /** The page's id in the course player (/learn/<slug>?page=<pageId>). */
  pageId: string;
  title: string;
  /** The package's own heading this lecture sits under, e.g. "1.2 Your first program". */
  topic: string | null;
  type: 'VIDEO' | 'ARTICLE' | 'QUIZ' | 'ASSIGNMENT';
  durationSeconds: number;
  isFreePreview: boolean;
}

export interface SectionOutline {
  title: string;
  durationSeconds: number;
  lectures: LectureOutline[];
}

/** Everything the course page shows. */
export interface CourseDetail extends CourseSummary {
  description: string | null;
  outcomes: string[];
  requirements: string[];
  instructorProfile: { name: string; headline: string | null; bio: string | null; avatarUrl: string | null };
  /** Breadcrumb from the top category down. */
  categoryPath: { slug: string; name: string }[];
  sections: SectionOutline[];
  prerequisites: { slug: string; title: string }[];
  /** Other published courses in the same subcategory. */
  related: CourseSummary[];
}

export const COURSE_LEVEL_LABEL: Record<CourseLevel, string> = {
  BEGINNER: 'Beginner',
  INTERMEDIATE: 'Intermediate',
  ADVANCED: 'Advanced',
  ALL_LEVELS: 'All levels',
};

/** Sort orders for the catalog list. */
export const CATALOG_SORTS = ['recommended', 'newest', 'title'] as const;
export type CatalogSort = (typeof CATALOG_SORTS)[number];
