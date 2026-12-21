import Link from 'next/link';
import { COURSE_LEVEL_LABEL, type CourseSummary } from '@qademy/shared';
import { Rating } from '@/components/home/course-card';
import { formatHours, plural } from '@/lib/catalog';
import { CoursePrice } from './course-price';
import { CourseImage } from './course-image';
import { levelBars } from './language-thumb';

/** "New" until a course has ratings; we never show made-up ratings (FR-DSC-004). */
export function RatingOrNew({ ratingAvg, ratingCount, inverse }: { ratingAvg: number; ratingCount: number; inverse?: boolean }) {
  if (ratingCount > 0) return <Rating rating={ratingAvg} count={ratingCount} inverse={inverse} />;
  return (
    <span className={`inline-flex items-center gap-2 text-body-sm ${inverse ? 'text-gray-200' : 'text-text-secondary'}`}>
      <span className="rounded-sm bg-teal-50 px-2 py-0.5 text-caption font-bold text-teal-800">New</span>
      No ratings yet
    </span>
  );
}

/** A course in the catalog grid: picture, title, subtitle, instructor, size, level and price. */
export function CatalogCourseCard({ course }: { course: CourseSummary }) {
  const { stats } = course;
  return (
    <Link
      href={`/courses/${course.slug}`}
      className="group flex h-full flex-col gap-2 rounded-lg border border-border bg-bg p-3 text-text transition-shadow hover:shadow-md"
    >
      <div className="aspect-video overflow-hidden rounded-md">
        <CourseImage thumbnailUrl={course.thumbnailUrl} subcategory={course.category?.slug} level={levelBars[course.level]} />
      </div>
      <h3 className="mt-1 font-display text-card-title group-hover:underline group-hover:underline-offset-3">{course.title}</h3>
      {course.subtitle && <p className="line-clamp-2 text-body-sm text-text-secondary">{course.subtitle}</p>}
      <p className="text-caption text-text-secondary">{course.instructor}</p>
      <RatingOrNew ratingAvg={course.ratingAvg} ratingCount={course.ratingCount} />
      {stats && (
        <p className="text-caption text-text-secondary">
          {formatHours(stats.minutes)} · {plural(stats.pages, 'page')} · {plural(stats.labs, 'lab')} · {COURSE_LEVEL_LABEL[course.level]}
        </p>
      )}
      <div className="mt-auto pt-1">
        <CoursePrice priceMinor={course.priceMinor} currency={course.currency} sale={course.sale} />
      </div>
    </Link>
  );
}
