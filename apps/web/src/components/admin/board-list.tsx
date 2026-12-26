'use client';

import Link from 'next/link';
import { secondaryBtn, smallBtn } from '@/components/builder/ui';
import { card, DeleteButton } from './parts';

interface Item {
  id: string;
  slug: string;
  title: string;
  published: boolean;
}

/** The list around useBoard: each item with Edit and Delete, or its form in its place, and a button to add one. */
export function BoardList<I extends Item>({ items, name, at, facts, open, notice, onShow, onDelete, form }: { items: I[]; name: string; at: string; facts: (i: I) => string; open: string | null; notice: { text: string; error?: boolean } | null; onShow: (id: string | null) => void; onDelete: (i: I) => void; form: (i: I | null) => React.ReactNode }) {
  return (
    <div className="max-w-3xl">
      {/* Always there, so screen readers hear each result; kept in view below the site header. */}
      <p role={notice?.error ? 'alert' : 'status'} className={`sticky top-16 z-10 mt-4 min-h-10 bg-bg py-2 text-body-sm md:top-18 ${notice?.error ? 'text-danger-600' : 'text-success-600'}`}>
        {notice?.text}
      </p>
      {items.length === 0 && open !== 'new' && <p className="text-body text-text-secondary">There are none yet.</p>}
      <ul className="flex flex-col gap-3">
        {items.map((i) => (
          <li key={i.id} className={card}>
            {open === i.id ? (
              form(i)
            ) : (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                <div className="min-w-0 flex-1 basis-48">
                  <h2 className="font-semibold break-words">{i.title}</h2>
                  <p className="text-caption break-words text-text-secondary">
                    {i.published ? 'Published' : 'Not published'} · {facts(i)} ·{' '}
                    <Link href={`${at}/${i.slug}`} className="text-primary underline underline-offset-2">
                      {i.published ? '' : 'Preview '}
                      {at}/{i.slug}
                    </Link>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={smallBtn} aria-label={`Edit ${i.title}`} onClick={() => onShow(i.id)}>
                    Edit
                  </button>
                  <DeleteButton name={i.title} onDelete={() => onDelete(i)} />
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-3">
        {open === 'new' ? (
          <div className={card}>{form(null)}</div>
        ) : (
          <button type="button" className={secondaryBtn} onClick={() => onShow('new')}>
            + {name}
          </button>
        )}
      </div>
    </div>
  );
}
