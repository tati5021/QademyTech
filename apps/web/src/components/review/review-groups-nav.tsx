'use client';

/**
 * The chips above the review groups: each jumps to its group and opens it, plus "Expand all" and "Collapse all".
 * The groups are <details> elements with the id of their key.
 */
export function ReviewGroupsNav({ groups }: { groups: { key: string; title: string; count: number }[] }) {
  const all = () => groups.map((g) => document.getElementById(g.key)).filter((el): el is HTMLDetailsElement => el instanceof HTMLDetailsElement);
  const chip = 'rounded-full border border-border px-3 py-1 text-caption hover:border-primary hover:text-primary';
  return (
    <nav aria-label="Groups" className="mt-6 flex flex-wrap items-center gap-2">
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
          Expand all
        </button>
        <button type="button" className={chip} onClick={() => all().forEach((el) => (el.open = false))}>
          Collapse all
        </button>
      </span>
    </nav>
  );
}
