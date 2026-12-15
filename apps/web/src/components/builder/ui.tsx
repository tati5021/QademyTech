/** Small shared pieces of the course builder and course review screens. */
import { formatInZone, type DraftStatus } from '@qademy/shared';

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

const STATUS: Record<DraftStatus, { label: string; cls: string }> = {
  DRAFT: { label: 'Draft', cls: 'bg-bg-muted text-text' },
  IN_REVIEW: { label: 'In review', cls: 'bg-amber-100 text-amber-900' },
  APPROVED: { label: 'Published', cls: 'bg-success-50 text-success-600' },
  REJECTED: { label: 'Changes requested', cls: 'bg-danger-50 text-danger-600' },
};

export function StatusBadge({ status, isUpdate }: { status: DraftStatus; isUpdate?: boolean }) {
  const s = STATUS[status];
  return (
    <span className={`inline-flex shrink-0 items-center rounded-sm px-2 py-0.5 text-caption font-bold ${s.cls}`}>
      {isUpdate && status !== 'APPROVED' ? `Update · ${s.label}` : s.label}
    </span>
  );
}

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
