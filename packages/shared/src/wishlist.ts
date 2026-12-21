import type { CourseSummary } from './catalog';

/** A learner's wishlist (FR-DSC-006): published courses they want to remember, newest first. */
export const WISHLIST_LIMITS = { max: 200 } as const;

export const WishlistErrorCode = {
  /** The course isn't published (or isn't there). */
  NOT_FOUND: 'COURSE_NOT_FOUND',
  /** They are enrolled in it already: it is in My learning. */
  ENROLLED: 'ALREADY_ENROLLED',
  /** The wishlist has WISHLIST_LIMITS.max courses. */
  FULL: 'WISHLIST_FULL',
} as const;

/** A course on the wishlist, with when it was added and whether it is in the cart. */
export interface WishlistCourse extends CourseSummary {
  addedAt: string;
  inCart: boolean;
}

/** GET /api/wishlist. */
export interface Wishlist {
  courses: WishlistCourse[];
}

/** GET /api/wishlist/slugs and every change: which courses are on the wishlist, for the hearts on course cards. */
export interface WishlistSlugs {
  slugs: string[];
}
