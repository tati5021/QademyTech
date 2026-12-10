'use client';

import { newItemId, type DraftContent, type DraftPage } from '@qademy/shared';
import { iconBtn, smallBtn } from './ui';
import { TextField } from './clearable';
import { LockIcon, TrashIcon, UnlockIcon } from '../icons';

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

  return (
    <nav aria-label="Course outline" className="flex flex-col gap-3">
      {content.modules.map((m, mi) => {
        const mLocked = !!m.locked;
        const hasLockedLesson = m.lessons.some((l) => l.locked);
        const prevLocked = !!content.modules[mi - 1]?.locked;
        const nextLocked = !!content.modules[mi + 1]?.locked;
        return (
          <section key={m.id} className={`rounded-lg border bg-bg ${mLocked ? 'border-amber-400/60' : 'border-border'}`}>
            <div className={`flex items-center gap-1 border-b px-2 py-1.5 ${mLocked ? 'border-amber-400/60 bg-amber-50' : 'border-border bg-bg-subtle'}`}>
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

            <ol className="flex flex-col gap-1 p-2">
              {m.lessons.map((l, li) => {
                const lLocked = mLocked || !!l.locked;
                const lPrevLocked = !!m.lessons[li - 1]?.locked;
                const lNextLocked = !!m.lessons[li + 1]?.locked;
                return (
                  <li key={l.id} className={l.locked && !mLocked ? 'rounded-md bg-amber-50/60 ring-1 ring-amber-400/50' : ''}>
                    <div className="flex items-center gap-1">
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
                    <ol className="mt-0.5 ml-2 flex flex-col border-l border-border pl-2">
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
