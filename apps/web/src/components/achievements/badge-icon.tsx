import type { BadgeMetric } from '@qademy/shared';

const PATHS: Record<BadgeMetric, string> = {
  pages: 'M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5Zm0 0v13',
  longestStreak: 'M12 3c.5 3.5 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2 1-3.5 2-4.5.3 1.5 1 2.5 2 3 .2-3.5-.5-6.5 1.5-9.5Z',
  tests: 'M9 4h6v3H9zM9 5.5H6V20h12V5.5h-3M9 13.5l2 2 4-4.5',
  perfect: 'm12 3.5 2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 16.8l-5.3 2.9 1.1-5.9L3.5 9.7l5.9-.8Z',
  courses: 'm2.5 9.5 9.5-4.5 9.5 4.5L12 14ZM6.5 11.5V16c1.5 1.5 3.5 2 5.5 2s4-.5 5.5-2v-4.5M21.5 9.5V15',
  answers: 'M4 5h16v11h-8l-4.5 4v-4H4ZM8.5 10.5l2.5 2.5 4.5-4.5',
};

/** A badge's round picture: filled once earned. Decorative: the words beside it say the same. */
export function BadgeIcon({ metric, earned }: { metric: BadgeMetric; earned: boolean }) {
  return (
    <span aria-hidden="true" className={`grid size-12 shrink-0 place-items-center rounded-full ${earned ? 'bg-primary text-on-primary' : 'border-2 border-dashed border-border-strong text-text-secondary'}`}>
      <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d={PATHS[metric]} />
      </svg>
    </span>
  );
}
