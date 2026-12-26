'use client';

import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { freePageIds, moveInOutline, newItemId, outlineMoveProblem, outlineNumber, outlineStep, type DraftContent, type DraftPage, type OutlineKind, type OutlineTarget } from '@qademy/shared';
import { iconBtn, smallBtn } from './ui';
import { TextField } from './clearable';
import { GripIcon, LockIcon, MinusIcon, PlusIcon, TrashIcon, UnlockIcon } from '../icons';
import { useT } from '@/components/language';
import { count } from '@/lib/counts';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const KIND_MARK: Record<DraftPage['kind'], string> = { text: '¶', code: '</>', lab: 'LAB', project: 'APP', quiz: '?', assignment: '✎' };

export const newPage = (title = 'New page'): DraftPage => ({ id: newItemId(), title, kind: 'text', markdown: '' });

/** Move item i of a list one place up (-1) or down (+1). */
const move = <T,>(list: T[], i: number, by: -1 | 1) => {
  const j = i + by;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
};

/** Lock / unlock button: a closed padlock when locked, an open one when the item can be changed. */
function LockButton({ locked, inherited, what, onToggle }: { locked: boolean; inherited?: boolean; what: string; onToggle: () => void }) {
  const t = useT();
  const title = inherited
    ? t('Locked with its module. Unlock the module to change this {what}.', { what: t(what) })
    : locked
      ? t('Locked: this {what} can’t be changed, moved or deleted. Click to unlock it.', { what: t(what) })
      : t('Unlocked: click to lock this {what}, so it can’t be changed by accident.', { what: t(what) });
  return (
    <button
      type="button"
      className={`${iconBtn} ${locked ? '!text-amber-600 hover:!bg-amber-50' : 'hover:!text-text'}`}
      title={title}
      aria-label={t(locked ? 'Unlock {what}' : 'Lock {what}', { what: t(what) })}
      aria-pressed={locked}
      disabled={inherited}
      onClick={onToggle}
    >
      {locked ? <LockIcon size={15} /> : <UnlockIcon size={15} />}
    </button>
  );
}

/** The handle an item is dragged by; with the keyboard on it, the arrow keys move the item. Not a <button>: Firefox doesn't drag those. */
function Grip({ kind, id, number, locked, onStart, onEnd, onStep }: {
  kind: OutlineKind;
  id: string;
  number: string;
  locked?: boolean;
  onStart: (e: DragEvent, kind: OutlineKind, id: string) => void;
  onEnd: () => void;
  onStep: (kind: OutlineKind, id: string, by: -1 | 1) => void;
}) {
  const t = useT();
  return (
    <span
      role="button"
      tabIndex={locked ? -1 : 0}
      draggable={!locked}
      data-grip={id}
      aria-label={t('Move {kind} {number}', { kind: t(kind), number })}
      aria-disabled={locked || undefined}
      title={locked ? t('Locked {kind}s stay in place', { kind: t(kind) }) : t('Drag to move this {kind}, or press the up and down arrow keys', { kind: t(kind) })}
      className={`inline-flex h-6 w-4 shrink-0 items-center justify-center rounded text-text-secondary focus-visible:outline-2 focus-visible:outline-focus ${locked ? 'cursor-not-allowed opacity-30' : 'cursor-grab hover:bg-bg-muted hover:text-text active:cursor-grabbing'}`}
      onDragStart={(e) => onStart(e, kind, id)}
      onDragEnd={onEnd}
      onKeyDown={(e: KeyboardEvent) => {
        if (locked || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
        e.preventDefault();
        onStep(kind, id, e.key === 'ArrowUp' ? -1 : 1);
      }}
    >
      <GripIcon size={14} aria-hidden />
    </span>
  );
}

/** The line that shows where a dragged item will land. */
const DropLine = ({ at }: { at: 'top' | 'bottom' }) => (
  <span data-drop-line aria-hidden className={`pointer-events-none absolute inset-x-0 z-10 h-0.5 rounded bg-primary ${at === 'top' ? '-top-0.5' : '-bottom-0.5'}`} />
);

/** Dragging over a closed module or lesson this long opens it. */
const OPEN_AFTER = 700;

/**
 * The course outline: modules, their lessons and the lessons' pages. In the player each module is a module of the
 * contents list, each lesson a heading in it and each page a page.
 *
 * Modules and lessons can be locked against accidental changes. A locked lesson's title and pages (and their content)
 * can't be changed and it can't be moved or deleted; a locked module is the same for everything in it. Locked items
 * also keep their place: nothing can be moved past them.
 *
 * Each module opens and closes (+ / −), and "Expand all" / "Collapse all" do every module at once. A closed module
 * shows how many lessons and pages it has. The module holding the selected page opens whenever the selection moves
 * into it, so the page being edited is never hidden by a change elsewhere (undo, + Page, coming back from preview).
 *
 * Locking a module hides its lessons: a locked module is closed when the builder opens and whenever it is locked
 * (by its padlock, undo or redo), and opens again when it is unlocked. Its + button still opens it to look inside,
 * read-only; moving the selection into a locked module doesn't open it.
 *
 * Lessons open and close the same way inside their module (+ / −); a closed lesson shows how many pages it has.
 * "Expand all" and "Collapse all" cover lessons as well as modules, and the lesson holding the selected page opens
 * with its module.
 *
 * Modules, lessons and pages are dragged by their handle (FR-INS-002): a lesson to any module, a page to any lesson. A
 * line shows where the item will land; where it can't go, a note says why (the rules are in shared/outline.ts). The up
 * and down arrow keys on a handle do the same moves, one step at a time.
 */
export function CurriculumTree({
  content,
  previewPages,
  selected,
  select,
  change,
  disabled,
}: {
  content: DraftContent;
  /** How many pages at the start are free previews (DraftDetails.previewPages). */
  previewPages: number;
  selected: string | null;
  select: (pageId: string) => void;
  change: (fn: (c: DraftContent) => void) => void;
  disabled: boolean;
}) {
  const t = useT();
  const confirmDelete = (what: string) => window.confirm(t('Delete {what}? This can’t be undone once the course is saved.', { what }));
  const pageCount = (mi: number) => content.modules[mi].lessons.reduce((n, l) => n + l.pages.length, 0);

  // Ids of the closed modules and lessons (ids are unique across both). Locked modules start closed; every other
  // module and every lesson starts open, and so does a new one.
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set(content.modules.filter((m) => m.locked).map((m) => m.id)));
  const setOpen = (id: string, open: boolean) =>
    setClosed((prev) => {
      const next = new Set(prev);
      if (open) next.delete(id);
      else next.add(id);
      return next;
    });
  const holderModule = content.modules.find((m) => m.lessons.some((l) => l.pages.some((p) => p.id === selected)));
  const holder = holderModule?.id;
  const holderLesson = holderModule?.lessons.find((l) => l.pages.some((p) => p.id === selected))?.id;
  // Open the module and lesson of the selected page when the selection moves, or when the selected page comes back
  // into a lesson (undoing its deletion keeps the same selection) — not when they are closed by hand, and not when
  // the module is locked: a locked module's lessons stay hidden until it is opened by hand.
  useEffect(() => {
    if (!holderModule || holderModule.locked) return;
    setOpen(holderModule.id, true);
    if (holderLesson) setOpen(holderLesson, true);
  }, [selected, holder, holderLesson]); // eslint-disable-line react-hooks/exhaustive-deps

  // Close a module when it becomes locked and open it when it is unlocked, whatever locked it (padlock, undo, redo).
  const lockedKey = content.modules
    .filter((m) => m.locked)
    .map((m) => m.id)
    .join(' ');
  const wasLocked = useRef(new Set(lockedKey ? lockedKey.split(' ') : []));
  useEffect(() => {
    const now = new Set(lockedKey ? lockedKey.split(' ') : []);
    const before = wasLocked.current;
    wasLocked.current = now;
    const locked = [...now].filter((id) => !before.has(id));
    const unlocked = [...before].filter((id) => !now.has(id));
    if (!locked.length && !unlocked.length) return;
    setClosed((prev) => {
      const next = new Set(prev);
      locked.forEach((id) => next.add(id));
      unlocked.forEach((id) => next.delete(id));
      return next;
    });
  }, [lockedKey]);
  // ------------------------------------------------------------------------------------------------ moving items
  const nav = useRef<HTMLElement>(null);
  const [drag, setDrag] = useState<{ kind: OutlineKind; id: string } | null>(null);
  const [over, setOver] = useState<OutlineTarget | null>(null);
  const [note, setNote] = useState<{ text: string; problem: boolean } | null>(null);
  const opening = useRef<{ id: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const focusAfter = useRef<string | null>(null);

  const stopOpening = () => {
    if (opening.current) clearTimeout(opening.current.timer);
    opening.current = null;
  };
  useEffect(() => stopOpening, []);
  // A problem that comes from the keyboard has no drag to end it, so it leaves by itself.
  useEffect(() => {
    if (!note?.problem || drag) return;
    const timer = setTimeout(() => setNote(null), 5000);
    return () => clearTimeout(timer);
  }, [note, drag]);
  // An item moved to another list is drawn anew, so put the keyboard back on its handle.
  useEffect(() => {
    if (!focusAfter.current) return;
    nav.current?.querySelector<HTMLElement>(`[data-grip="${focusAfter.current}"]`)?.focus();
    focusAfter.current = null;
  }, [content]);

  const endDrag = () => {
    stopOpening();
    setDrag(null);
    setOver(null);
    setNote(null);
  };

  const moveTo = (kind: OutlineKind, id: string, target: OutlineTarget) => {
    const after = structuredClone(content);
    if (!moveInOutline(after, kind, id, target)) return false;
    change((c) => void moveInOutline(c, kind, id, target));
    if (target.parentId) setOpen(target.parentId, true);
    setNote({ text: t('Moved. It is now {kind} {after}.', { kind: t(kind), after: outlineNumber(after, id) }), problem: false });
    return true;
  };

  const startDrag = (e: DragEvent, kind: OutlineKind, id: string) => {
    e.dataTransfer.effectAllowed = 'move';
    // A type of its own, so dropping it on a text field writes nothing there.
    e.dataTransfer.setData('application/x-qademy-outline', id);
    const row = (e.currentTarget as HTMLElement).parentElement;
    if (row) e.dataTransfer.setDragImage(row, 8, 12);
    setNote(null);
    setDrag({ kind, id });
  };

  const step = (kind: OutlineKind, id: string, by: -1 | 1) => {
    const target = outlineStep(content, kind, id, by);
    if (!target) return;
    const problem = outlineMoveProblem(content, kind, id, target);
    if (problem) return setNote({ text: problem, problem: true });
    focusAfter.current = id;
    moveTo(kind, id, target);
  };

  /** The gap under the pointer for the item being dragged, and the closed module or lesson it is over. */
  const gapAt = (e: DragEvent): { target: OutlineTarget | null; closedId: string | null } => {
    const at = e.target as HTMLElement;
    const mod = at.closest<HTMLElement>('[data-module]');
    const none = { target: null, closedId: null };
    if (!drag || !mod) return none;
    const below = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return e.clientY > r.top + r.height / 2 ? 1 : 0;
    };
    const mi = content.modules.findIndex((m) => m.id === mod.dataset.module);
    const m = content.modules[mi];
    if (!m) return none;
    if (drag.kind === 'module') return { target: { parentId: null, index: mi + below(mod) }, closedId: null };
    const lesson = at.closest<HTMLElement>('[data-lesson]');
    const li = m.lessons.findIndex((l) => l.id === lesson?.dataset.lesson);
    /** Over a list's heading: its start when open, its end when closed. Over the rest of it: its end. */
    const inside = (el: HTMLElement, id: string, count: number) => {
      const heading = e.clientY < (el.querySelector(':scope > ol')?.getBoundingClientRect().top ?? 0);
      return { parentId: id, index: heading && !closed.has(id) ? 0 : count };
    };
    const closedId = closed.has(m.id) ? (m.locked ? null : m.id) : null;
    if (drag.kind === 'lesson') {
      if (lesson && li >= 0) return { target: { parentId: m.id, index: li + below(lesson) }, closedId };
      return { target: inside(mod, m.id, m.lessons.length), closedId };
    }
    if (!lesson || li < 0) return { target: null, closedId };
    const l = m.lessons[li];
    const row = at.closest<HTMLElement>('[data-page]');
    const pi = l.pages.findIndex((p) => p.id === row?.dataset.page);
    if (row && pi >= 0) return { target: { parentId: l.id, index: pi + below(row) }, closedId: null };
    return { target: inside(lesson, l.id, l.pages.length), closedId: closed.has(l.id) && !l.locked && !m.locked ? l.id : null };
  };

  const onDragOver = (e: DragEvent) => {
    if (!drag) return;
    const { target, closedId } = gapAt(e);
    if (closedId !== (opening.current?.id ?? null)) {
      stopOpening();
      if (closedId) opening.current = { id: closedId, timer: setTimeout(() => setOpen(closedId, true), OPEN_AFTER) };
    }
    const problem = target && outlineMoveProblem(content, drag.kind, drag.id, target);
    if (target && !problem) {
      e.preventDefault(); // allows the drop
      e.dataTransfer.dropEffect = 'move';
    }
    const next = problem ? null : target;
    if (next?.parentId !== over?.parentId || next?.index !== over?.index) setOver(next);
    if ((problem ?? null) !== (note?.text ?? null)) setNote(problem ? { text: problem, problem: true } : null);
  };

  const onDrop = (e: DragEvent) => {
    if (!drag) return;
    e.preventDefault();
    const { target } = gapAt(e);
    endDrag();
    if (target) moveTo(drag.kind, drag.id, target);
  };

  const grip = { onStart: startDrag, onEnd: endDrag, onStep: step };
  /** The landing line of row i in a list, when the dragged item would land next to it. */
  const line = (kind: OutlineKind, parentId: string | null, i: number, count: number) => {
    if (drag?.kind !== kind || !over || over.parentId !== parentId) return null;
    if (over.index === i) return <DropLine at="top" />;
    return over.index === count && i === count - 1 ? <DropLine at="bottom" /> : null;
  };
  /** A closed or empty module or lesson has no row to draw the line at: it is outlined instead. */
  const landing = (id: string, count: number) => (over?.parentId === id && (closed.has(id) || count === 0) ? 'outline-2 outline-primary' : '');
  const faded = (id: string) => (drag?.id === id ? 'opacity-40' : '');

  const allIds = content.modules.flatMap((m) => [m.id, ...m.lessons.map((l) => l.id)]);
  const free = new Set(freePageIds(content, previewPages));
  const closedCount = allIds.filter((id) => closed.has(id)).length;

  return (
    <nav
      ref={nav}
      aria-label={t('Course outline')}
      className="flex flex-col gap-3"
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragLeave={(e) => {
        if (!drag || e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        stopOpening();
        setOver(null);
        setNote(null);
      }}
    >
      <p role="status" className="sr-only">
        {note?.text}
      </p>
      {/* At the end of the page: the outline's column is sticky, so the page editor would be drawn over it. */}
      {note?.problem &&
        createPortal(
          <p data-outline-note aria-hidden className="pointer-events-none fixed bottom-6 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 rounded-lg bg-text px-4 py-2 text-body-sm text-bg shadow-lg">
            {note.text}
          </p>,
          document.body,
        )}
      {allIds.length > 2 && (
        <div className="flex items-center justify-end gap-1">
          <button type="button" className={`${smallBtn} !h-7 !px-2 !text-caption`} disabled={closedCount === 0} onClick={() => setClosed(new Set())}>
            <PlusIcon size={14} aria-hidden />{' '}{t('Expand all')}
          </button>
          <button
            type="button"
            className={`${smallBtn} !h-7 !px-2 !text-caption`}
            disabled={closedCount === allIds.length}
            onClick={() => setClosed(new Set(allIds))}
          >
            <MinusIcon size={14} aria-hidden />{' '}{t('Collapse all')}
          </button>
        </div>
      )}
      {content.modules.map((m, mi) => {
        const open = !closed.has(m.id);
        const lessonsId = `outline-module-${m.id}`;
        const mLocked = !!m.locked;
        const hasLockedLesson = m.lessons.some((l) => l.locked);
        const prevLocked = !!content.modules[mi - 1]?.locked;
        const nextLocked = !!content.modules[mi + 1]?.locked;
        return (
          <section
            key={m.id}
            data-module={m.id}
            className={`relative rounded-lg border bg-bg ${mLocked ? 'border-amber-400/60' : 'border-border'} ${landing(m.id, m.lessons.length)} ${faded(m.id)}`}
          >
            {line('module', null, mi, content.modules.length)}
            <div
              className={`flex items-center gap-1 px-2 py-1.5 ${open ? 'border-b' : 'rounded-lg'} ${mLocked ? 'border-amber-400/60 bg-amber-50' : 'border-border bg-bg-subtle'}`}
            >
              {!disabled && <Grip kind="module" id={m.id} number={`${mi + 1}`} locked={mLocked} {...grip} />}
              <button
                type="button"
                className={iconBtn}
                aria-expanded={open}
                aria-controls={lessonsId}
                aria-label={`${t(open ? 'Collapse module {n}' : 'Expand module {n}', { n: mi + 1 })}${m.title ? `: ${m.title}` : ''}`}
                title={open ? t('Collapse module') : t('Expand module')}
                onClick={() => setOpen(m.id, !open)}
              >
                {open ? <MinusIcon size={15} /> : <PlusIcon size={15} />}
              </button>
              <TextField
                aria-label={t('Module {n} title', { n: mi + 1 })}
                wrapperClassName="min-w-0 flex-1"
                className="w-full rounded bg-transparent px-1 py-0.5 font-display text-label text-text hover:bg-bg focus:bg-bg focus:outline-2 focus:outline-focus disabled:hover:bg-transparent"
                value={m.title}
                disabled={disabled || mLocked}
                placeholder={t('Module {n}', { n: mi + 1 })}
                onChange={(e) => change((c) => void (c.modules[mi].title = e.target.value))}
              />
              {!disabled && (
                <>
                  <LockButton locked={mLocked} what="module" onToggle={() => change((c) => void (c.modules[mi].locked = !mLocked || undefined))} />
                  <button
                    type="button"
                    className={iconBtn}
                    title={mLocked ? t('Locked modules stay in place') : prevLocked ? t('The module above is locked in place') : t('Move module up')}
                    disabled={mi === 0 || mLocked || prevLocked}
                    onClick={() => change((c) => move(c.modules, mi, -1))}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className={iconBtn}
                    title={mLocked ? t('Locked modules stay in place') : nextLocked ? t('The module below is locked in place') : t('Move module down')}
                    disabled={mi === content.modules.length - 1 || mLocked || nextLocked}
                    onClick={() => change((c) => move(c.modules, mi, 1))}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className={`${iconBtn} hover:!text-danger-600`}
                    title={mLocked ? t('Unlock the module to delete it') : hasLockedLesson ? t('This module has a locked lesson, so it can’t be deleted') : t('Delete module')}
                    disabled={content.modules.length === 1 || mLocked || hasLockedLesson}
                    onClick={() => confirmDelete(`module “${m.title}” and its ${pageCount(mi)} pages`) && change((c) => void c.modules.splice(mi, 1))}
                  >
                    <TrashIcon size={15} />
                  </button>
                </>
              )}
            </div>

            {!open && (
              <button
                type="button"
                className="block w-full px-3 pb-1.5 text-left text-caption text-text-secondary hover:text-primary"
                aria-controls={lessonsId}
                aria-expanded={false}
                onClick={() => setOpen(m.id, true)}
              >
                {mLocked && <LockIcon size={12} className="mr-1 inline-block align-[-1px] text-amber-600" />}
                {mLocked && t('Locked ·') + ' '}
                {count(t, m.lessons.length, '{n} lesson', '{n} lessons')} · {count(t, pageCount(mi), '{n} page', '{n} pages')}
                {holder === m.id && ' ' + t('· includes the page you are editing')}
              </button>
            )}
            <ol id={lessonsId} hidden={!open} className="flex flex-col gap-1 p-2">
              {m.lessons.map((l, li) => {
                const lLocked = mLocked || !!l.locked;
                const lOpen = !closed.has(l.id);
                const pagesId = `outline-lesson-${l.id}`;
                const lPrevLocked = !!m.lessons[li - 1]?.locked;
                const lNextLocked = !!m.lessons[li + 1]?.locked;
                return (
                  <li
                    key={l.id}
                    data-lesson={l.id}
                    className={`relative rounded-md ${l.locked && !mLocked ? 'bg-amber-50/60 ring-1 ring-amber-400/50' : ''} ${landing(l.id, l.pages.length)} ${faded(l.id)}`}
                  >
                    {line('lesson', m.id, li, m.lessons.length)}
                    <div className="flex items-center gap-1">
                      {!disabled && <Grip kind="lesson" id={l.id} number={`${mi + 1}.${li + 1}`} locked={lLocked} {...grip} />}
                      <button
                        type="button"
                        className={`${iconBtn} !size-6`}
                        aria-expanded={lOpen}
                        aria-controls={pagesId}
                        aria-label={`${t(lOpen ? 'Collapse lesson {n}' : 'Expand lesson {n}', { n: `${mi + 1}.${li + 1}` })}${l.title ? `: ${l.title}` : ''}`}
                        title={lOpen ? t('Collapse lesson') : t('Expand lesson')}
                        onClick={() => setOpen(l.id, !lOpen)}
                      >
                        {lOpen ? <MinusIcon size={13} /> : <PlusIcon size={13} />}
                      </button>
                      <TextField
                        aria-label={t('Lesson {n}.{n2} title', { n: mi + 1, n2: li + 1 })}
                        wrapperClassName="min-w-0 flex-1"
                        className="w-full rounded bg-transparent px-1 py-0.5 text-body-sm font-semibold text-text hover:bg-bg-muted focus:bg-bg focus:outline-2 focus:outline-focus disabled:hover:bg-transparent"
                        value={l.title}
                        disabled={disabled || lLocked}
                        placeholder={t('Lesson {n}', { n: li + 1 })}
                        onChange={(e) => change((c) => void (c.modules[mi].lessons[li].title = e.target.value))}
                      />
                      {!disabled && (
                        <>
                          <LockButton
                            locked={lLocked}
                            inherited={mLocked}
                            what="lesson"
                            onToggle={() => change((c) => void (c.modules[mi].lessons[li].locked = !l.locked || undefined))}
                          />
                          <button
                            type="button"
                            className={iconBtn}
                            title={lLocked ? t('Locked lessons stay in place') : lPrevLocked ? t('The lesson above is locked in place') : t('Move lesson up')}
                            disabled={li === 0 || lLocked || lPrevLocked}
                            onClick={() => change((c) => move(c.modules[mi].lessons, li, -1))}
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            className={iconBtn}
                            title={lLocked ? t('Locked lessons stay in place') : lNextLocked ? t('The lesson below is locked in place') : t('Move lesson down')}
                            disabled={li === m.lessons.length - 1 || lLocked || lNextLocked}
                            onClick={() => change((c) => move(c.modules[mi].lessons, li, 1))}
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            className={`${iconBtn} hover:!text-danger-600`}
                            title={lLocked ? t('Unlock the lesson to delete it') : t('Delete lesson')}
                            disabled={lLocked}
                            onClick={() => confirmDelete(`lesson “${l.title}” and its ${l.pages.length} pages`) && change((c) => void c.modules[mi].lessons.splice(li, 1))}
                          >
                            <TrashIcon size={15} />
                          </button>
                        </>
                      )}
                    </div>
                    {!lOpen && (
                      <button
                        type="button"
                        className="ml-7 block px-1 pb-0.5 text-left text-caption text-text-secondary hover:text-primary"
                        aria-controls={pagesId}
                        aria-expanded={false}
                        onClick={() => setOpen(l.id, true)}
                      >
                        {count(t, l.pages.length, '{n} page', '{n} pages')}
                        {holderLesson === l.id && ' ' + t('· includes the page you are editing')}
                      </button>
                    )}
                    <ol id={pagesId} hidden={!lOpen} className="mt-0.5 ml-2 flex flex-col border-l border-border pl-2">
                      {l.pages.map((p, pi) => {
                        const active = p.id === selected;
                        return (
                          <li key={p.id} data-page={p.id} className={`group relative flex items-center gap-1 ${faded(p.id)}`}>
                            {line('page', l.id, pi, l.pages.length)}
                            {!disabled && !lLocked && <Grip kind="page" id={p.id} number={`${mi + 1}.${li + 1}.${pi + 1}`} {...grip} />}
                            <button
                              type="button"
                              onClick={() => select(p.id)}
                              aria-current={active ? 'page' : undefined}
                              className={`flex min-w-0 flex-1 items-center gap-2 rounded px-2 py-1 text-left text-body-sm transition-colors ${active ? 'bg-primary-subtle font-semibold text-primary' : 'text-text hover:bg-bg-muted'}`}
                            >
                              <span className="w-7 shrink-0 text-center font-mono text-[10px] font-bold text-text-secondary" aria-hidden="true">
                                {t(KIND_MARK[p.kind])}
                              </span>
                              <span className="truncate">{p.title || t('Untitled page')}</span>
                            </button>
                            {free.has(p.id) && (
                              <span data-free className="shrink-0 rounded-sm max-sm:group-focus-within:hidden max-sm:group-hover:hidden bg-teal-50 px-1.5 py-0.5 text-caption font-semibold text-teal-800" title={t('Free preview: anyone can open this page without enrolling')}>
                                {t('Free')}
                              </span>
                            )}
                            {!disabled && !lLocked && (
                              <span className="flex opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 max-sm:hidden max-sm:group-focus-within:flex max-sm:group-hover:flex">
                                <button type="button" className={iconBtn} title={t('Move page up')} disabled={pi === 0} onClick={() => change((c) => move(c.modules[mi].lessons[li].pages, pi, -1))}>
                                  ↑
                                </button>
                                <button type="button" className={iconBtn} title={t('Move page down')} disabled={pi === l.pages.length - 1} onClick={() => change((c) => move(c.modules[mi].lessons[li].pages, pi, 1))}>
                                  ↓
                                </button>
                                <button
                                  type="button"
                                  className={`${iconBtn} hover:!text-danger-600`}
                                  title={t('Delete page')}
                                  onClick={() => confirmDelete(`page “${p.title}”`) && change((c) => void c.modules[mi].lessons[li].pages.splice(pi, 1))}
                                >
                                  <TrashIcon size={15} />
                                </button>
                              </span>
                            )}
                          </li>
                        );
                      })}
                      {!disabled && !lLocked && (
                        <li>
                          <button
                            type="button"
                            className="mt-0.5 rounded px-2 py-1 text-caption font-semibold text-primary hover:bg-primary-subtle"
                            onClick={() => {
                              const page = newPage();
                              change((c) => void c.modules[mi].lessons[li].pages.push(page));
                              select(page.id);
                            }}
                          >
                            {t('+ Page')}
                          </button>
                        </li>
                      )}
                    </ol>
                  </li>
                );
              })}
              {!disabled && !mLocked && (
                <li>
                  <button
                    type="button"
                    className={`${smallBtn} mt-1 w-full`}
                    onClick={() => {
                      const page = newPage();
                      change((c) => void c.modules[mi].lessons.push({ id: newItemId(), title: `Lesson ${mi + 1}.${c.modules[mi].lessons.length + 1}`, pages: [page] }));
                      select(page.id);
                    }}
                  >
                    {t('+ Lesson')}
                  </button>
                </li>
              )}
            </ol>
          </section>
        );
      })}
      {!disabled && (
        <button
          type="button"
          className={smallBtn}
          onClick={() => {
            const page = newPage();
            change((c) => void c.modules.push({ id: newItemId(), title: `Module ${c.modules.length + 1}`, lessons: [{ id: newItemId(), title: `Lesson ${c.modules.length + 1}.1`, pages: [page] }] }));
            select(page.id);
          }}
        >
          {t('+ Module')}
        </button>
      )}
    </nav>
  );
}
