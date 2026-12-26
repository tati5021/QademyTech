'use client';

import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import type { HomeCategoryRow } from '@qademy/shared';
import { ArrowRightIcon } from '../icons';
import { useT } from '../language';
import { CourseCarousel } from './course-carousel';

/** Category tabs that switch the course row below them (FR-DSC-007): the biggest categories, with their courses. */
export function SkillTabs({ categories }: { categories: HomeCategoryRow[] }) {
  const t = useT();
  const [active, setActive] = useState(0);
  const id = useId();
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const tab = categories[active];
  if (!tab) return null;

  // Arrow keys move between the tabs, as the ARIA tabs pattern expects.
  const onKey = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? categories.length - 1 : step ? (active + step + categories.length) % categories.length : -1;
    if (to < 0) return;
    e.preventDefault();
    setActive(to);
    tabs.current[to]?.focus();
  };

  return (
    <div>
      <div role="tablist" aria-label={t('Course categories')} onKeyDown={onKey} className="relative flex gap-6 overflow-x-auto border-b border-border [scrollbar-width:none]">
        {categories.map((c, i) => (
          <button
            key={c.slug}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${id}-tab-${i}`}
            aria-selected={i === active}
            aria-controls={`${id}-panel`}
            tabIndex={i === active ? 0 : -1}
            onClick={() => setActive(i)}
            className={`-mb-px shrink-0 border-b-2 pb-3 text-label transition-colors ${
              i === active ? 'border-text text-text' : 'border-transparent text-text-secondary hover:text-text'
            }`}
          >
            {t(c.name)}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${active}`} className="mt-6 rounded-lg bg-bg-subtle p-4 md:p-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <h3 className="font-display text-h3">{t(tab.name)}</h3>
          <Link href={`/courses?category=${encodeURIComponent(tab.slug)}`} className="inline-flex items-center gap-1 text-label text-primary hover:text-primary-hover">
            {t('Show all courses in {name}', { name: t(tab.name) })} <ArrowRightIcon size={16} />
          </Link>
        </div>
        <CourseCarousel courses={tab.courses} label={t('Courses in {name}', { name: t(tab.name) })} />
      </div>
    </div>
  );
}
