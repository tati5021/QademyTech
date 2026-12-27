'use client';

import { count } from '@/lib/counts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cleanTranslations, allPages, CATEGORY_NEEDED, draftProblems, freePageIds, reviewItems, setFreePage, type CategoryOption, type DraftContent, type DraftDetail, type DraftDetails, type DraftPage } from '@qademy/shared';
import { BEFORE_REFRESH, type BeforeRefreshDetail } from '@/components/refresh-button';
import { messageOf, problemsOf, studioRequest } from '@/lib/studio-client';
import { LockIcon, UnlockIcon } from '../icons';
import { CurriculumTree } from './curriculum-tree';
import { TextArea } from './clearable';
import { DetailsForm } from './details-form';
import { PageEditor } from './page-editor';
import { dangerBtn, formatDate, input, primaryBtn, secondaryBtn, smallBtn, StatusBadge } from './ui';
import { useTimeZone } from '../time-zone';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';

type SaveState = 'saved' | 'dirty' | 'saving' | 'error';

const detailsOf = (d: DraftDetail): DraftDetails => ({
  slug: d.slug,
  title: d.title,
  subtitle: d.subtitle,
  description: d.description,
  level: d.level,
  outcomes: d.outcomes,
  requirements: d.requirements,
  translations: d.translations,
  priceMinor: d.priceMinor,
  codeLanguage: d.codeLanguage,
  language: d.language,
  thumbnailUrl: d.thumbnailUrl,
  promoVideoUrl: d.promoVideoUrl,
  promoCaptions: d.promoCaptions,
  previewPages: d.previewPages,
  categoryId: d.categoryId,
  newCategoryName: d.newCategoryName ?? null,
  newCategoryParentId: d.newCategoryParentId ?? null,
  newCategoryParentName: d.newCategoryParentName ?? null,
});

/** Blank list items are for typing into; they are not saved. */
const cleanDetails = (d: DraftDetails): DraftDetails => ({
  ...d,
  title: d.title.trim(),
  subtitle: d.subtitle.trim(),
  description: d.description.trim(),
  promoVideoUrl: d.promoVideoUrl?.trim(),
  outcomes: d.outcomes.map((s) => s.trim()).filter(Boolean),
  requirements: d.requirements.map((s) => s.trim()).filter(Boolean),
  translations: d.translations && cleanTranslations(d.translations),
});

/** What locks a page, if anything: its module or its lesson (with the indexes needed to unlock it). */
function lockOf(content: DraftContent, id: string | null): { what: 'module' | 'lesson'; title: string; mi: number; li: number } | null {
  for (const [mi, m] of content.modules.entries())
    for (const [li, l] of m.lessons.entries())
      if (l.pages.some((p) => p.id === id)) {
        if (m.locked) return { what: 'module', title: m.title, mi, li };
        if (l.locked) return { what: 'lesson', title: l.title, mi, li };
        return null;
      }
  return null;
}

function findPage(content: DraftContent, id: string | null): DraftPage | null {
  if (!id) return null;
  for (const m of content.modules) for (const l of m.lessons) for (const p of l.pages) if (p.id === id) return p;
  return null;
}

/**
 * The course builder: the course's details, and the curriculum (the outline on the left, the selected page on the
 * right), each in a section that can be hidden; the outline can be hidden too, to give the page the full width. Changes are saved a moment after you stop typing. When the course is ready, Submit for review sends the whole
 * course to the moderators; it can't be changed while it is being reviewed. A reviewer editing a course directly
 * (asStaff, FR-ADM-003) publishes it instead, with a note to its instructor.
 */
export function CourseBuilder({ initial, categories, priceTiers, asStaff = false, initialPage }: { initial: DraftDetail; categories: CategoryOption[]; priceTiers: number[]; asStaff?: boolean; initialPage?: string | null }) {
  const tx = useT();
  const router = useRouter();
  const timeZone = useTimeZone();
  const [meta, setMeta] = useState(initial);
  const [details, setDetails] = useState<DraftDetails>(() => detailsOf(initial));
  const [content, setContent] = useState<DraftContent>(initial.content);
  const [panels, setPanels] = usePanels();
  // Coming back from the preview (?page=) opens the page that was shown there.
  const [selected, setSelected] = useState<string | null>(() => {
    const pages = allPages(initial.content);
    return pages.find((p) => p.id === initialPage)?.id ?? pages[0]?.id ?? null;
  });
  const [save, setSave] = useState<SaveState>('saved');
  const [error, setError] = useState<string | null>(null);
  const [serverProblems, setServerProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [showChecklist, setShowChecklist] = useState(false);
  // A reviewer's note to the instructor, asked for once the course is ready to publish; null while not asked.
  const [publishNote, setPublishNote] = useState<string | null>(null);
  const home = asStaff ? '/admin/courses' : '/instructor';

  const editable = meta.editable;

  // Where the builder's sticky bar ends, as --studio-top, so the text editor's toolbar can pin itself right below it
  // (the bar wraps onto two lines on narrow screens, so it is measured rather than assumed).
  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const checklist = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const update = () => root.current?.style.setProperty('--studio-top', `${(parseFloat(getComputedStyle(el).top) || 0) + el.offsetHeight}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
    };
  }, []);
  const version = useRef(0); // bumped on every change; a save only clears "dirty" if nothing changed meanwhile
  const latest = useRef({ details, content });
  latest.current = { details, content };

  // ---------------------------------------------------------------------------------------------- undo and redo
  // One history for the whole builder: text, details, quizzes and the outline. Typing is grouped into one step (a new
  // step starts after a pause, or when the change is to something else); outline changes (add, delete, move) are always
  // a step of their own. The browser's own undo is not used: it loses track as soon as a toolbar button, the clear ×
  // or a table tool changes the text, and it can't bring back a deleted page.
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const history = useRef<{ past: Snapshot[]; future: Snapshot[]; lastAt: number; lastKey: string }>({ past: [], future: [], lastAt: 0, lastKey: '' });
  const [, setHistoryTick] = useState(0);

  /** Remember the state before a change, unless it continues the same burst of typing. */
  const remember = useCallback((key: string, ownStep: boolean) => {
    const h = history.current;
    const now = Date.now();
    if (ownStep || key !== h.lastKey || now - h.lastAt > TYPING_PAUSE_MS) {
      h.past.push({ ...latest.current, selected: selectedRef.current });
      if (h.past.length > HISTORY_LIMIT) h.past.shift();
      h.future = [];
      setHistoryTick((t) => t + 1);
    }
    h.lastAt = ownStep ? 0 : now;
    h.lastKey = key;
  }, []);

  const changeContent = useCallback(
    (fn: (c: DraftContent) => void, ownStep = false) => {
      remember(`content:${selectedRef.current}`, ownStep);
      setContent((prev) => {
        const next = structuredClone(prev);
        fn(next);
        return next;
      });
      version.current++;
      setSave('dirty');
    },
    [remember],
  );
  const changeDetails = useCallback(
    (fn: (d: DraftDetails) => void) => {
      remember('details', false);
      setDetails((prev) => {
        const next = structuredClone(prev);
        fn(next);
        return next;
      });
      version.current++;
      setSave('dirty');
    },
    [remember],
  );
  /** The free previews (FR-INS-004): how many pages at the start, and, with `clear`, without the pages chosen one by one. */
  const changePreviews = useCallback(
    (previewPages: number, clear: boolean) => {
      remember('previews', clear);
      setDetails((prev) => ({ ...prev, previewPages }));
      if (clear) {
        setContent((prev) => {
          const next = structuredClone(prev);
          for (const p of allPages(next)) delete p.preview;
          return next;
        });
      }
      version.current++;
      setSave('dirty');
    },
    [remember],
  );
  /** Outline changes are each a step of their own. */
  const changeOutline = useCallback((fn: (c: DraftContent) => void) => changeContent(fn, true), [changeContent]);

  const travel = useCallback((from: 'past' | 'future') => {
    const h = history.current;
    const target = h[from].pop();
    if (!target) return;
    const here = { ...latest.current, selected: selectedRef.current };
    (from === 'past' ? h.future : h.past).push(here);
    h.lastAt = 0;
    h.lastKey = '';
    setDetails(target.details);
    setContent(target.content);
    // Back to the page that changed (or the first page, if it no longer exists).
    const pages = allPages(target.content);
    setSelected(pages.some((p) => p.id === target.selected) ? target.selected : (pages[0]?.id ?? null));
    version.current++;
    setSave('dirty');
    setHistoryTick((t) => t + 1);
  }, []);
  const undo = useCallback(() => travel('past'), [travel]);
  const redo = useCallback(() => travel('future'), [travel]);
  const canUndo = history.current.past.length > 0;
  const canRedo = history.current.future.length > 0;

  // Ctrl+Z undoes, Ctrl+Y or Ctrl+Shift+Z redoes (⌘ on a Mac), wherever the cursor is in the builder.
  useEffect(() => {
    if (!editable) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      const target = e.target as Node | null;
      if (target && target !== document.body && !root.current?.contains(target)) return; // e.g. the site's search box
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editable, undo, redo]);

  const flush = useCallback(async (): Promise<boolean> => {
    const v = version.current;
    setSave('saving');
    try {
      const saved = await studioRequest<DraftDetail>('PUT', `/studio/drafts/${meta.id}`, { details: cleanDetails(latest.current.details), content: latest.current.content });
      setMeta(saved);
      setError(null);
      setSave(version.current === v ? 'saved' : 'dirty');
      return true;
    } catch (err) {
      setError(tx(messageOf(err)));
      setSave('error');
      return false;
    }
  }, [meta.id]);

  // Save a moment after the last change.
  useEffect(() => {
    if (save !== 'dirty' || !editable) return;
    const t = setTimeout(() => void flush(), 1200);
    return () => clearTimeout(t);
  }, [save, details, content, editable, flush]);

  // Refresh saves what is not saved yet first; once that worked, the reload doesn't ask about leaving.
  const savedForRefresh = useRef(false);
  useEffect(() => {
    const onRefresh = (e: Event) => {
      const unsaved = save === 'dirty' || save === 'saving' || save === 'error';
      if (!unsaved || !editable) return;
      (e as CustomEvent<BeforeRefreshDetail>).detail.wait.push(
        flush().then((ok) => {
          savedForRefresh.current = ok;
        }),
      );
    };
    window.addEventListener(BEFORE_REFRESH, onRefresh);
    return () => window.removeEventListener(BEFORE_REFRESH, onRefresh);
  }, [save, editable, flush]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      if (savedForRefresh.current) return;
      if (save === 'dirty' || save === 'saving' || save === 'error') e.preventDefault();
    };
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, [save]);

  const problems = useMemo(
    () => [...draftProblems(cleanDetails(details), content), ...(asStaff && !details.categoryId ? [CATEGORY_NEEDED] : [])],
    [details, content, asStaff],
  );
  const page = findPage(content, selected);
  const lock = lockOf(content, selected);
  const changePage = useCallback(
    (fn: (p: DraftPage) => void) =>
      changeContent((c) => {
        // A page in a locked lesson or module can't be changed (the editor is read-only; this is the safety net).
        if (lockOf(c, selected)) return;
        const p = findPage(c, selected);
        if (p) fn(p);
      }),
    [changeContent, selected],
  );
  const unlockPage = () =>
    lock &&
    changeOutline((c) => {
      if (lock.what === 'module') delete c.modules[lock.mi].locked;
      else delete c.modules[lock.mi].lessons[lock.li].locked;
    });

  const preview = async () => {
    if (save !== 'saved' && editable && !(await flush())) return;
    // The preview has a Back to course builder button that returns to the page shown there.
    router.push(`/instructor/courses/${meta.id}/preview${selected ? `?page=${encodeURIComponent(selected)}` : ''}`);
  };

  const submit = async () => {
    setServerProblems([]);
    if (problems.length) {
      // Nothing is sent yet: open the checklist and bring it into view so the click visibly does something.
      setShowChecklist(true);
      setError(null);
      requestAnimationFrame(() => {
        const el = checklist.current;
        if (!el) return;
        const top = el.getBoundingClientRect().top + window.scrollY - (bar.current?.getBoundingClientRect().bottom ?? 0) - 12;
        window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
        el.querySelector('summary')?.focus({ preventScroll: true });
      });
      return;
    }
    setError(null);
    if (asStaff && publishNote === null) {
      setPublishNote('');
      return;
    }
    if (asStaff && publishNote!.trim().length < 10) {
      setError(tx('Tell {instructorName} what you changed (at least 10 characters).', { instructorName: meta.instructorName ?? '' }));
      return;
    }
    if (save !== 'saved' && !(await flush())) return;
    setBusy(true);
    try {
      setMeta(
        asStaff
          ? await studioRequest<DraftDetail>('POST', `/admin/drafts/${meta.id}/publish`, { note: publishNote!.trim() })
          : await studioRequest<DraftDetail>('POST', `/studio/drafts/${meta.id}/submit`),
      );
      setPublishNote(null);
      setError(null);
    } catch (err) {
      setError(tx(messageOf(err)));
      setServerProblems(problemsOf(err));
    } finally {
      setBusy(false);
    }
  };

  const withdraw = async () => {
    if (!window.confirm(tx('Take the course out of review? You can change it and submit it again.'))) return;
    setBusy(true);
    try {
      setMeta(await studioRequest<DraftDetail>('POST', `/studio/drafts/${meta.id}/withdraw`));
      setError(null);
    } catch (err) {
      setError(tx(messageOf(err)));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(tx(meta.isUpdate ? 'Delete these changes (the published course stays as it is)? This can’t be undone.' : 'Delete this course? This can’t be undone.'))) return;
    setBusy(true);
    try {
      await studioRequest('DELETE', `/studio/drafts/${meta.id}`);
      window.location.assign(home);
    } catch (err) {
      setError(tx(messageOf(err)));
      setBusy(false);
    }
  };

  const saveLabel = !editable ? null : save === 'saving' ? tx('Saving…') : save === 'dirty' ? tx('Unsaved changes') : save === 'error' ? tx('Not saved') : tx('All changes saved');

  return (
    <div ref={root} className="flex min-h-[calc(100vh-4.5rem)] flex-col">
      {/* Bar: course, status, save state and the main actions. */}
      <div ref={bar} className="sticky top-16 z-30 border-b border-border bg-bg md:top-18">
        <div className="mx-auto flex max-w-page flex-wrap items-center gap-3 px-4 py-3 md:px-6">
          <Link href={home} className="text-body-sm text-text-secondary hover:text-primary">
            {asStaff ? tx('← Courses') : tx('← My courses')}
          </Link>
          <h1 className="min-w-0 flex-1 truncate font-display text-h4">{details.title || tx('Untitled course')}</h1>
          <StatusBadge status={meta.status} isUpdate={meta.isUpdate} />
          {editable && (
            <span className="flex items-center gap-1" role="group" aria-label={tx('Undo and redo')}>
              <button type="button" className={`${smallBtn} !px-2`} onClick={undo} disabled={!canUndo} title={tx('Undo (Ctrl+Z)')} aria-label={tx('Undo')}>
                {tx('↶ Undo')}
              </button>
              <button type="button" className={`${smallBtn} !px-2`} onClick={redo} disabled={!canRedo} title={tx('Redo (Ctrl+Y)')} aria-label={tx('Redo')}>
                {tx('↷ Redo')}
              </button>
            </span>
          )}
          {saveLabel && (
            <span className={`text-caption ${save === 'error' ? 'text-danger-600' : 'text-text-secondary'}`} aria-live="polite">
              {saveLabel}
            </span>
          )}
          <button type="button" className={secondaryBtn} onClick={preview} title={tx('Open the course in the player, as learners will see it')}>
            {tx('Preview')}
          </button>
          {meta.status === 'IN_REVIEW' ? (
            <button type="button" className={secondaryBtn} onClick={withdraw} disabled={busy}>
              {tx('Withdraw from review')}
            </button>
          ) : editable ? (
            <button type="button" className={primaryBtn} onClick={submit} disabled={busy || save === 'saving'}>
              {asStaff ? (busy && publishNote !== null ? tx('Publishing…') : tx('Publish')) : busy ? tx('Submitting…') : tx('Submit for review')}
            </button>
          ) : null}
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-page flex-1 flex-col gap-4 px-4 py-5 md:px-6">
        {meta.status === 'REJECTED' && meta.reviewNote && (
          <div role="status" className="rounded-lg border border-danger-600/30 bg-danger-50 p-4">
            <p className="text-label text-danger-600">
              {meta.courseUnpublished ? tx('A reviewer unpublished this course and sent it back to you') : tx('The reviewer asked for changes')}
              {meta.reviewedAt ? ` (${formatDate(meta.reviewedAt, timeZone)})` : ''}
            </p>
            <p className="mt-1 whitespace-pre-line text-body-sm text-text">{meta.reviewNote}</p>
            <p className="mt-2 text-caption text-text-secondary">
              {meta.courseUnpublished
                ? tx('Check the course and make any changes, then submit it for review. It is back in the catalog once it is approved; learners already enrolled can still take it meanwhile.')
                : tx('Make the changes, then submit the course again.')}
            </p>
          </div>
        )}
        {meta.status === 'IN_REVIEW' && (
          <p role="status" className="rounded-lg border border-amber-400/50 bg-amber-50 p-4 text-body-sm">
            {rich(tx, '{b} A moderator will publish it or send it back with notes. To change something now, withdraw it from review first.', { b: <b>{tx('Submitted for review {submittedAt}.', { submittedAt: formatDate(meta.submittedAt, timeZone) })}</b> })}
          </p>
        )}
        {meta.status === 'APPROVED' && (
          <p role="status" className="rounded-lg border border-success-600/30 bg-success-50 p-4 text-body-sm">
            <b>{tx('This version is published')}</b>
            {meta.courseSlug && (
              <>
                {' '}{rich(tx, 'at {link}', { link: <Link className="text-primary underline" href={`/courses/${meta.courseSlug}`}>
                  /courses/{meta.courseSlug}
                </Link> })}
              </>
            )}
            {rich(tx, '. To change the course, start a new edit from {link}.', { link: <Link className="text-primary underline" href={home}>{asStaff ? tx('Courses and instructors') : tx('My courses')}</Link> })}
          </p>
        )}
        {asStaff && editable && (
          <p className="rounded-lg border border-info-600/30 bg-info-50 p-3 text-body-sm">
            {tx('You are editing')}{' '}{meta.instructorName}{tx('’s course directly.')}{' '}
            {meta.courseUnpublished ? tx('It is unpublished: publishing your changes puts it back in the catalog.') : tx('Learners keep seeing the published version until you publish this one.')}{' '}
            {meta.instructorName}{' '}{tx('stays its instructor.')}
          </p>
        )}
        {editable && meta.courseChangedAt && (
          <p role="status" className="rounded-lg border border-amber-400/50 bg-amber-50 p-3 text-body-sm">
            {rich(tx, '{b} Publishing this one replaces that version. Make the same changes here, or delete this change and start again from the published course.', { b: <b>{tx('The published course changed on {courseChangedAt}, after you started this change.', { courseChangedAt: formatDate(meta.courseChangedAt, timeZone) })}</b> })}
          </p>
        )}
        {asStaff && editable && publishNote !== null && (
          <form
            className="rounded-lg border border-primary bg-bg p-4"
            aria-label={tx('Publish your changes')}
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <label htmlFor="publish-note" className="text-label">
              {tx('What did you change?')}{' '}{meta.instructorName}{' '}{tx('gets this note, and it is kept in the audit log.')}
            </label>
            <TextArea id="publish-note" autoFocus className={`${input} mt-2 scroll-mt-56`} rows={3} maxLength={2000} value={publishNote} onChange={(e) => {
                setPublishNote(e.target.value);
                setError(null);
              }} />
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="submit" className={primaryBtn} disabled={busy || save === 'saving'}>
                {busy ? tx('Publishing…') : tx('Publish now')}
              </button>
              <button type="button" className={secondaryBtn} onClick={() => setPublishNote(null)} disabled={busy}>
                {tx('Not yet')}
              </button>
            </div>
          </form>
        )}
        {!asStaff && meta.isUpdate && editable && !meta.courseUnpublished && (
          <p className="rounded-lg border border-info-600/30 bg-info-50 p-3 text-body-sm">
            {tx('You are changing a published course. Learners keep seeing the published version until this one is approved.')}
          </p>
        )}
        {error && (
          <div role="alert" className="rounded-lg border border-danger-600/30 bg-danger-50 p-3 text-body-sm text-danger-600">
            {error}
            {serverProblems.length > 0 && (
              <ul className="mt-2 list-disc pl-5 text-text">
                {serverProblems.map((p, i) => (
                  <li key={`${i}:${p}`}>{tx(p)}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {editable && (
          <details ref={checklist} open={showChecklist} onToggle={(e) => setShowChecklist((e.target as HTMLDetailsElement).open)} className={`rounded-lg border bg-bg-subtle ${problems.length && showChecklist ? 'border-amber-400 ring-2 ring-amber-400/40' : 'border-border'}`}>
            <summary className="cursor-pointer px-4 py-2.5 text-body-sm font-semibold">
              {problems.length ? asStaff ? count(tx, problems.length, 'Before you publish: {n} thing to finish', 'Before you publish: {n} things to finish') : count(tx, problems.length, 'Before you submit: {n} thing to finish', 'Before you submit: {n} things to finish') : asStaff ? tx('Ready to publish ✓') : tx('Ready to submit for review ✓')}
            </summary>
            {problems.length > 0 && (
              <ul className="list-disc px-4 pb-3 pl-9 text-body-sm text-text-secondary">
                {problems.slice(0, 30).map((p, i) => (
                  <li key={`${i}:${p}`}>{tx(p)}</li>
                ))}
                {problems.length > 30 && <li>{tx('…and {n} more.', { n: problems.length - 30 })}</li>}
              </ul>
            )}
          </details>
        )}
        {editable && !asStaff && (
          <details className="rounded-lg border border-border bg-bg-subtle">
            <summary className="cursor-pointer px-4 py-2.5 text-body-sm font-semibold">{tx('What reviewers check')}</summary>
            <p className="px-4 text-body-sm text-text-secondary">{tx('A reviewer goes through this quality checklist before your course is published. If a point needs changes, you are told what to change.')}</p>
            <ul className="list-disc px-4 pt-2 pb-3 pl-9 text-body-sm text-text-secondary">
              {reviewItems(content).map((i) => (
                <li key={i.key}>
                  <b className="text-text">{tx(i.title)}.</b> {tx(i.help)}
                </li>
              ))}
            </ul>
          </details>
        )}

        <Panel
          id="details"
          title={tx('Course details')}
          summary={details.subtitle || tx('Title, address, description, thumbnail, promo video, category, level, language, price and outcomes')}
          open={panels.details}
          onToggle={() => setPanels({ details: !panels.details })}
          bodyClassName={SCROLL_BOX}
        >
          <DetailsForm draftId={meta.id} details={details} change={changeDetails} categories={categories} disabled={!editable} asStaff={asStaff} slugLocked={!!meta.courseSlug} content={content} changePreviews={changePreviews} priceTiers={priceTiers} keptPrices={[meta.priceMinor, meta.coursePriceMinor]} />
        </Panel>

        <Panel
          id="curriculum"
          title={tx('Curriculum ({pages})', { pages: count(tx, allPages(content).length, '{n} page', '{n} pages') })}
          summary={`${count(tx, content.modules.length, '{n} module', '{n} modules')}${page ? tx(' · editing “{title}”', { title: page.title || tx('Untitled page') }) : ''}`}
          open={panels.curriculum}
          onToggle={() => setPanels({ curriculum: !panels.curriculum })}
          actions={
            <button type="button" className={smallBtn} aria-pressed={!panels.outline} onClick={() => setPanels({ outline: !panels.outline })}>
              {panels.outline ? tx('Hide outline') : tx('Show outline')}
            </button>
          }
        >
          <div className={`grid gap-5 ${panels.outline ? 'lg:grid-cols-[22rem_1fr]' : ''}`}>
            {panels.outline && (
              <aside className="lg:sticky lg:top-[calc(var(--studio-top,8.5rem)+1rem)] lg:max-h-[calc(100vh-var(--studio-top,8.5rem)-2rem)] lg:self-start lg:overflow-auto">
                <CurriculumTree content={content} previewPages={details.previewPages} selected={selected} select={setSelected} change={changeOutline} disabled={!editable} />
              </aside>
            )}
            <section aria-label={tx('Page')} className="min-w-0 rounded-lg border border-border p-4 md:p-5">
              {page ? (
                <>
                  {lock && editable && (
                    <div role="status" className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-amber-400/60 bg-amber-50 px-4 py-2.5 text-body-sm">
                      <LockIcon size={18} className="shrink-0 text-amber-600" />
                      <span className="min-w-0 flex-1">
                        {rich(tx, 'This page is in the locked {what} {b}, so it can’t be changed. Unlock the {what} to edit it.', { what: tx(lock.what), b: <b>“{lock.title || tx('Untitled')}”</b> })}
                      </span>
                      <button type="button" className={smallBtn} onClick={unlockPage}>
                        <UnlockIcon size={15} />{' '}{tx('Unlock {what}', { what: tx(lock.what) })}
                      </button>
                    </div>
                  )}
                  <PageEditor
                    key={page.id}
                    draftId={meta.id}
                    page={page}
                    language={details.codeLanguage}
                    disabled={!editable || !!lock}
                    free={freePageIds(content, details.previewPages).includes(page.id)}
                    setFree={(free) => changeOutline((c) => setFreePage(c, page.id, free, details.previewPages))}
                    change={changePage}
                  />
                </>
              ) : (
                <p className="text-body text-text-secondary">{tx('Choose a page in the outline, or add one.')}</p>
              )}
            </section>
          </div>
        </Panel>

        {editable && (
          <div className="mt-4 border-t border-border pt-4">
            <button type="button" className={dangerBtn} onClick={remove} disabled={busy}>
              {meta.isUpdate ? tx('Discard these changes') : tx('Delete this course')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** The builder's state at one point in its undo history. */
type Snapshot = { details: DraftDetails; content: DraftContent; selected: string | null };
/** Typing after a pause this long starts a new undo step. */
const TYPING_PAUSE_MS = 1000;
const HISTORY_LIMIT = 200;

type Panels = { details: boolean; curriculum: boolean; outline: boolean };
/**
 * The Course details box scrolls inside itself, at most the height of the window below the builder's bar (less room
 * for the box's own heading), so the Curriculum below it is never far away.
 */
const SCROLL_BOX = 'max-h-[max(20rem,calc(100vh-var(--studio-top,8.5rem)-6rem))] overflow-y-auto overscroll-contain';
const PANELS_KEY = 'qademy:builder-panels';
const DEFAULT_PANELS: Panels = { details: false, curriculum: true, outline: true };

/** Which builder sections are shown, remembered in this browser (the defaults until it has been read, and if storage is blocked). */
function usePanels(): [Panels, (change: Partial<Panels>) => void] {
  const [panels, setPanels] = useState<Panels>(DEFAULT_PANELS);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PANELS_KEY) ?? 'null') as Partial<Panels> | null;
      if (saved && typeof saved === 'object') setPanels((p) => ({ ...p, ...saved }));
    } catch {
      // Storage blocked or unreadable: keep the defaults.
    }
  }, []);
  const update = useCallback((change: Partial<Panels>) => {
    setPanels((p) => {
      const next = { ...p, ...change };
      try {
        localStorage.setItem(PANELS_KEY, JSON.stringify(next));
      } catch {
        // Storage blocked: the choice lasts until the page is reloaded.
      }
      return next;
    });
  }, []);
  return [panels, update];
}

/**
 * A builder section with a Hide/Show button. Hidden content stays mounted (only not displayed), so showing it again
 * brings back the editor exactly as it was.
 */
function Panel({
  id,
  title,
  summary,
  open,
  onToggle,
  actions,
  bodyClassName = '',
  children,
}: {
  id: string;
  title: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  actions?: React.ReactNode;
  /** Extra classes for the body, such as SCROLL_BOX to give it its own scroll bar. */
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  const tx = useT();
  return (
    <section aria-labelledby={`${id}-title`} className="rounded-xl border border-border">
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 bg-bg-subtle px-4 py-3 ${open ? 'rounded-t-xl border-b border-border' : 'rounded-xl'}`}>
        <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={`${id}-body`} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          <span aria-hidden="true" className={`inline-block text-text-secondary transition-transform ${open ? 'rotate-90' : ''}`}>
            ▸
          </span>
          <span className="min-w-0">
            <span id={`${id}-title`} className="block font-display text-h4">
              {title}
            </span>
            {!open && <span className="block truncate text-caption text-text-secondary">{summary}</span>}
          </span>
        </button>
        <div className="flex items-center gap-2">
          {open && actions}
          <button type="button" className={smallBtn} onClick={onToggle} aria-expanded={open} aria-controls={`${id}-body`}>
            {open ? tx('Hide') : tx('Show')}
          </button>
        </div>
      </div>
      {/* A body that scrolls is a Tab stop, so the keyboard can scroll it, also when its fields can't be changed. */}
      <div
        id={`${id}-body`}
        hidden={!open}
        className={`p-4 md:p-5 ${bodyClassName}`}
        {...(bodyClassName ? { tabIndex: 0, role: 'group', 'aria-labelledby': `${id}-title` } : {})}
      >
        {children}
      </div>
    </section>
  );
}
