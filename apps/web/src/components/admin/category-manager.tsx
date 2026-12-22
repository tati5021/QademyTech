'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { LIMITS, type AdminCategory, type AdminCategoryRow } from '@qademy/shared';
import { TextField } from '@/components/builder/clearable';
import { iconBtn, input, label, primaryBtn, secondaryBtn, smallBtn } from '@/components/builder/ui';
import { MinusIcon, PlusIcon } from '@/components/icons';
import { messageOf, studioRequest } from '@/lib/studio-client';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What is open for typing: an existing category, or a new one at the top level (null) or under a category. */
type Open = { edit: string } | { addTo: string | null };

/**
 * The category list: each change is saved at once, and the Explore menu above follows. Each category opens and closes
 * (+ / −) to show or hide its subcategories; all are open to start with.
 */
export function CategoryManager({ initial }: { initial: AdminCategory[] }) {
  const router = useRouter();
  const [categories, setCategories] = useState(initial);
  const [open, setOpen] = useState<Open | null>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const setExpanded = (id: string, expanded: boolean) =>
    setCollapsed((before) => {
      const next = new Set(before);
      if (expanded) next.delete(id);
      else next.add(id);
      return next;
    });
  // A ref, not a disabled state: disabling the arrow just pressed would take the keyboard focus away from it.
  const busy = useRef(false);

  /** Send one change; on success the list is the server's, the form closes, and the category `reveal` opens. */
  const send = async (method: 'POST' | 'PUT' | 'PATCH', path: string, body: unknown, done: string, reveal?: string | null) => {
    if (busy.current) return;
    busy.current = true;
    setNotice(null);
    try {
      setCategories(await studioRequest<AdminCategory[]>(method, `/admin/categories${path}`, body));
      setOpen(null);
      if (reveal) setExpanded(reveal, true);
      setNotice({ text: done });
      router.refresh();
    } catch (err) {
      setNotice({ text: messageOf(err), error: true });
    } finally {
      busy.current = false;
    }
  };

  const move = (list: AdminCategoryRow[], parentId: string | null, from: number, by: 1 | -1) => {
    const to = from + by;
    if (to < 0 || to >= list.length) return;
    const ids = list.map((c) => c.id);
    [ids[from], ids[to]] = [ids[to], ids[from]];
    void send('PUT', '/order', { parentId, ids }, `“${list[from].name}” is now ${to + 1} of ${list.length}.`);
  };

  const show = (next: Open) => {
    setNotice(null);
    setOpen(next);
  };

  /** One category's line: its name and courses, the arrows and Edit; or the form to change it. */
  const row = (c: AdminCategoryRow, list: AdminCategoryRow[], i: number, parentId: string | null, subcategories = 0) => {
    if (open && 'edit' in open && open.edit === c.id) {
      return (
        <CategoryForm
          key={c.id}
          title={`Edit ${c.name}`}
          name={c.name}
          parentId={parentId}
          parents={parentId ? categories : undefined}
          submit="Save"
          onCancel={() => setOpen(null)}
          onSubmit={(name, to) => {
            const moved = parentId && to !== parentId ? categories.find((p) => p.id === to)?.name : null;
            void send('PATCH', `/${c.id}`, { name, ...(moved ? { parentId: to } : {}) }, moved ? `“${name}” is now under ${moved}.` : `Saved “${name}”.`, moved ? to : null);
          }}
        />
      );
    }
    const Heading = parentId ? 'h3' : 'h2';
    const expanded = !collapsed.has(c.id);
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="flex shrink-0">
          {!parentId && (
            <button
              type="button"
              className={iconBtn}
              aria-expanded={expanded}
              aria-controls={`category-${c.id}`}
              aria-label={`${expanded ? 'Collapse' : 'Expand'} ${c.name}`}
              title={expanded ? 'Collapse category' : 'Expand category'}
              onClick={() => setExpanded(c.id, !expanded)}
            >
              {expanded ? <MinusIcon size={15} /> : <PlusIcon size={15} />}
            </button>
          )}
          {([-1, 1] as const).map((by) => {
            const end = by < 0 ? i === 0 : i === list.length - 1;
            return (
              <button
                key={by}
                type="button"
                className={`${iconBtn} ${end ? 'cursor-not-allowed opacity-40' : ''}`}
                aria-disabled={end}
                aria-label={`Move ${c.name} ${by < 0 ? 'up' : 'down'}`}
                title={by < 0 ? 'Move up' : 'Move down'}
                onClick={() => move(list, parentId, i, by)}
              >
                {by < 0 ? '↑' : '↓'}
              </button>
            );
          })}
        </span>
        <span className="min-w-0 flex-1 basis-32">
          <Heading className={`break-words ${parentId ? 'text-body font-semibold' : 'font-display text-h4'}`}>{c.name}</Heading>
          <span className="block text-caption break-all text-text-secondary">
            {c.published > 0 ? (
              <Link href={`/courses?category=${c.slug}`} className="hover:text-primary hover:underline">
                {plural(c.published, 'published course')}
              </Link>
            ) : (
              parentId && 'No published courses'
            )}
            {c.courses > c.published && ` · ${c.courses - c.published} unpublished`}
            {(parentId || c.published > 0) && ' · '}
            address: {c.slug}
            {!parentId && !expanded && ` · ${plural(subcategories, 'subcategory', 'subcategories')}`}
          </span>
        </span>
        <button type="button" className={smallBtn} aria-label={`Edit ${c.name}`} onClick={() => show({ edit: c.id })}>
          Edit
        </button>
      </div>
    );
  };

  const adding = (parentId: string | null) => !!open && 'addTo' in open && open.addTo === parentId;
  const addForm = (parent: AdminCategory | null) => (
    <CategoryForm
      title={parent ? `New subcategory of ${parent.name}` : 'New category'}
      name=""
      parentId={parent?.id ?? null}
      submit="Add"
      onCancel={() => setOpen(null)}
      onSubmit={(name) => void send('POST', '', { name, ...(parent ? { parentId: parent.id } : {}) }, `Added “${name}”${parent ? ` to ${parent.name}` : ''}.`)}
    />
  );

  return (
    <div className="mt-6 max-w-3xl">
      {/* Always there, so screen readers hear each result; kept below the site header, so it is seen wherever the list is scrolled to. */}
      <p role={notice?.error ? 'alert' : 'status'} className={`sticky top-16 z-10 min-h-10 bg-bg py-2 text-body-sm md:top-18 ${notice?.error ? 'text-danger-600' : 'text-success-600'}`}>
        {notice?.text}
      </p>
      {categories.length === 0 && <p className="mt-2 text-body text-text-secondary">There are no categories yet.</p>}
      {categories.length > 1 && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={smallBtn} onClick={() => setCollapsed(new Set())}>
            <PlusIcon size={14} aria-hidden /> Expand all
          </button>
          <button type="button" className={smallBtn} onClick={() => setCollapsed(new Set(categories.map((c) => c.id)))}>
            <MinusIcon size={14} aria-hidden /> Collapse all
          </button>
        </div>
      )}
      <ol className="mt-2 flex flex-col gap-4" aria-label="Categories">
        {categories.map((c, i) => (
          <li key={c.id} className="rounded-lg border border-border p-3 sm:p-4">
            {row(c, categories, i, null, c.children.length)}
            {/* Hidden, not removed, so what is being typed in it is kept. */}
            <div id={`category-${c.id}`} hidden={collapsed.has(c.id)}>
              {c.children.length > 0 && (
                <ol className="mt-3 divide-y divide-border border-t border-border sm:ml-8" aria-label={`Subcategories of ${c.name}`}>
                  {c.children.map((s, k) => (
                    <li key={s.id} className="py-2">
                      {row(s, c.children, k, c.id)}
                    </li>
                  ))}
                </ol>
              )}
              <div className="mt-3 sm:ml-8">
                {adding(c.id) ? (
                  addForm(c)
                ) : (
                  <button type="button" className={smallBtn} aria-label={`Add a subcategory to ${c.name}`} onClick={() => show({ addTo: c.id })}>
                    + Subcategory
                  </button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-4">
        {adding(null) ? (
          addForm(null)
        ) : (
          <button type="button" className={secondaryBtn} onClick={() => show({ addTo: null })}>
            + Category
          </button>
        )}
      </div>
    </div>
  );
}

/** Name a category, and with `parents`, choose the category a subcategory is under. */
function CategoryForm({
  title,
  name: initialName,
  parentId,
  parents,
  submit,
  onSubmit,
  onCancel,
}: {
  title: string;
  name: string;
  parentId: string | null;
  parents?: AdminCategory[];
  submit: string;
  onSubmit: (name: string, parentId: string | null) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [parent, setParent] = useState(parentId);
  return (
    <form
      aria-label={title}
      className="flex flex-col gap-3 rounded-md bg-bg-subtle p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim().length >= 2) onSubmit(name.trim(), parent);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel();
      }}
    >
      <div>
        <label htmlFor="category-name" className={label}>
          {title}
        </label>
        <TextField id="category-name" autoFocus className={`${input} mt-1.5`} maxLength={LIMITS.categoryName} value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      {parents && parents.length > 1 && (
        <div>
          <label htmlFor="category-parent" className={label}>
            Under
          </label>
          <select id="category-parent" className={`${input} mt-1.5`} value={parent ?? ''} onChange={(e) => setParent(e.target.value)}>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primaryBtn} disabled={name.trim().length < 2}>
          {submit}
        </button>
        <button type="button" className={secondaryBtn} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
