import type { CourseSummary } from './catalog';
import type { HomeBanner } from './site-content';

/**
 * The home page's course rows (FR-DSC-007), made from real courses: Trending (the most new enrolments lately),
 * Bestsellers (the most paid purchases) and New courses (published lately), and the skill tabs (the biggest categories).
 */
export const HOME_LIMITS = {
  /** Courses in each row. */
  perRow: 10,
  /** Trending counts the enrolments of the last this-many days. */
  trendingDays: 30,
  /** A course is new for this many days after it is first published. */
  newDays: 90,
  /** The Bestseller badge goes to at most this many courses, those sold most… */
  bestsellers: 10,
  /** …each with at least this many paid purchases. */
  bestsellerMinSales: 3,
  /** Skill tabs: this many categories, those with the most published courses. */
  tabs: 6,
} as const;

/** A skill tab: a top-level category and its most-enrolled courses. */
export interface HomeCategoryRow {
  slug: string;
  name: string;
  courses: CourseSummary[];
}

/** GET /api/catalog/home. A row with no courses is empty, and the page leaves it out. */
export interface HomeSections {
  /** The banners at the top and the Featured courses, both chosen by staff (FR-ADM-010). */
  banners: HomeBanner[];
  featured: CourseSummary[];
  trending: CourseSummary[];
  bestsellers: CourseSummary[];
  newest: CourseSummary[];
  categories: HomeCategoryRow[];
}

/**
 * The courses that get the Bestseller badge: the `limit` with the most paid purchases, each with at least `min`. Ties
 * go to the course with more learners, then by id, so the same courses get it every time.
 */
export function pickBestsellers(
  sales: { courseId: string; sold: number; learners?: number }[],
  limit: number = HOME_LIMITS.bestsellers,
  min: number = HOME_LIMITS.bestsellerMinSales,
): string[] {
  return sales
    .filter((s) => s.sold >= min)
    .sort((a, b) => b.sold - a.sold || (b.learners ?? 0) - (a.learners ?? 0) || (a.courseId < b.courseId ? -1 : 1))
    .slice(0, Math.max(0, limit))
    .map((s) => s.courseId);
}

/** Whether a course published at `publishedAt` still counts as new at `now`. */
export function isNewCourse(publishedAt: Date | string | null, now: Date = new Date(), days: number = HOME_LIMITS.newDays): boolean {
  if (!publishedAt) return false;
  const at = new Date(publishedAt).getTime();
  return Number.isFinite(at) && at <= now.getTime() && now.getTime() - at < days * 86_400_000;
}
