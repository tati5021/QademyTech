/**
 * Moving modules, lessons and pages in the course builder's outline (FR-INS-002), by drag and drop or the keyboard.
 *
 * Modules change places among themselves, a lesson can go to any module and a page to any lesson. Locks hold: a locked
 * module or lesson can't be moved or added to, and it keeps its place, so a move that would shift it is refused.
 */
import { LIMITS, type DraftContent, type DraftLesson, type DraftModule, type DraftPage } from './course-builder';

export type OutlineKind = 'module' | 'lesson' | 'page';

/** A gap in a list: parentId is the module (for a lesson) or lesson (for a page); index counts the list as it is now. */
export interface OutlineTarget {
  parentId: string | null;
  index: number;
}

type Item = DraftModule | DraftLesson | DraftPage;
interface List {
  parentId: string | null;
  title: string;
  items: Item[];
  locked: boolean;
}

/** Every list that holds items of this kind, in course order. */
function listsOf(content: DraftContent, kind: OutlineKind): List[] {
  if (kind === 'module') return [{ parentId: null, title: '', items: content.modules, locked: false }];
  if (kind === 'lesson') return content.modules.map((m) => ({ parentId: m.id, title: m.title, items: m.lessons, locked: !!m.locked }));
  return content.modules.flatMap((m) => m.lessons.map((l) => ({ parentId: l.id, title: l.title, items: l.pages, locked: !!(m.locked || l.locked) })));
}

const isLocked = (item: Item) => 'locked' in item && !!item.locked;
const named = (title: string) => `“${title || 'Untitled'}”`;

function plan(content: DraftContent, kind: OutlineKind, id: string, target: OutlineTarget) {
  const lists = listsOf(content, kind);
  const from = lists.find((l) => l.items.some((i) => i.id === id));
  const to = lists.find((l) => l.parentId === target.parentId);
  if (!from || !to || target.index < 0 || target.index > to.items.length) return null;
  const at = from.items.findIndex((i) => i.id === id);
  // Taking the item out first moves the gaps after it one place up.
  const index = from === to && target.index > at ? target.index - 1 : target.index;
  return { from, to, at, index, same: from === to && index === at };
}

/** Why an item can't be moved there, in words for the instructor; null when it can (or is there already). */
export function outlineMoveProblem(content: DraftContent, kind: OutlineKind, id: string, target: OutlineTarget): string | null {
  const p = plan(content, kind, id, target);
  if (!p) return 'It can’t be moved there.';
  if (p.same) return null;
  const { from, to, at, index } = p;
  const item = from.items[at];
  if (isLocked(item)) return `${named(item.title)} is locked. Unlock it to move it.`;
  const parent = kind === 'page' ? 'lesson' : 'module';
  if (from.locked) return `${named(from.title)} is locked. Unlock it to move its ${kind}s.`;
  if (to.locked) return `${named(to.title)} is locked, so nothing can be moved into it.`;
  if (from !== to) {
    const max = kind === 'page' ? LIMITS.pagesPerLesson : LIMITS.lessonsPerModule;
    if (to.items.length >= max) return `${named(to.title)} is full: a ${parent} has at most ${max} ${kind}s.`;
  }
  // Locked items keep their place: none of them may end up at another number.
  const shifted =
    from === to
      ? from.items.find((x, i) => isLocked(x) && i >= Math.min(at, index) && i <= Math.max(at, index))
      : (from.items.find((x, i) => isLocked(x) && i > at) ?? to.items.find((x, i) => isLocked(x) && i >= index));
  return shifted ? `${named(shifted.title)} is locked in place, and this would shift it.` : null;
}

/** Move an item, changing the content in place. False, with nothing changed, when it can't go there or is there already. */
export function moveInOutline(content: DraftContent, kind: OutlineKind, id: string, target: OutlineTarget): boolean {
  const p = plan(content, kind, id, target);
  if (!p || p.same || outlineMoveProblem(content, kind, id, target)) return false;
  const [item] = p.from.items.splice(p.at, 1);
  p.to.items.splice(p.index, 0, item);
  return true;
}

/**
 * Where one step up (-1) or down (+1) takes an item: past its neighbour or, from the end of its list, into the module
 * or lesson before or after. Null at the very top or bottom.
 */
export function outlineStep(content: DraftContent, kind: OutlineKind, id: string, by: -1 | 1): OutlineTarget | null {
  const lists = listsOf(content, kind);
  const li = lists.findIndex((l) => l.items.some((i) => i.id === id));
  if (li < 0) return null;
  const { items, parentId } = lists[li];
  const at = items.findIndex((i) => i.id === id);
  if (by === -1 && at > 0) return { parentId, index: at - 1 };
  if (by === 1 && at < items.length - 1) return { parentId, index: at + 2 };
  const next = lists[li + by];
  return next ? { parentId: next.parentId, index: by === -1 ? next.items.length : 0 } : null;
}

/** An item's number in the course, as the outline shows it: "2", "2.1", "2.1.3"; empty when it isn't there. */
export function outlineNumber(content: DraftContent, id: string): string {
  for (const [mi, m] of content.modules.entries()) {
    if (m.id === id) return `${mi + 1}`;
    for (const [li, l] of m.lessons.entries()) {
      if (l.id === id) return `${mi + 1}.${li + 1}`;
      const pi = l.pages.findIndex((p) => p.id === id);
      if (pi >= 0) return `${mi + 1}.${li + 1}.${pi + 1}`;
    }
  }
  return '';
}
