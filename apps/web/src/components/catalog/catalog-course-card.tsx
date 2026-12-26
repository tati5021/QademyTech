'use client';

import Link from 'next/link';
import { COURSE_LEVEL_LABEL, type CourseSummary } from '@qademy/shared';
import { Rating } from '@/components/home/course-card';
import { useT } from '@/components/language';
import { count, hours } from '@/lib/counts';
import { CoursePrice } from './course-price';
import { CourseImage } from './course-image';
import { WishlistHeart } from './wishlist';
import { levelBars } from './language-thumb';

/** "New" until a course has ratings; we never show made-up ratings (FR-DSC-004). */
export function RatingOrNew({ ratingAvg, ratingCount, inverse }: { ratingAvg: number; ratingCount: number; inverse?: boolean }) {
  const t = useT();
  if (ratingCount > 0) return <Rating rating={ratingAvg} count={ratingCount} inverse={inverse} label={t('Rated {rating} out of 5 from {n} ratings', { rating: ratingAvg.toFixed(1), n: ratingCount.toLocaleString('en-IN') })} />;
  return (
    <span className={`inline-flex items-center gap-2 text-body-sm ${inverse ? 'text-gray-200' : 'text-text-secondary'}`}>
      <span className="rounded-sm bg-teal-50 px-2 py-0.5 text-caption font-bold text-teal-800">{t('New')}</span>
      {t('No ratings yet')}
    </span>
  );
}

/** The Bestseller badge (FR-DSC-007): on the best-selling courses' cards and course pages. */
export function BestsellerBadge() {
  const t = useT();
  return <span className="self-start rounded-sm bg-amber-100 px-2 py-0.5 text-caption font-bold text-amber-900">{t('Bestseller')}</span>;
}

/**
 * A course card, in the catalog grid and the home page's rows: picture, title, subtitle, instructor, size, level and
 * price, with a heart to add it to the wishlist (FR-DSC-006). The title's link covers the whole card. `heading` fits the
 * page's outline.
 */
export function CatalogCourseCard({ course, wishlist = true, heading: Heading = 'h3' }: { course: CourseSummary; wishlist?: boolean; heading?: 'h2' | 'h3' }) {
  const t = useT();
  const { stats } = course;
  return (
    <article className="group relative flex h-full flex-col gap-2 rounded-lg border border-border bg-bg p-3 text-text transition-shadow hover:shadow-md">
      <div className="aspect-video overflow-hidden rounded-md">
        <CourseImage thumbnailUrl={course.thumbnailUrl} subcategory={course.category?.slug} level={levelBars[course.level]} />
      </div>
      <Heading className="mt-1 font-display text-card-title">
        <Link
          href={`/courses/${course.slug}`}
          className="after:absolute after:inset-0 after:rounded-lg group-hover:underline group-hover:underline-offset-3 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus"
        >
          {course.title}
        </Link>
      </Heading>
      {course.subtitle && <p className="line-clamp-2 text-body-sm text-text-secondary">{course.subtitle}</p>}
      <p className="text-caption text-text-secondary">{course.instructor}</p>
      <RatingOrNew ratingAvg={course.ratingAvg} ratingCount={course.ratingCount} />
      {stats && (
        <p className="text-caption text-text-secondary">
          {hours(t, stats.minutes)} · {count(t, stats.pages, '{n} page', '{n} pages')} · {count(t, stats.labs, '{n} lab', '{n} labs')} ·{' '}
          {t(COURSE_LEVEL_LABEL[course.level])}
        </p>
      )}
      {course.bestseller && <BestsellerBadge />}
      <div className="mt-auto pt-1">
        <CoursePrice priceMinor={course.priceMinor} currency={course.currency} sale={course.sale} />
      </div>
      {wishlist && <WishlistHeart slug={course.slug} title={course.title} className="absolute top-5 right-5 z-10" />}
    </article>
  );
}
