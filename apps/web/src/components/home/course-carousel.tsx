'use client';

import { useRef } from 'react';
import type { Course } from '@/content/home';
import { ChevronLeftIcon, ChevronRightIcon } from '../icons';
import { CourseCard } from './course-card';

/** A horizontally scrolling row of course cards with arrow buttons on desktop and swipe on touch. */
export function CourseCarousel({ courses, label }: { courses: Course[]; label: string }) {
  const track = useRef<HTMLUListElement>(null);
  const scroll = (dir: 1 | -1) => track.current?.scrollBy({ left: dir * track.current.clientWidth * 0.9, behavior: 'smooth' });

  return (
    <div className="relative">
      <ul
        ref={track}
        aria-label={label}
        className="relative -mx-4 flex snap-x snap-mandatory gap-6 overflow-x-auto scroll-smooth px-4 pb-2 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {courses.map((course) => (
          <li key={course.slug} className="w-[240px] shrink-0 snap-start md:w-[calc((100%-72px)/4)] md:min-w-[220px]">
            <CourseCard course={course} />
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => scroll(-1)}
        className="absolute top-[22%] -left-5 hidden size-11 place-items-center rounded-full bg-gray-900 text-white shadow-md transition-colors hover:bg-gray-700 dark:bg-gray-700 dark:hover:bg-gray-600 md:grid"
        aria-label={`Scroll ${label} left`}
      >
        <ChevronLeftIcon size={22} />
      </button>
      <button
        type="button"
        onClick={() => scroll(1)}
        className="absolute top-[22%] -right-5 hidden size-11 place-items-center rounded-full bg-gray-900 text-white shadow-md transition-colors hover:bg-gray-700 dark:bg-gray-700 dark:hover:bg-gray-600 md:grid"
        aria-label={`Scroll ${label} right`}
      >
        <ChevronRightIcon size={22} />
      </button>
    </div>
  );
}
