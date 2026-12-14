'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { skillTabs } from '@/content/home';
import { ArrowRightIcon } from '../icons';
import { CourseCarousel } from './course-carousel';

/** Category tabs that switch the course row below them. */
export function SkillTabs() {
  const [active, setActive] = useState(0);
  const id = useId();
  const tab = skillTabs[active];

  return (
    <div>
      <div role="tablist" aria-label="Course categories" className="relative flex gap-6 overflow-x-auto border-b border-border [scrollbar-width:none]">
        {skillTabs.map((t, i) => (
          <button
            key={t.label}
            type="button"
            role="tab"
            id={`${id}-tab-${i}`}
            aria-selected={i === active}
            aria-controls={`${id}-panel`}
            onClick={() => setActive(i)}
            className={`-mb-px shrink-0 border-b-2 pb-3 text-label transition-colors ${
              i === active ? 'border-text text-text' : 'border-transparent text-text-secondary hover:text-text'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${active}`} className="mt-6 rounded-lg bg-bg-subtle p-4 md:p-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <h3 className="font-display text-h3">{tab.heading}</h3>
          <Link href="/courses" className="inline-flex items-center gap-1 text-label text-primary hover:text-primary-hover">
            Show all {tab.label.toLowerCase()} courses <ArrowRightIcon size={16} />
          </Link>
        </div>
        <CourseCarousel courses={tab.courses} label={`${tab.label} courses`} />
      </div>
    </div>
  );
}
