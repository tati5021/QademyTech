'use client';

import { useRef } from 'react';
import type { CourseSummary } from '@qademy/shared';
import { CatalogCourseCard } from '../catalog/catalog-course-card';
import { useT } from '../language';
import { ChevronLeftIcon, ChevronRightIcon } from '../icons';

/**
 * A horizontally scrolling row of course cards with arrow buttons on desktop and swipe on touch. `notes` puts a line under
 * a course's card, by slug.
 */
export function CourseCarousel({ courses, label, notes }: { courses: CourseSummary[]; label: string; notes?: Record<string, string> }) {
  const t = useT();
  const track = useRef<HTMLUListElement>(null);
  const scroll = (dir: 1 | -1) => track.current?.scrollBy({ left: dir * track.current.clientWidth * 0.9, behavior: 'smooth' });

  return (
    <div className="relative">
      <ul
        ref={track}
        aria-label={label}
        className="relative -mx-4 flex snap-x snap-mandatory gap-6 overflow-x-auto scroll-smooth px-4 pt-1 pb-2 [scrollbar-width:none] md:mx-0 md:px-1 [&::-webkit-scrollbar]:hidden"
      >
        {courses.map((course) => (
          <li key={course.slug} className="flex w-[260px] shrink-0 snap-start flex-col md:w-[calc((100%-72px)/4)] md:min-w-[220px]">
            <CatalogCourseCard course={course} />
            {notes?.[course.slug] && <p className="mt-2 shrink-0 text-caption text-text-secondary">{notes[course.slug]}</p>}
          </li>
        ))}
      </ul>
      {courses.length > 4 && (
        <>
          <button
            type="button"
            onClick={() => scroll(-1)}
            className="absolute top-[22%] -left-5 z-20 hidden size-11 place-items-center rounded-full bg-gray-900 text-white shadow-md transition-colors hover:bg-gray-700 dark:bg-gray-700 dark:hover:bg-gray-600 md:grid"
            aria-label={t('Scroll {name} left', { name: label })}
          >
            <ChevronLeftIcon size={22} />
          </button>
          <button
            type="button"
            onClick={() => scroll(1)}
            className="absolute top-[22%] -right-5 z-20 hidden size-11 place-items-center rounded-full bg-gray-900 text-white shadow-md transition-colors hover:bg-gray-700 dark:bg-gray-700 dark:hover:bg-gray-600 md:grid"
            aria-label={t('Scroll {name} right', { name: label })}
          >
            <ChevronRightIcon size={22} />
          </button>
        </>
      )}
    </div>
  );
}
