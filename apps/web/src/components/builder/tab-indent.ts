/**
 * The Tab key in the course builder's writing boxes (lesson text, starting code, sample solutions, quiz questions):
 *
 *   Tab           indents: inserts `unit` at the cursor, or indents every selected line
 *   Shift+Tab     removes one indent from the cursor's line, or from every selected line
 *   Esc, then Tab moves to the next field, as Tab does elsewhere (so keyboard users are never trapped in a box)
 *
 * The new text is set the way typing sets it (a native input event), so the box's own onChange runs and undo,
 * autosave and the preview all see the change.
 */
import type { KeyboardEvent } from 'react';

/** Two spaces in lesson text (four would turn a paragraph into a code block); four in code. */
export const TEXT_INDENT = '  ';
export const CODE_INDENT = '    ';

export interface Indented {
  text: string;
  select: [number, number];
}

/** Indent (or outdent) `text` for a selection from `start` to `end`. Returns null when nothing changes. */
export function indent(text: string, start: number, end: number, outdent: boolean, unit: string): Indented | null {
  // A plain Tab with no selection: insert the indent at the cursor.
  if (!outdent && start === end) {
    return { text: text.slice(0, start) + unit + text.slice(end), select: [start + unit.length, start + unit.length] };
  }
  const lineStart = text.lastIndexOf('\n', start - 1) + 1;
  // A selection that ends at the very start of a line doesn't include that line.
  const last = end > start && text[end - 1] === '\n' ? end - 1 : end;
  const lineEnd = text.indexOf('\n', last) === -1 ? text.length : text.indexOf('\n', last);
  const lines = text.slice(lineStart, lineEnd).split('\n');

  let firstShift = 0;
  let total = 0;
  const changed = lines.map((line, i) => {
    let shift: number;
    let out: string;
    if (outdent) {
      const lead = /^( +|\t)/.exec(line)?.[0] ?? '';
      const cut = lead.startsWith('\t') ? 1 : Math.min(lead.length, unit.length);
      out = line.slice(cut);
      shift = -cut;
    } else {
      out = line.length || lines.length === 1 ? unit + line : line; // empty lines in a block stay empty
      shift = out.length - line.length;
    }
    if (i === 0) firstShift = shift;
    total += shift;
    return out;
  });
  if (total === 0 && outdent) return null;
  const block = changed.join('\n');
  const newStart = Math.max(lineStart, start + firstShift);
  const newEnd = Math.max(newStart, end + total);
  return { text: text.slice(0, lineStart) + block + text.slice(lineEnd), select: start === end ? [newStart, newStart] : [newStart, newEnd] };
}

/** Put new text into a textarea as if typed, then select part of it. */
function setText(el: HTMLTextAreaElement, { text, select }: Indented) {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(el, text);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.setSelectionRange(select[0], select[1]);
  // React re-renders after the input event; put the selection back once it has.
  requestAnimationFrame(() => el.setSelectionRange(select[0], select[1]));
}

/**
 * Handle Tab / Shift+Tab / Esc in a textarea's onKeyDown. Returns true when it handled the key.
 * The Esc escape hatch lasts for the next key only.
 */
export function handleTabKey(e: KeyboardEvent<HTMLTextAreaElement>, unit: string): boolean {
  const el = e.currentTarget;
  if (e.key === 'Escape') {
    el.dataset.tabLeaves = '1';
    return false;
  }
  const leaves = el.dataset.tabLeaves === '1';
  delete el.dataset.tabLeaves;
  if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey || leaves || el.readOnly || el.disabled) return false;
  e.preventDefault();
  const edited = indent(el.value, el.selectionStart, el.selectionEnd, e.shiftKey, unit);
  if (edited) setText(el, edited);
  return true;
}
