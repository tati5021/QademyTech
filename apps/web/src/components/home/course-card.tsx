import Link from 'next/link';
import type { Course } from '@/content/home';
import { CourseThumb } from './course-thumb';

const STAR = 'M12 2.6l2.85 6.07 6.65.78-4.92 4.54 1.31 6.57L12 17.27l-5.89 3.29 1.31-6.57L2.5 9.45l6.65-.78z';
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

export function formatPrice(value: number) {
  return inr.format(value);
}

export function Stars({ rating, size = 14 }: { rating: number; size?: number }) {
  return (
    <span className="inline-flex gap-px text-rating" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.max(0, Math.min(1, rating - i)); // 0..1 portion of this star
        return (
          <svg key={i} width={size} height={size} viewBox="0 0 24 24">
            <path d={STAR} fill="none" stroke="currentColor" strokeWidth="1.6" />
            {fill > 0 && <path d={STAR} fill="currentColor" style={{ clipPath: `inset(0 ${100 - Math.round(fill * 2) * 50}% 0 0)` }} />}
          </svg>
        );
      })}
    </span>
  );
}

/** The rating with its stars and count; `inverse` on a dark background, such as the course page's header. */
export function Rating({ rating, count, inverse }: { rating: number; count: number; inverse?: boolean }) {
  return (
    <span
      className="inline-flex items-center gap-1 text-body-sm"
      aria-label={`Rated ${rating.toFixed(1)} out of 5 from ${count.toLocaleString('en-IN')} ratings`}
    >
      <span className={`font-bold ${inverse ? 'text-text-inverse' : 'text-amber-600'}`} aria-hidden="true">
        {rating.toFixed(1)}
      </span>
      <Stars rating={rating} />
      <span className={`text-caption ${inverse ? 'text-gray-200' : 'text-text-secondary'}`} aria-hidden="true">
        ({count.toLocaleString('en-IN')})
      </span>
    </span>
  );
}

const badgeStyles: Record<NonNullable<Course['badge']>, string> = {
  Bestseller: 'bg-amber-100 text-amber-900',
  New: 'bg-teal-50 text-teal-800',
  'Highest rated': 'bg-bg-muted text-text',
};

export function CourseCard({ course }: { course: Course }) {
  return (
    <Link href={`/courses/${course.slug}`} className="group relative flex w-full flex-col gap-2 text-text">
      <div className="aspect-video overflow-hidden rounded-md border border-border transition-shadow group-hover:shadow-md">
        <CourseThumb art={course.art} />
      </div>
      <h3 className="mt-1 line-clamp-2 font-display text-card-title group-hover:underline group-hover:underline-offset-3">
        {course.title}
      </h3>
      <p className="text-body-sm text-text-secondary">{course.instructor}</p>
      <Rating rating={course.rating} count={course.ratingCount} />
      <p className="flex items-baseline gap-2">
        <span className="text-[18px] leading-6 font-bold">{formatPrice(course.price)}</span>
        {course.listPrice && (
          <s className="text-body-sm text-text-secondary">
            <span className="sr-only">Original price </span>
            {formatPrice(course.listPrice)}
          </s>
        )}
      </p>
      {course.badge && (
        <span className={`self-start rounded-sm px-2 py-0.5 text-caption font-bold ${badgeStyles[course.badge]}`}>
          {course.badge}
        </span>
      )}
    </Link>
  );
}
