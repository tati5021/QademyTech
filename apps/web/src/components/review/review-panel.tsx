'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { translationLanguages, CODE_LANGUAGES, COURSE_LEVELS, allPages, checklistProblem, freePageIds, isVideoAddress, languageList, pageCountProblem, previewSummary, rejectionProblem, slugify, uploadedVideoId, type CategoryOption, type DraftDetail, type ReviewChecklist } from '@qademy/shared';
import { useTimeZone } from '@/components/time-zone';
import { Field, formatDate, input, primaryBtn, secondaryBtn, smallBtn, StatusBadge, dangerBtn } from '@/components/builder/ui';
import { messageOf, studioRequest } from '@/lib/studio-client';
import { TextArea, TextField } from '@/components/builder/clearable';
import { CourseImage } from '@/components/catalog/course-image';
import { VideoView } from '@/components/video/video-view';
import { ChecklistResult, QualityChecklist } from './quality-checklist';

/** Choices in the category list that aren't subcategories (yet). */
const PROPOSED = '__proposed__';
const NEW_SUB = '__new__';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

/**
 * Reviewing one submitted course: try it in the player, check its details and outline, go through the quality
 * checklist (kept as the reviewer goes), choose (or create) the subcategory it goes into, then approve it (it is
 * published into that category's folder) or send it back with what to change.
 */
export function ReviewPanel({ initial, categories: initialCategories, isOwn }: { initial: DraftDetail; categories: CategoryOption[]; isOwn: boolean }) {
  const [draft, setDraft] = useState(initial);
  const timeZone = useTimeZone();
  const [categories, setCategories] = useState(initialCategories);
  // The subcategory the instructor proposed, if it doesn't exist yet: offered in the list and created on approval.
  const proposedIn = (all: CategoryOption[]) => {
    const name = initial.newCategoryName?.trim();
    if (!name) return null;
    // A new top-level category the instructor named (e.g. "AI"), unless one by that name exists by now.
    const topName = initial.newCategoryParentId ? null : initial.newCategoryParentName?.trim() || null;
    const existingTop = topName ? all.find((c) => c.slug === slugify(topName) || c.name.toLowerCase() === topName.toLowerCase()) : undefined;
    if (topName && !existingTop) {
      return { name, parent: { id: '', name: topName, slug: slugify(topName) }, parentIsNew: true, existingId: null };
    }
    const parent = existingTop ?? all.find((c) => c.id === initial.newCategoryParentId) ?? (all.length === 1 ? all[0] : undefined);
    const match = (parent ? [parent] : all).flatMap((c) => c.children).find((s) => s.slug === slugify(name) || s.name.toLowerCase() === name.toLowerCase());
    return { name, parent: parent ?? null, parentIsNew: false, existingId: match?.id ?? null };
  };
  const initialProposal = proposedIn(initialCategories);
  const [categoryId, setCategoryId] = useState(initial.categoryId ?? initialProposal?.existingId ?? (initialProposal?.parent ? PROPOSED : ''));
  const [note, setNote] = useState('');
  const [checklist, setChecklist] = useState<ReviewChecklist>(initial.reviewChecklist);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | 'approve' | 'reject' | 'category'>(null);
  const [error, setError] = useState<string | null>(null);
  const [newCat, setNewCat] = useState<{ parentId: string; name: string } | null>(null);

  const proposal = proposedIn(categories);
  const pending = draft.status === 'IN_REVIEW';

  // Opening a submitted course starts its review: it moves to "Review under progress" with this reviewer's name.
  useEffect(() => {
    if (initial.status !== 'IN_REVIEW' || isOwn || initial.reviewStartedAt) return;
    studioRequest<{ reviewer: string | null; reviewStartedAt: string | null }>('POST', `/admin/review/drafts/${initial.id}/start`)
      .then((r) => setDraft((d) => ({ ...d, reviewer: r.reviewer ? { name: r.reviewer } : null, reviewStartedAt: r.reviewStartedAt })))
      .catch(() => undefined);
  }, [initial.id, initial.status, initial.reviewStartedAt, isOwn]);
  const sub = categories.flatMap((c) => c.children.map((s) => ({ ...s, parent: c }))).find((s) => s.id === categoryId);
  // A published course that stays in its subcategory keeps its folder (even one named before the builder existed).
  const stays = sub && !!draft.contentPath && draft.courseCategoryId === sub.id;
  const folder = sub
    ? stays
      ? draft.contentPath
      : `${sub.parent.slug}/${sub.slug}/${draft.courseSlug ?? draft.slug}`
    : categoryId === PROPOSED && proposal?.parent
      ? `${proposal.parent.slug}/${slugify(proposal.name)}/${draft.courseSlug ?? draft.slug}`
      : null;

  // The checklist is saved shortly after each change, one request at a time, so a review can go on later.
  const unsaved = useRef<ReviewChecklist | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saving = useRef<Promise<void>>(Promise.resolve());
  const saveNow = useRef(() => Promise.resolve());
  useEffect(() => {
    saveNow.current = () => {
      clearTimeout(timer.current);
      saving.current = saving.current.then(async () => {
        const next = unsaved.current;
        if (!next) return;
        unsaved.current = null;
        try {
          await studioRequest('PUT', `/admin/review/drafts/${initial.id}/checklist`, { checklist: next, submittedAt: initial.submittedAt });
          setSaveError(null);
        } catch (err) {
          setSaveError(messageOf(err));
        }
      });
      return saving.current;
    };
    const save = saveNow.current;
    return () => void save();
  }, [initial.id, initial.submittedAt]);
  // The browser's Back button may show this page as it was first opened: read where the review is now.
  const touched = useRef(false);
  useEffect(() => {
    if (initial.status !== 'IN_REVIEW' || isOwn) return;
    let gone = false;
    studioRequest<DraftDetail>('GET', `/studio/drafts/${initial.id}`)
      .then((now) => {
        if (gone || touched.current || (now.status === 'IN_REVIEW' && now.submittedAt !== initial.submittedAt)) return;
        // This reviewer's start (above) may still have been on its way.
        setDraft((d) => ({ ...now, reviewer: now.reviewer ?? d.reviewer, reviewStartedAt: now.reviewStartedAt ?? d.reviewStartedAt }));
        setChecklist(now.reviewChecklist);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [initial.id, initial.status, initial.submittedAt, isOwn]);
  const check = (next: ReviewChecklist) => {
    touched.current = true;
    setChecklist(next);
    setError(null);
    unsaved.current = next;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void saveNow.current(), 500);
  };

  const choose = (value: string) => {
    if (value !== NEW_SUB) return setCategoryId(value);
    // "New subcategory…" opens the form below, with the instructor's proposal filled in when there is one.
    setNewCat(
      proposal?.parentIsNew && proposal.parent
        ? { parentId: '', name: proposal.parent.name }
        : { parentId: proposal?.parent?.id ?? categories[0]?.id ?? '', name: proposal && !proposal.existingId ? proposal.name : '' },
    );
  };
  const pages = allPages(draft.content);
  const free = new Set(freePageIds(draft.content, draft.previewPages));
  // Published only with at least one page, the same minimum as for submitting (the server checks it too).
  const tooSmall = pageCountProblem(draft.content);
  const notReady = tooSmall ? null : checklistProblem(draft.content, checklist);
  const counts = {
    code: pages.filter((p) => p.kind === 'code').length,
    labs: pages.filter((p) => p.kind === 'lab' || p.kind === 'project').length,
    quizzes: pages.filter((p) => p.kind === 'quiz').length,
    questions: pages.reduce((n, p) => n + (p.quiz?.questions.length ?? 0), 0),
    assignments: pages.filter((p) => p.kind === 'assignment').length,
  };

  const act = async (kind: 'approve' | 'reject') => {
    setError(null);
    touched.current = true;
    if (kind === 'approve' && !categoryId) return setError('Choose the subcategory the course goes into.');
    const noReason = kind === 'reject' ? rejectionProblem(draft.content, checklist, note) : null;
    if (noReason) return setError(noReason);
    const creating = kind === 'approve' && categoryId === PROPOSED && proposal?.parent ? proposal : null;
    const ask = creating
      ? `Add the subcategory “${creating.name}” under ${creating.parentIsNew ? `a new top-level category “${creating.parent!.name}”` : creating.parent!.name}, and publish “${draft.title}” into ${folder}? Learners will see it in the catalog straight away.`
      : `Publish “${draft.title}” into ${folder}? Learners will see it in the catalog straight away.`;
    if (kind === 'approve' && !window.confirm(ask)) return;
    setBusy(kind);
    try {
      await saveNow.current();
      let target = categoryId;
      if (creating) {
        let parentId = creating.parent!.id;
        if (creating.parentIsNew) {
          const tops = await studioRequest<CategoryOption[]>('POST', '/admin/categories', { name: creating.parent!.name });
          setCategories(tops);
          parentId = tops.find((c) => c.slug === creating.parent!.slug)?.id ?? '';
          if (!parentId) throw new Error('The new top-level category could not be found. Reload the page and try again.');
        }
        const all = await studioRequest<CategoryOption[]>('POST', '/admin/categories', { name: creating.name, parentId });
        setCategories(all);
        target = all.find((c) => c.id === parentId)?.children.find((s) => s.slug === slugify(creating.name))?.id ?? '';
        if (!target) throw new Error('The new subcategory could not be found. Reload the page and try again.');
        setCategoryId(target);
      }
      const body = { checklist, submittedAt: draft.submittedAt ?? undefined, ...(kind === 'approve' ? { categoryId: target } : { note: note.trim() }) };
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
        By {draft.author.name} ({draft.author.email}) {draft.submittedAt ? `· submitted ${formatDate(draft.submittedAt, timeZone)}` : `· edited directly by a reviewer, published ${formatDate(draft.reviewedAt, timeZone)}`}
        {draft.isUpdate && draft.courseSlug && !draft.courseUnpublished && (
          <>
            {' '}
            · changes to the published course{' '}
            <Link className="text-primary underline" href={`/courses/${draft.courseSlug}`}>
              /courses/{draft.courseSlug}
            </Link>
          </>
        )}
        {draft.isUpdate && draft.courseSlug && (
          <>
            {' '}
            ·{' '}
            <Link className="text-primary underline" href={`/admin/courses/${encodeURIComponent(draft.courseSlug)}/versions?to=${encodeURIComponent(draft.id)}`}>
              What this change changes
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
      {draft.courseUnpublished && draft.status === 'IN_REVIEW' && (
        <div role="status" className="rounded-lg border border-amber-400/50 bg-amber-50 p-4 text-body-sm">
          <p>
            <b>This course is unpublished.</b> It was sent back to {draft.author.name} to check, and they have resubmitted it. Approving
            it puts the course back in the catalog; sending it back keeps it unpublished.
          </p>
          {draft.reviewNote && <p className="mt-1 text-text-secondary">Reason it was sent back: “{draft.reviewNote}”</p>}
        </div>
      )}
      {pending && draft.courseChangedAt && (
        <p role="status" className="rounded-lg border border-amber-400/50 bg-amber-50 p-4 text-body-sm">
          <b>The published course changed on {formatDate(draft.courseChangedAt, timeZone)}, after {draft.author.name} started this change.</b> Approving
          it replaces that version, so check that nothing is lost, or send it back.
        </p>
      )}
      {draft.status === 'REJECTED' && (
        <p role="status" className="rounded-lg border border-danger-600/30 bg-danger-50 p-4 text-body-sm whitespace-pre-line">
          <b>Sent back to the instructor:</b> {draft.reviewNote}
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
              <dt className="text-text-secondary">Language</dt>
              <dd>{languageList([draft.language ?? 'en'])}</dd>
              <dt className="text-text-secondary">Code</dt>
              <dd>{CODE_LANGUAGES.find((l) => l.value === draft.codeLanguage)?.label}</dd>
              <dt className="text-text-secondary">Pages</dt>
              <dd>
                {pages.length} ({counts.code} code, {plural(counts.labs, 'lab')}, {plural(counts.quizzes, 'quiz', 'quizzes')} with {plural(counts.questions, 'question')}, {plural(counts.assignments, 'assignment')})
              </dd>
              <dt className="text-text-secondary">Free preview</dt>
              <dd>
                {previewSummary(draft.content, draft.previewPages)}
                {pages.some((p) => p.preview !== undefined) && (
                  <ul className="list-disc pl-4 text-caption text-text-secondary" aria-label="Free preview pages">
                    {pages
                      .filter((p) => free.has(p.id))
                      .map((p) => (
                        <li key={p.id}>{p.title}</li>
                      ))}
                  </ul>
                )}
              </dd>
            </dl>
            <p className="mt-3 text-label">Thumbnail</p>
            <div className="mt-1 aspect-video overflow-hidden rounded-md border border-border">
              <CourseImage thumbnailUrl={draft.thumbnailUrl} subcategory={sub?.slug} />
            </div>
            {!draft.thumbnailUrl && <p className="mt-1 text-caption text-text-secondary">None uploaded: the course gets this drawn picture.</p>}
            {draft.promoVideoUrl && isVideoAddress(draft.promoVideoUrl) && (
              <>
                <p className="mt-3 text-label">Promo video</p>
                <div className="mt-1 overflow-hidden rounded-md">
                  <VideoView url={draft.promoVideoUrl} addressPath={`/studio/drafts/${encodeURIComponent(draft.id)}/videos/${uploadedVideoId(draft.promoVideoUrl)}/address`} captions={draft.promoCaptions} captionsPath={`/course-preview/${encodeURIComponent(draft.id)}/subtitles`} title={`Promo video: ${draft.title}`} />
                </div>
                {!!draft.promoCaptions?.length && <p className="mt-1 text-caption text-text-secondary">Subtitles: {draft.promoCaptions.map((c) => c.label || c.lang).join(', ')}</p>}
              </>
            )}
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
            {translationLanguages(draft.language ?? 'en').map(({ code, name }) => {
              const own = draft.translations?.[code];
              if (!own) return null;
              return (
                <div key={code} className="mt-3 border-t border-border pt-3" lang={code}>
                  <p className="text-label" lang="en">Details in {name}</p>
                  <p className="mt-1 text-body-sm font-semibold">{own.title}</p>
                  <p className="text-body-sm">{own.subtitle}</p>
                  <p className="mt-1 text-body-sm whitespace-pre-line text-text-secondary">{own.description}</p>
                  {[own.outcomes, own.requirements].map(
                    (list, i) =>
                      list.length > 0 && (
                        <ul key={i} className="mt-1 list-disc pl-5 text-body-sm">
                          {list.map((o) => (
                            <li key={o}>{o}</li>
                          ))}
                        </ul>
                      ),
                  )}
                </div>
              );
            })}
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

          {!pending && <ChecklistResult content={draft.content} value={draft.reviewChecklist} />}
          {pending && (
            <section className="rounded-lg border-2 border-primary/30 p-4">
              <h2 className="font-display text-h4">Decision</h2>
              {draft.reviewStartedAt && draft.reviewer && (
                <p className="mt-1 text-caption text-text-secondary">
                  Under review by {draft.reviewer.name} since {formatDate(draft.reviewStartedAt, timeZone)}
                </p>
              )}
              {isOwn ? (
                <p className="mt-2 text-body-sm text-text-secondary">This is your own course: another reviewer must review it.</p>
              ) : (
                <>
                  <div className="mt-3">
                    <QualityChecklist content={draft.content} value={checklist} onChange={check} disabled={busy !== null} />
                    {saveError && (
                      <p role="alert" className="mt-2 text-body-sm text-danger-600">
                        The checklist isn’t saved: {saveError}
                      </p>
                    )}
                  </div>
                  <div className="mt-5">
                    <Field
                      id="r-cat"
                      title="Category"
                      help={
                        draft.categoryId
                          ? 'The instructor’s suggestion is selected. Change it if another fits better.'
                          : proposal && !proposal.existingId
                            ? proposal.parent
                              ? `The instructor proposes a new subcategory, “${proposal.name}”: approving adds it. Choose another if one fits better.`
                              : `The instructor proposes a new subcategory, “${proposal.name}”: choose “+ New subcategory…” to add it.`
                            : undefined
                      }
                    >
                      <select id="r-cat" className={input} value={categoryId} onChange={(e) => choose(e.target.value)}>
                        <option value="">Choose a subcategory…</option>
                        {proposal && !proposal.existingId && proposal.parent && (
                          <optgroup label="Proposed by the instructor">
                            <option value={PROPOSED}>
                              {proposal.name} (new, under {proposal.parent.name}
                              {proposal.parentIsNew ? ', also new' : ''})
                            </option>
                          </optgroup>
                        )}
                        {categories.map((c) => (
                          <optgroup key={c.id} label={c.name}>
                            {c.children.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                        <option value={NEW_SUB}>+ New subcategory…</option>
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

                  {tooSmall && (
                    <p role="alert" className="mt-4 rounded-md border border-amber-400 bg-amber-50 p-2 text-body-sm text-amber-900">
                      {tooSmall} Send it back so the instructor can add one.
                    </p>
                  )}
                  {notReady && (
                    <p id="r-not-ready" className="mt-4 text-body-sm text-text-secondary">
                      {notReady}
                    </p>
                  )}
                  {error && (
                    <p role="alert" className="mt-4 rounded-md border border-danger-600/30 bg-danger-50 p-2 text-body-sm text-danger-600">
                      {error}
                    </p>
                  )}
                  <button
                    type="button"
                    className={`${primaryBtn} mt-4 w-full`}
                    onClick={() => act('approve')}
                    disabled={busy !== null || !!tooSmall || !!notReady}
                    aria-describedby={notReady ? 'r-not-ready' : undefined}
                  >
                    {busy === 'approve' ? 'Publishing…' : draft.courseUnpublished ? 'Approve and publish again' : 'Approve and publish'}
                  </button>

                  <div className="mt-5 border-t border-border pt-4">
                    <Field id="r-note" title="Or send it back" help="The instructor sees every point that needs changes, with this note above them. The note is optional once a point needs changes.">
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
