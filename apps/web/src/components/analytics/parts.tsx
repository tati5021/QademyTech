import { dated } from '@/lib/counts';
import { bucketLabel } from '@qademy/shared';
import { getT } from '@/lib/i18n';

export const cell = 'px-4 py-3';
export const num = `${cell} text-right tabular-nums whitespace-nowrap`;
export const count = (n: number, one: string) => `${n.toLocaleString('en-IN')} ${one}${n === 1 ? '' : 's'}`;

/** A table that scrolls sideways on small screens, also by keyboard. */
export async function Table({ name, heads, children, min = '48rem' }: { name: string; heads: { text: string; right?: boolean }[]; children: React.ReactNode; min?: string }) {
  const tt = await getT();
  return (
    <div className="relative mt-4 overflow-x-auto rounded-lg border border-border" tabIndex={0} role="region" aria-label={tt(name)}>
      <table className="w-full text-left text-body-sm" style={{ minWidth: min }}>
        <thead className="bg-bg-subtle text-label text-text-secondary">
          <tr>
            {heads.map((h) => (
              <th key={h.text} scope="col" className={h.right ? `${cell} text-right` : cell}>
                {tt(h.text)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Tile({ title, value, note }: { title: string; value: string; note: string }) {
  return (
    <div className="rounded-lg border border-border p-4">
      <p className="text-label text-text-secondary">{title}</p>
      <p className="mt-1 font-display text-h2 tabular-nums">{value}</p>
      <p className="mt-1 text-body-sm text-text-secondary">{note}</p>
    </div>
  );
}

/** Says that active learners before the activity table's first day are estimated (FR-ADM-008, FR-INS-018). */
export async function EstimatedNote({ before }: { before: string | null }) {
  const t = await getT();
  if (!before) return null;
  return (
    <p className="mt-3 rounded-md border border-border bg-bg-subtle p-3 text-body-sm text-text-secondary">
      {t('Qademy keeps each day’s learning from {before}. Active learners before then are estimated from each learner’s latest activity, so they may be lower than they were.', { before: dated(t, bucketLabel(before)) })}
    </p>
  );
}
