/** Small shared pieces of the course builder and course review screens. */
import { formatInZone } from '@qademy/shared';

// Not a 'use client' file: pages on the server use these classes and formatDate too.
export { StatusBadge } from './status-badge';

export const input =
  'w-full rounded-md border border-border-strong bg-bg px-3 py-2 text-body-sm text-text placeholder:text-text-secondary hover:border-text-secondary focus:border-focus focus:outline-2 focus:outline-focus disabled:bg-bg-subtle disabled:text-text-secondary';
export const mono = `${input} font-mono text-[13px] leading-5`;
export const label = 'block text-label text-text';
export const hint = 'mt-1 text-caption text-text-secondary';

const btn = 'inline-flex items-center justify-center gap-1.5 rounded-md text-body-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50';
export const primaryBtn = `${btn} h-10 bg-primary px-4 text-on-primary hover:bg-primary-hover`;
export const secondaryBtn = `${btn} h-10 border border-border-strong bg-bg px-4 text-text hover:bg-bg-muted`;
export const dangerBtn = `${btn} h-10 border border-danger-600/40 bg-bg px-4 text-danger-600 hover:bg-danger-50`;
export const smallBtn = `${btn} h-8 border border-border bg-bg px-2.5 text-text hover:bg-bg-muted`;
export const iconBtn = `${btn} size-7 text-text-secondary hover:bg-bg-muted hover:text-text`;

export function Field({ id, title, help, children }: { id: string; title: string; help?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className={label}>
        {title}
      </label>
      <div className="mt-1.5">{children}</div>
      {help && <p className={hint}>{help}</p>}
    </div>
  );
}

/** "15 Dec 2026, 6:07 pm" in the given time zone (FR-ACC-007: the person's, from useTimeZone or getTimeZone). */
export const formatDate = (iso: string | null, timeZone: string) => formatInZone(iso, 'dateTime', timeZone);
