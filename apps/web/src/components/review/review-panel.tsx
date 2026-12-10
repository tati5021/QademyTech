'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CODE_LANGUAGES, COURSE_LEVELS, allPages, type CategoryOption, type DraftDetail } from '@qademy/shared';
import { Field, formatDate, input, primaryBtn, secondaryBtn, smallBtn, StatusBadge, dangerBtn } from '@/components/builder/ui';
import { messageOf, studioRequest } from '@/lib/studio-client';
import { TextArea, TextField } from '@/components/builder/clearable';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

/**
 * Reviewing one submitted course: try it in the player, check its details and outline, choose (or create) the
 * subcategory it goes into, then approve it (it is published into that category's folder) or send it back with notes.
 */
export function ReviewPanel({ initial, categories: initialCategories, isOwn }: { initial: DraftDetail; categories: CategoryOption[]; isOwn: boolean }) {
  const [draft, setDraft] = useState(initial);
  const [categories, setCategories] = useState(initialCategories);
  const [categoryId, setCategoryId] = useState(initial.categoryId ?? '');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<null | 'approve' | 'reject' | 'category'>(null);
  const [error, setError] = useState<string | null>(null);
  const [newCat, setNewCat] = useState<{ parentId: string; name: string } | null>(null);

  const pending = draft.status === 'IN_REVIEW';
  const sub = categories.flatMap((c) => c.children.map((s) => ({ ...s, parent: c }))).find((s) => s.id === categoryId);
  const folder = sub ? `${sub.parent.slug}/${sub.slug}/${draft.courseSlug ?? draft.slug}` : null;
  const pages = allPages(draft.content);
  const counts = {
    code: pages.filter((p) => p.kind === 'code').length,
    labs: pages.filter((p) => p.kind === 'lab').length,
    quizzes: pages.filter((p) => p.kind === 'quiz').length,
    questions: pages.reduce((n, p) => n + (p.quiz?.questions.length ?? 0), 0),
  };

  const act = async (kind: 'approve' | 'reject') => {
    setError(null);
    if (kind === 'approve' && !categoryId) return setError('Choose the subcategory the course goes into.');
    if (kind === 'reject' && note.trim().length < 10) return setError('Tell the instructor what to change (at least 10 characters).');
    if (kind === 'approve' && !window.confirm(`Publish “${draft.title}” into ${folder}? Learners will see it in the catalog straight away.`)) return;
    setBusy(kind);
    try {
      const body = kind === 'approve' ? { categoryId } : { note: note.trim() };
      setDraft(await studioRequest<DraftDetail>('POST', `/admin/review/drafts/${draft.id}/${kind}`, body));
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(null);
    }
  };

  const createCategory = async () => {
    if (!newCat || newCat.name.trim().length < 2) return;
    setBusy('category');
    setError(null);
    try {
      const all = await studioRequest<CategoryOption[]>('POST', '/admin/categories', { name: newCat.name.trim(), ...(newCat.parentId ? { parentId: newCat.parentId } : {}) });
      setCategories(all);
      const name = newCat.name.trim().toLowerCase();
      if (newCat.parentId) {
        const created = all.find((c) => c.id === newCat.parentId)?.children.find((s) => s.name.toLowerCase() === name);
        if (created) setCategoryId(created.id);
        setNewCat(null);
      } else {
        // A new top-level category needs a subcategory before a course can go into it.
        const created = all.find((c) => c.name.toLowerCase() === name);
        setNewCat(created ? { parentId: created.id, name: '' } : null);
      }
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto flex max-w-page flex-col gap-6 px-4 py-6 md:px-6 md:py-8">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin/review" className="text-body-sm text-text-secondary hover:text-primary">
          ← Review queue
        </Link>
        <h1 className="min-w-0 flex-1 font-display text-h2">{draft.title}</h1>
        <StatusBadge status={draft.status} isUpdate={draft.isUpdate} />
      </div>
      <p className="-mt-4 text-body-sm text-text-secondary">
        By {draft.author.name} ({draft.author.email}) · submitted {formatDate(draft.submittedAt)}
        {draft.isUpdate && draft.courseSlug && (
          <>
            {' '}
            · changes to the published course{' '}
            <Link className="text-primary underline" href={`/courses/${draft.courseSlug}`}>
              /courses/{draft.courseSlug}
            </Link>
          </>
        )}
      </p>

      {draft.status === 'APPROVED' && (
        <p role="status" className="rounded-lg border border-success-600/30 bg-success-50 p-4 text-body-sm">
          <b>Published</b> into <code>{draft.contentPath}</code>.{' '}
          {draft.courseSlug && (
            <Link className="text-primary underline" href={`/courses/${draft.courseSlug}`}>
              Open the course page
            </Link>
          )}
        </p>
      )}
      {draft.status === 'REJECTED' && (
        <p role="status" className="rounded-lg border border-danger-600/30 bg-danger-50 p-4 text-body-sm">
          <b>Sent back to the instructor:</b> {draft.reviewNote}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-lg border border-danger-600/30 bg-danger-50 p-3 text-body-sm text-danger-600">
          {error}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
        {/* The course as learners will get it. */}
        <section aria-label="Preview" className="flex min-h-[70vh] flex-col overflow-hidden rounded-lg border border-border">
          <div className="flex items-center gap-2 border-b border-border bg-bg-subtle px-3 py-2 text-body-sm">
            <span className="font-semibold">Preview in the course player</span>
            <span className="text-text-secondary">· every page open</span>
            <a href={`/course-preview/${draft.id}/index.html`} target="_blank" rel="noreferrer" className="ml-auto text-primary hover:underline">
              Open in a new tab ↗
            </a>
          </div>
          <iframe src={`/course-preview/${draft.id}/index.html`} title={`${draft.title}: preview`} className="w-full flex-1 border-0" allow="clipboard-write; fullscreen" />
        </section>

        <aside className="flex flex-col gap-5">
          <section className="rounded-lg border border-border p-4">
            <h2 className="font-display text-h4">Details</h2>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-body-sm">
              <dt className="text-text-secondary">Address</dt>
              <dd className="break-all">/courses/{draft.courseSlug ?? draft.slug}</dd>
              <dt className="text-text-secondary">Price</dt>
              <dd>{draft.priceMinor ? inr.format(draft.priceMinor / 100) : 'Free'}</dd>
              <dt className="text-text-secondary">Level</dt>
              <dd>{COURSE_LEVELS.find((l) => l.value === draft.level)?.label}</dd>
              <dt className="text-text-secondary">Code</dt>
              <dd>{CODE_LANGUAGES.find((l) => l.value === draft.codeLanguage)?.label}</dd>
              <dt className="text-text-secondary">Pages</dt>
              <dd>
                {pages.length} ({counts.code} code, {plural(counts.labs, 'lab')}, {plural(counts.quizzes, 'quiz', 'quizzes')} with {plural(counts.questions, 'question')})
              </dd>
              <dt className="text-text-secondary">Free preview</dt>
              <dd>{draft.previewPages ? `first ${plural(draft.previewPages, 'page')}` : 'none'}</dd>
            </dl>
            <p className="mt-3 text-body-sm font-semibold">{draft.subtitle}</p>
            <p className="mt-1 text-body-sm whitespace-pre-line text-text-secondary">{draft.description}</p>
            {draft.outcomes.length > 0 && (
              <>
                <p className="mt-3 text-label">Learners will be able to</p>
                <ul className="mt-1 list-disc pl-5 text-body-sm">
                  {draft.outcomes.map((o) => (
                    <li key={o}>{o}</li>
                  ))}
                </ul>
              </>
            )}
            {draft.requirements.length > 0 && (
              <>
                <p className="mt-3 text-label">Before you start</p>
                <ul className="mt-1 list-disc pl-5 text-body-sm">
                  {draft.requirements.map((o) => (
                    <li key={o}>{o}</li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section className="rounded-lg border border-border p-4">
            <h2 className="font-display text-h4">Outline</h2>
            <ol className="mt-2 flex max-h-72 flex-col gap-2 overflow-auto text-body-sm">
              {draft.content.modules.map((m) => (
                <li key={m.id}>
                  <span className="font-semibold">{m.title}</span>
                  <ul className="ml-3 text-text-secondary">
                    {m.lessons.map((l) => (
                      <li key={l.id}>
                        {l.title} <span className="text-caption">({l.pages.length})</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </section>

          {pending && (
            <section className="rounded-lg border-2 border-primary/30 p-4">
              <h2 className="font-display text-h4">Decision</h2>
              {isOwn ? (
                <p className="mt-2 text-body-sm text-text-secondary">This is your own course: another reviewer must review it.</p>
              ) : (
                <>
                  <div className="mt-3">
                    <Field id="r-cat" title="Category" help={draft.categoryId ? 'The instructor’s suggestion is selected. Change it if another fits better.' : undefined}>
                      <select id="r-cat" className={input} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                        <option value="">Choose a subcategory…</option>
                        {categories.map((c) => (
                          <optgroup key={c.id} label={c.name}>
                            {c.children.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </Field>
                    {folder && (
                      <p className="mt-1 text-caption text-text-secondary">
                        Folder: <code className="break-all">published/{folder}</code>
                      </p>
                    )}
                  </div>

                  {newCat ? (
                    <div className="mt-3 flex flex-col gap-2 rounded-md bg-bg-subtle p-3">
                      <label className="text-caption font-semibold" htmlFor="r-newcat-parent">
                        New category
                      </label>
                      <select id="r-newcat-parent" className={input} value={newCat.parentId} onChange={(e) => setNewCat({ ...newCat, parentId: e.target.value })}>
                        <option value="">A new top-level category</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            A subcategory of {c.name}
                          </option>
                        ))}
                      </select>
                      <TextField
                        aria-label="Name of the new category"
                        className={input}
                        placeholder={newCat.parentId ? 'e.g. SQL' : 'e.g. Databases'}
                        maxLength={60}
                        value={newCat.name}
                        onChange={(e) => setNewCat({ ...newCat, name: e.target.value })}
                      />
                      <div className="flex gap-2">
                        <button type="button" className={smallBtn} onClick={createCategory} disabled={busy !== null || newCat.name.trim().length < 2}>
                          {busy === 'category' ? 'Adding…' : 'Add'}
                        </button>
                        <button type="button" className={smallBtn} onClick={() => setNewCat(null)}>
                          Cancel
                        </button>
                      </div>
                      <p className="text-caption text-text-secondary">Its name becomes a folder name (lowercase, with dashes).</p>
                    </div>
                  ) : (
                    <button type="button" className={`${smallBtn} mt-2`} onClick={() => setNewCat({ parentId: '', name: '' })}>
                      + New category
                    </button>
                  )}

                  <button type="button" className={`${primaryBtn} mt-4 w-full`} onClick={() => act('approve')} disabled={busy !== null}>
                    {busy === 'approve' ? 'Publishing…' : 'Approve and publish'}
                  </button>

                  <div className="mt-5 border-t border-border pt-4">
                    <Field id="r-note" title="Or send it back" help="Tell the instructor what to change. They see this note in the builder.">
                      <TextArea id="r-note" className={input} rows={4} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
                    </Field>
                    <button type="button" className={`${dangerBtn} mt-2 w-full`} onClick={() => act('reject')} disabled={busy !== null}>
                      {busy === 'reject' ? 'Sending…' : 'Send back with notes'}
                    </button>
                  </div>
                </>
              )}
            </section>
          )}
          {!pending && (
            <Link href="/admin/review" className={secondaryBtn}>
              Back to the queue
            </Link>
          )}
        </aside>
      </div>
    </div>
  );
}
