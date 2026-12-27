/** Catalog replies shared by the API (apps/api catalog module) and the web app (FR-DSC-001, FR-DSC-004). */
import type { CourseLevel } from './course';
import type { SubtitleCount } from './subtitles';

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
  /** Assignments, graded by the instructor or by peers (FR-INS-007); 0 for courses published before they existed. */
  assignments?: number;
  /** Estimated study time in minutes. */
  minutes: number;
  /** Lesson videos, and how many of them have subtitles in each language (FR-ADV-008); left out when none has. */
  videos?: number;
  subtitles?: SubtitleCount[];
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
  /** `priceMinor` is the regional price for this country (FR-PAY-013); null for the usual price. */
  priceCountry: string | null;
  /** A sale on it now (FR-ADM-007), with the price during it. */
  sale: import('./coupons').CourseSale | null;
  ratingAvg: number;
  ratingCount: number;
  enrollmentCount: number;
  instructor: string;
  category: { slug: string; name: string } | null;
  stats: CourseStats | null;
  updatedAt: string | null;
  /** The uploaded course picture (FR-INS-005); null shows the drawn one. */
  thumbnailUrl: string | null;
  /** The language the course is taught in, as an ISO 639-1 code such as "en". */
  language: string;
  /** One of the best-selling courses (FR-DSC-007): it gets the Bestseller badge. */
  bestseller: boolean;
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
  /** The promo video anyone can watch on the course page (FR-INS-005), or null. */
  promoVideoUrl: string | null;
  /** The promo video's subtitles (FR-ADV-008); uploaded ones load from /catalog/courses/<slug>/promo-subtitles/<file>. */
  promoCaptions: import('./video').DraftCaption[];
  description: string | null;
  outcomes: string[];
  requirements: string[];
  instructorProfile: {
    name: string;
    headline: string | null;
    bio: string | null;
    avatarUrl: string | null;
  };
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

/**
 * Sort orders for the catalog list (FR-DSC-003). "recommended" is the catalog's own order, and a search's best matches
 * first; "relevance" is the same, the name a search results page uses.
 */
export const CATALOG_SORTS = [
  'recommended',
  'relevance',
  'rating',
  'newest',
  'price-low',
  'price-high',
  'title',
] as const;
export type CatalogSort = (typeof CATALOG_SORTS)[number];

// ------------------------------------------------------------------------------------------------ filters (FR-DSC-003)

export const PRICE_FILTERS = [
  { value: 'free', label: 'Free' },
  { value: 'paid', label: 'Paid' },
] as const;
export type PriceFilter = (typeof PRICE_FILTERS)[number]['value'];

/** The lowest average rating a course may have; a course with no ratings yet has none and is left out. */
export const RATING_FILTERS = [
  { value: '4.5', label: '4.5 & up', min: 4.5 },
  { value: '4', label: '4.0 & up', min: 4 },
  { value: '3.5', label: '3.5 & up', min: 3.5 },
  { value: '3', label: '3.0 & up', min: 3 },
] as const;
export type RatingFilter = (typeof RATING_FILTERS)[number]['value'];

/** Study time in hours: from (inclusive) and up to (exclusive; null for no limit). */
export const DURATION_FILTERS = [
  { value: '0-1', label: '0–1 hour', from: 0, to: 1 },
  { value: '1-3', label: '1–3 hours', from: 1, to: 3 },
  { value: '3-6', label: '3–6 hours', from: 3, to: 6 },
  { value: '6-17', label: '6–17 hours', from: 6, to: 17 },
  { value: '17+', label: '17+ hours', from: 17, to: null },
] as const;
export type DurationFilter = (typeof DURATION_FILTERS)[number]['value'];

/** A course language code: "en", "hi", "pt-BR". */
export const LANGUAGE_CODE = /^[a-z]{2,3}(-[A-Z]{2})?$/;

export const matchesPrice = (priceMinor: number, f: PriceFilter) =>
  f === 'free' ? priceMinor === 0 : priceMinor > 0;
export const matchesRating = (ratingAvg: number, ratingCount: number, f: RatingFilter) =>
  ratingCount > 0 && ratingAvg >= RATING_FILTERS.find((r) => r.value === f)!.min;
/** A course with no study time worked out matches no duration. */
export function matchesDuration(minutes: number | null | undefined, f: DurationFilter): boolean {
  if (minutes == null) return false;
  const d = DURATION_FILTERS.find((x) => x.value === f)!;
  return minutes >= d.from * 60 && (d.to === null || minutes < d.to * 60);
}

/** One option of a filter, and how many courses it would give with the other filters as they are. */
export interface FacetOption {
  value: string;
  count: number;
}

/** The catalog filters' options with their counts, for the filter panel. */
export interface CatalogFacets {
  level: FacetOption[];
  price: FacetOption[];
  rating: FacetOption[];
  duration: FacetOption[];
  language: FacetOption[];
  /** Languages courses have subtitles in, without regions; a course counts once in each. */
  subtitles: FacetOption[];
}

/** How many courses a page of the catalog or of search results shows (NFR-007, NFR-008). */
export const COURSES_PER_PAGE = 24;

/** One page of the courses found. */
export interface CourseList {
  /** All the courses found, on every page. */
  total: number;
  /** This page, from 1, and how many there are (1 when nothing is found). */
  page: number;
  pages: number;
  courses: CourseSummary[];
  facets: CatalogFacets;
}

/** The page numbers to link to: the first, the last and those beside the current one; null where some are left out. */
export function pageLinks(page: number, pages: number): (number | null)[] {
  const near = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  // One number left out is shown rather than dots.
  return near.flatMap((n, i) => (i === 0 || n - near[i - 1] === 1 ? [n] : n - near[i - 1] === 2 ? [n - 1, n] : [null, n]));
}

/** The length of a page, section or module, as the course page and the player show it: "1 h 25 min", "50 min". */
export function formatDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}
