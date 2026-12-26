'use client';

import type { ReactNode } from 'react';
import { MinusIcon, PlusIcon } from './icons';
import { useT } from '@/components/language';

/**
 * Pages split into groups that open and close (My courses, Course review). Each group is a <details> element with
 * its key as id: "+" opens it, "−" closes it, from the mouse or the keyboard.
 */
export function CollapsibleGroup({ id, title, count, open, children }: { id: string; title: string; count: number; open: boolean; children: ReactNode }) {
  return (
    <details id={id} open={open} className="group mt-8 scroll-mt-24">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-md py-1 hover:text-primary [&::-webkit-details-marker]:hidden">
        <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-md border border-border-strong" aria-hidden>
          <PlusIcon size={16} className="group-open:hidden" />
          <MinusIcon size={16} className="hidden group-open:block" />
        </span>
        <h2 className="font-display text-h3">
          {title} ({count})
        </h2>
      </summary>
      {children}
    </details>
  );
}

/** The chips above the groups: each jumps to its group and opens it, plus "Expand all" and "Collapse all". */
export function GroupsNav({ groups }: { groups: { key: string; title: string; count: number }[] }) {
  const t = useT();
  const all = () => groups.map((g) => document.getElementById(g.key)).filter((el): el is HTMLDetailsElement => el instanceof HTMLDetailsElement);
  const chip = 'inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-caption hover:border-primary hover:text-primary';
  return (
    <nav aria-label={t('Groups')} className="mt-6 flex flex-wrap items-center gap-2">
      {groups.map((g) => (
        <a
          key={g.key}
          href={`#${g.key}`}
          className={chip}
          onClick={() => {
            const el = document.getElementById(g.key);
            if (el instanceof HTMLDetailsElement) el.open = true;
          }}
        >
          {g.title} ({g.count})
        </a>
      ))}
      <span className="ml-auto flex gap-2">
        <button type="button" className={chip} onClick={() => all().forEach((el) => (el.open = true))}>
          <PlusIcon size={14} aria-hidden />{' '}{t('Expand all')}
        </button>
        <button type="button" className={chip} onClick={() => all().forEach((el) => (el.open = false))}>
          <MinusIcon size={14} aria-hidden />{' '}{t('Collapse all')}
        </button>
      </span>
    </nav>
  );
}
