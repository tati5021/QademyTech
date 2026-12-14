'use client';

import { useEffect, useRef, useState } from 'react';
import { newItemId, type DraftContent, type DraftPage } from '@qademy/shared';
import { iconBtn, smallBtn } from './ui';
import { TextField } from './clearable';
import { LockIcon, MinusIcon, PlusIcon, TrashIcon, UnlockIcon } from '../icons';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const KIND_MARK: Record<DraftPage['kind'], string> = { text: '¶', code: '</>', lab: 'LAB', quiz: '?' };

export const newPage = (title = 'New page'): DraftPage => ({ id: newItemId(), title, kind: 'text', markdown: '' });

/** Move item i of a list one place up (-1) or down (+1). */
const move = <T,>(list: T[], i: number, by: -1 | 1) => {
  const j = i + by;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
};

/** Lock / unlock button: a closed padlock when locked, an open one when the item can be changed. */
function LockButton({ locked, inherited, what, onToggle }: { locked: boolean; inherited?: boolean; what: string; onToggle: () => void }) {
  const title = inherited
    ? `Locked with its module. Unlock the module to change this ${what}.`
    : locked
      ? `Locked: this ${what} can't be changed, moved or deleted. Click to unlock it.`
      : `Unlocked: click to lock this ${what}, so it can't be changed by accident.`;
  return (
    <button
      type="button"
      className={`${iconBtn} ${locked ? '!text-amber-600 hover:!bg-amber-50' : 'hover:!text-text'}`}
      title={title}
      aria-label={`${locked ? 'Unlock' : 'Lock'} ${what}`}
      aria-pressed={locked}
      disabled={inherited}
      onClick={onToggle}
    >
      {locked ? <LockIcon size={15} /> : <UnlockIcon size={15} />}
    </button>
  );
}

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
 */
export function CurriculumTree({
  content,
  selected,
  select,
  change,
  disabled,
}: {
  content: DraftContent;
  selected: string | null;
  select: (pageId: string) => void;
  change: (fn: (c: DraftContent) => void) => void;
  disabled: boolean;
}) {
  const confirmDelete = (what: string) => window.confirm(`Delete ${what}? This can't be undone once the course is saved.`);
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
  const allIds = content.modules.flatMap((m) => [m.id, ...m.lessons.map((l) => l.id)]);
  const closedCount = allIds.filter((id) => closed.has(id)).length;

  return (
    <nav aria-label="Course outline" className="flex flex-col gap-3">
      {allIds.length > 2 && (
        <div className="flex items-center justify-end gap-1">
          <button type="button" className={`${smallBtn} !h-7 !px-2 !text-caption`} disabled={closedCount === 0} onClick={() => setClosed(new Set())}>
            <PlusIcon size={14} aria-hidden /> Expand all
          </button>
          <button
            type="button"
            className={`${smallBtn} !h-7 !px-2 !text-caption`}
            disabled={closedCount === allIds.length}
            onClick={() => setClosed(new Set(allIds))}
          >
            <MinusIcon size={14} aria-hidden /> Collapse all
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
          <section key={m.id} className={`rounded-lg border bg-bg ${mLocked ? 'border-amber-400/60' : 'border-border'}`}>
            <div
              className={`flex items-center gap-1 px-2 py-1.5 ${open ? 'border-b' : 'rounded-lg'} ${mLocked ? 'border-amber-400/60 bg-amber-50' : 'border-border bg-bg-subtle'}`}
            >
              <button
                type="button"
                className={iconBtn}
                aria-expanded={open}
                aria-controls={lessonsId}
                aria-label={`${open ? 'Collapse' : 'Expand'} module ${mi + 1}${m.title ? `: ${m.title}` : ''}`}
                title={open ? 'Collapse module' : 'Expand module'}
                onClick={() => setOpen(m.id, !open)}
              >
                {open ? <MinusIcon size={15} /> : <PlusIcon size={15} />}
              </button>
              <TextField
                aria-label={`Module ${mi + 1} title`}
                wrapperClassName="min-w-0 flex-1"
                className="w-full rounded bg-transparent px-1 py-0.5 font-display text-label text-text hover:bg-bg focus:bg-bg focus:outline-2 focus:outline-focus disabled:hover:bg-transparent"
                value={m.title}
                disabled={disabled || mLocked}
                placeholder={`Module ${mi + 1}`}
                onChange={(e) => change((c) => void (c.modules[mi].title = e.target.value))}
              />
              {!disabled && (
                <>
                  <LockButton locked={mLocked} what="module" onToggle={() => change((c) => void (c.modules[mi].locked = !mLocked || undefined))} />
                  <button
                    type="button"
                    className={iconBtn}
                    title={mLocked ? 'Locked modules stay in place' : prevLocked ? 'The module above is locked in place' : 'Move module up'}
                    disabled={mi === 0 || mLocked || prevLocked}
                    onClick={() => change((c) => move(c.modules, mi, -1))}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className={iconBtn}
                    title={mLocked ? 'Locked modules stay in place' : nextLocked ? 'The module below is locked in place' : 'Move module down'}
                    disabled={mi === content.modules.length - 1 || mLocked || nextLocked}
                    onClick={() => change((c) => move(c.modules, mi, 1))}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className={`${iconBtn} hover:!text-danger-600`}
                    title={mLocked ? 'Unlock the module to delete it' : hasLockedLesson ? 'This module has a locked lesson, so it can’t be deleted' : 'Delete module'}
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
                {mLocked && 'Locked · '}
                {plural(m.lessons.length, 'lesson')} · {plural(pageCount(mi), 'page')}
                {holder === m.id && ' · includes the page you are editing'}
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
                  <li key={l.id} className={l.locked && !mLocked ? 'rounded-md bg-amber-50/60 ring-1 ring-amber-400/50' : ''}>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        className={`${iconBtn} !size-6`}
                        aria-expanded={lOpen}
                        aria-controls={pagesId}
                        aria-label={`${lOpen ? 'Collapse' : 'Expand'} lesson ${mi + 1}.${li + 1}${l.title ? `: ${l.title}` : ''}`}
                        title={lOpen ? 'Collapse lesson' : 'Expand lesson'}
                        onClick={() => setOpen(l.id, !lOpen)}
                      >
                        {lOpen ? <MinusIcon size={13} /> : <PlusIcon size={13} />}
                      </button>
                      <TextField
                        aria-label={`Lesson ${mi + 1}.${li + 1} title`}
                        wrapperClassName="min-w-0 flex-1"
                        className="w-full rounded bg-transparent px-1 py-0.5 text-body-sm font-semibold text-text hover:bg-bg-muted focus:bg-bg focus:outline-2 focus:outline-focus disabled:hover:bg-transparent"
                        value={l.title}
                        disabled={disabled || lLocked}
                        placeholder={`Lesson ${li + 1}`}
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
                            title={lLocked ? 'Locked lessons stay in place' : lPrevLocked ? 'The lesson above is locked in place' : 'Move lesson up'}
                            disabled={li === 0 || lLocked || lPrevLocked}
                            onClick={() => change((c) => move(c.modules[mi].lessons, li, -1))}
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            className={iconBtn}
                            title={lLocked ? 'Locked lessons stay in place' : lNextLocked ? 'The lesson below is locked in place' : 'Move lesson down'}
                            disabled={li === m.lessons.length - 1 || lLocked || lNextLocked}
                            onClick={() => change((c) => move(c.modules[mi].lessons, li, 1))}
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            className={`${iconBtn} hover:!text-danger-600`}
                            title={lLocked ? 'Unlock the lesson to delete it' : 'Delete lesson'}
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
                        {plural(l.pages.length, 'page')}
                        {holderLesson === l.id && ' · includes the page you are editing'}
                      </button>
                    )}
                    <ol id={pagesId} hidden={!lOpen} className="mt-0.5 ml-2 flex flex-col border-l border-border pl-2">
                      {l.pages.map((p, pi) => {
                        const active = p.id === selected;
                        return (
                          <li key={p.id} className="group flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => select(p.id)}
                              aria-current={active ? 'page' : undefined}
                              className={`flex min-w-0 flex-1 items-center gap-2 rounded px-2 py-1 text-left text-body-sm transition-colors ${active ? 'bg-primary-subtle font-semibold text-primary' : 'text-text hover:bg-bg-muted'}`}
                            >
                              <span className="w-7 shrink-0 text-center font-mono text-[10px] font-bold text-text-secondary" aria-hidden="true">
                                {KIND_MARK[p.kind]}
                              </span>
                              <span className="truncate">{p.title || 'Untitled page'}</span>
                            </button>
                            {!disabled && !lLocked && (
                              <span className="flex opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                                <button type="button" className={iconBtn} title="Move page up" disabled={pi === 0} onClick={() => change((c) => move(c.modules[mi].lessons[li].pages, pi, -1))}>
                                  ↑
                                </button>
                                <button type="button" className={iconBtn} title="Move page down" disabled={pi === l.pages.length - 1} onClick={() => change((c) => move(c.modules[mi].lessons[li].pages, pi, 1))}>
                                  ↓
                                </button>
                                <button
                                  type="button"
                                  className={`${iconBtn} hover:!text-danger-600`}
                                  title="Delete page"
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
                            + Page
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
                    + Lesson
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
          + Module
        </button>
      )}
    </nav>
  );
}
