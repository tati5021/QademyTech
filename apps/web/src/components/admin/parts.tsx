'use client';

import { useId, useState } from 'react';
import type { CourseList, PickedCourse } from '@qademy/shared';
import { iconBtn, input, label, primaryBtn, secondaryBtn, smallBtn } from '@/components/builder/ui';
import { messageOf, studioRequest } from '@/lib/studio-client';

/** Pieces the admin screens that edit lists share: Site content and Learning paths. */

export const card = 'rounded-lg border border-border p-4';
export const swap = <T,>(list: T[], i: number, by: number) => {
  const next = [...list];
  [next[i], next[i + by]] = [next[i + by], next[i]];
  return next;
};

export function Arrows({ name, index, count, onMove }: { name: string; index: number; count: number; onMove: (by: 1 | -1) => void }) {
  return (
    <span className="flex shrink-0">
      {([-1, 1] as const).map((by) => {
        const end = by < 0 ? index === 0 : index === count - 1;
        return (
          <button
            key={by}
            type="button"
            className={`${iconBtn} ${end ? 'cursor-not-allowed opacity-40' : ''}`}
            aria-disabled={end}
            aria-label={`Move ${name} ${by < 0 ? 'up' : 'down'}`}
            title={by < 0 ? 'Move up' : 'Move down'}
            onClick={() => !end && onMove(by)}
          >
            {by < 0 ? '↑' : '↓'}
          </button>
        );
      })}
    </span>
  );
}

/** Asks once more, in place, before deleting. */
export function DeleteButton({ name, onDelete }: { name: string; onDelete: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className={smallBtn} aria-label={`Delete ${name}`} onClick={() => setAsking(true)}>
        Delete
      </button>
    );
  }
  return (
    <>
      <button
        type="button"
        autoFocus
        className={`${smallBtn} text-danger-600`}
        aria-label={`Yes, delete ${name}`}
        onClick={() => {
          setAsking(false);
          onDelete();
        }}
      >
        Yes, delete
      </button>
      <button type="button" className={smallBtn} aria-label={`Keep ${name}`} onClick={() => setAsking(false)}>
        Keep
      </button>
    </>
  );
}

export function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex items-center gap-2 text-body-sm">
      <input type="checkbox" className="size-4 accent-primary" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}

export const FormButtons = ({ onCancel }: { onCancel: () => void }) => (
  <div className="flex flex-wrap gap-2">
    <button type="submit" className={primaryBtn}>
      Save
    </button>
    <button type="button" className={secondaryBtn} onClick={onCancel}>
      Cancel
    </button>
  </div>
);

/** Chosen courses in order, and a search of the catalog to add more. */
export function CoursePicker({ name, value, onChange, max }: { name: string; value: PickedCourse[]; onChange: (v: PickedCourse[]) => void; max: number }) {
  const id = useId();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<PickedCourse[] | null>(null);
  const [message, setMessage] = useState('');

  const search = async () => {
    try {
      const list = await studioRequest<CourseList>('GET', `/catalog/courses${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`);
      setFound(list.courses.slice(0, 8).map((c) => ({ slug: c.slug, title: c.title, instructor: c.instructor, published: true })));
      setMessage(list.total === 0 ? 'No published courses match.' : list.total > 8 ? `The first 8 of ${list.total} courses.` : '');
    } catch (err) {
      setFound(null);
      setMessage(messageOf(err));
    }
  };
  const chosen = new Set(value.map((c) => c.slug));

  return (
    <div role="group" aria-label={name}>
      {value.length === 0 ? (
        <p className="text-body-sm text-text-secondary">No courses chosen.</p>
      ) : (
        <ol className="divide-y divide-border" aria-label={`${name}: chosen`}>
          {value.map((c, i) => (
            <li key={c.slug} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
              <Arrows name={c.title} index={i} count={value.length} onMove={(by) => onChange(swap(value, i, by))} />
              <span className="min-w-0 flex-1 basis-40 text-body-sm break-words">
                <span className="font-semibold">{c.title}</span> <span className="text-text-secondary">{c.instructor}</span>
                {!c.published && <span className="block text-caption text-text-secondary">Unpublished, so learners can’t open it</span>}
              </span>
              <button type="button" className={smallBtn} aria-label={`Remove ${c.title}`} onClick={() => onChange(value.filter((x) => x.slug !== c.slug))}>
                Remove
              </button>
            </li>
          ))}
        </ol>
      )}
      {value.length < max ? (
        <>
          <label htmlFor={`${id}-q`} className={`${label} mt-4`}>
            Find a course to add
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id={`${id}-q`}
              type="search"
              className={input}
              maxLength={100}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                // It may be inside a form, which Enter would save.
                if (e.key !== 'Enter') return;
                e.preventDefault();
                void search();
              }}
            />
            <button type="button" className={secondaryBtn} onClick={() => void search()}>
              Find
            </button>
          </div>
          <p role="status" className="mt-1 text-caption text-text-secondary">
            {message}
          </p>
          {found && found.length > 0 && (
            <ul className="divide-y divide-border" aria-label="Courses found">
              {found.map((c) => (
                <li key={c.slug} className="flex items-center gap-3 py-2 text-body-sm">
                  <span className="min-w-0 flex-1 break-words">
                    <span className="font-semibold">{c.title}</span> <span className="text-text-secondary">{c.instructor}</span>
                  </span>
                  {chosen.has(c.slug) ? (
                    <span className="text-text-secondary">Chosen</span>
                  ) : (
                    <button type="button" className={smallBtn} aria-label={`Add ${c.title}`} onClick={() => onChange([...value, c])}>
                      Add
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <p className="mt-3 text-caption text-text-secondary">That is the most there can be. Remove one to add another.</p>
      )}
    </div>
  );
}
