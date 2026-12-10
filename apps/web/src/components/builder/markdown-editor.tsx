'use client';

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { renderPageHtml } from '@qademy/shared';
import { input, smallBtn } from './ui';
import { TextArea } from './clearable';
import { handleTabKey, TEXT_INDENT } from './tab-indent';
import { addColumn, addRow, newTable, removeColumn, removeRow, tableAt, type Edited, type TableAt } from './table-tools';

type Edit = { before: string; after: string; placeholder: string; block?: boolean };

/** Toolbar buttons: text put around the selection (or around a placeholder when nothing is selected). */
const TOOLS: { label: string; title: string; edit: Edit; className?: string }[] = [
  { label: 'B', title: 'Bold', edit: { before: '**', after: '**', placeholder: 'bold text' }, className: 'font-bold' },
  { label: 'I', title: 'Italic', edit: { before: '_', after: '_', placeholder: 'italic text' }, className: 'italic' },
  { label: 'U', title: 'Underline', edit: { before: '++', after: '++', placeholder: 'underlined text' }, className: 'underline' },
  { label: 'x²', title: 'Superscript (Ctrl+.): x^2^', edit: { before: '^', after: '^', placeholder: '2' } },
  { label: 'x₂', title: 'Subscript (Ctrl+,): H~2~O', edit: { before: '~', after: '~', placeholder: '2' } },
  { label: 'H2', title: 'Heading', edit: { before: '## ', after: '', placeholder: 'Heading', block: true } },
  { label: 'H3', title: 'Smaller heading', edit: { before: '### ', after: '', placeholder: 'Heading', block: true } },
  { label: '• List', title: 'Bulleted list', edit: { before: '- ', after: '', placeholder: 'item', block: true } },
  { label: '1. List', title: 'Numbered list', edit: { before: '1. ', after: '', placeholder: 'item', block: true } },
  { label: 'Link', title: 'Link', edit: { before: '[', after: '](https://)', placeholder: 'link text' } },
  { label: '`code`', title: 'Code in a sentence', edit: { before: '`', after: '`', placeholder: 'code' }, className: 'font-mono' },
  { label: 'Code block', title: 'Code block', edit: { before: '```python\n', after: '\n```', placeholder: 'print("Hello")', block: true } },
  { label: 'Output', title: 'Program output', edit: { before: '```output\n', after: '\n```', placeholder: 'Hello', block: true } },
  { label: 'Tip', title: 'Tip box', edit: { before: '::: tip Tip\n', after: '\n:::', placeholder: 'A helpful hint.', block: true } },
  { label: 'Warning', title: 'Warning box', edit: { before: '::: warn Watch out\n', after: '\n:::', placeholder: 'A common mistake.', block: true } },
  { label: 'Note', title: 'Note box', edit: { before: '::: note Note\n', after: '\n:::', placeholder: 'Something to remember.', block: true } },
  { label: 'Center', title: 'Centre the text', edit: { before: '::: center\n', after: '\n:::', placeholder: 'Centred text', block: true } },
  { label: 'Image', title: 'Image from an https:// address', edit: { before: '![', after: '](https://)', placeholder: 'description' } },
];
/** The table tools go after this many of TOOLS (after Output). */
const TABLE_AFTER = 13;

/**
 * Lesson Markdown with a formatting toolbar and a live preview of what learners will see.
 * Images are linked from https:// addresses; uploading files is not part of the builder yet.
 */
export function MarkdownEditor({
  id,
  value,
  onChange,
  title,
  videoUrl,
  disabled,
  rows = 16,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  title: string;
  videoUrl?: string;
  disabled?: boolean;
  rows?: number;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [view, setView] = useState<'split' | 'write' | 'preview'>('split');
  const html = useMemo(() => renderPageHtml({ markdown: value, videoUrl, title }), [value, videoUrl, title]);
  /** Whether the cursor is in a table: the column and row buttons show only then. */
  const [inTable, setInTable] = useState(false);
  const [tableMenu, setTableMenu] = useState(false);
  const [size, setSize] = useState({ cols: 3, rows: 2 });
  const checkTable = () => {
    const el = area.current;
    setInTable(!!el && tableAt(el.value, el.selectionStart) !== null);
  };

  /** Put new text in and select part of it, keeping the page where it is. */
  const commit = ({ text, select }: Edited) => {
    onChange(text);
    requestAnimationFrame(() => {
      const el = area.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      el.setSelectionRange(select[0], select[1]);
      checkTable();
    });
  };

  const editTable = (fn: (text: string, t: TableAt) => Edited | null) => {
    const el = area.current;
    const t = el ? tableAt(value, el.selectionStart) : null;
    const edited = t ? fn(value, t) : null;
    if (edited) commit(edited);
  };

  const insertTable = () => {
    const el = area.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const before = value.slice(0, s);
    const after = value.slice(e);
    // A table needs a blank line before and after it.
    const lead = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
    const trail = !after || after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n';
    const { md, select } = newTable(size.cols, size.rows);
    const at = s + lead.length;
    setTableMenu(false);
    commit({ text: before + lead + md + trail + after, select: [at + select[0], at + select[1]] });
  };

  // The text box grows with the text instead of scrolling inside itself, so the page scrolls and the toolbar
  // (pinned below the builder's bar) stays in view however long the page is.
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    // Measuring needs the box shrunk for a moment, which would shorten the page and lose its scroll position.
    const y = window.scrollY;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
    if (window.scrollY !== y) window.scrollTo({ top: y });
  }, [value, view]);

  const apply = (edit: Edit) => {
    const el = area.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const selected = value.slice(s, e) || edit.placeholder;
    // Block tools start after a blank line, so Markdown doesn't run them into the paragraph or table above.
    const before = value.slice(0, s);
    const lead = !edit.block || !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
    const next = value.slice(0, s) + lead + edit.before + selected + edit.after + value.slice(e);
    onChange(next);
    const start = s + lead.length + edit.before.length;
    requestAnimationFrame(() => {
      el.focus({ preventScroll: true });
      el.setSelectionRange(start, start + selected.length);
    });
  };

  const toolButton = (t: (typeof TOOLS)[number]) => (
    <button key={t.title} type="button" title={t.title} onClick={() => apply(t.edit)} className={`${smallBtn} !h-7 !px-2 text-caption ${t.className ?? ''}`}>
      {t.label}
    </button>
  );

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (handleTabKey(e, TEXT_INDENT)) return;
    if (!(e.ctrlKey || e.metaKey)) return;
    const key = e.key.toLowerCase();
    // Ctrl+B, I, U; Ctrl+. superscript and Ctrl+, subscript, as in Google Docs (Ctrl+= would zoom the browser).
    const tool = key === 'b' ? TOOLS[0] : key === 'i' ? TOOLS[1] : key === 'u' ? TOOLS[2] : key === '.' ? TOOLS[3] : key === ',' ? TOOLS[4] : null;
    if (tool) {
      e.preventDefault();
      apply(tool.edit);
    }
  };

  return (
    <div className="rounded-lg border border-border">
      {/* Pinned under the builder's bar (its bottom edge is --studio-top, set by CourseBuilder) while the text scrolls by. */}
      <div className="sticky z-20 flex flex-wrap items-center gap-1 rounded-t-lg border-b border-border bg-bg-subtle p-1.5 shadow-[0_1px_0_var(--border)]" style={{ top: 'var(--studio-top, 8.5rem)' }}>
        {!disabled && (
          <>
            {TOOLS.slice(0, TABLE_AFTER).map(toolButton)}
            <span className="relative">
              <button
                type="button"
                title="Insert a table"
                aria-expanded={tableMenu}
                onClick={() => setTableMenu((o) => !o)}
                className={`${smallBtn} !h-7 !px-2 text-caption ${tableMenu ? '!bg-bg-muted' : ''}`}
              >
                Table ▾
              </button>
              {tableMenu && (
                <div
                  role="dialog"
                  aria-label="Insert a table"
                  className="absolute top-full left-0 z-30 mt-1 w-56 rounded-md border border-border bg-bg p-3 shadow-lg"
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setTableMenu(false);
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      insertTable();
                    }
                  }}
                >
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-caption text-text-secondary">
                      Columns
                      <input
                        type="number"
                        min={1}
                        max={10}
                        autoFocus
                        className={`${input} mt-1 !py-1`}
                        value={size.cols}
                        onChange={(e) => setSize((z) => ({ ...z, cols: Math.min(10, Math.max(1, Math.round(Number(e.target.value) || 1))) }))}
                      />
                    </label>
                    <label className="text-caption text-text-secondary">
                      Rows
                      <input
                        type="number"
                        min={1}
                        max={30}
                        className={`${input} mt-1 !py-1`}
                        value={size.rows}
                        onChange={(e) => setSize((z) => ({ ...z, rows: Math.min(30, Math.max(1, Math.round(Number(e.target.value) || 1))) }))}
                      />
                    </label>
                  </div>
                  <p className="mt-2 text-caption text-text-secondary">Plus a heading row. Add or remove columns and rows later from the toolbar.</p>
                  <div className="mt-2 flex gap-2">
                    <button type="button" onClick={insertTable} className={`${smallBtn} !h-7 bg-primary !text-on-primary hover:!bg-primary-hover`}>
                      Insert
                    </button>
                    <button type="button" onClick={() => setTableMenu(false)} className={`${smallBtn} !h-7`}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </span>
            {inTable && (
              <span className="flex items-center gap-1 rounded-md bg-primary-subtle px-1 py-0.5" role="group" aria-label="Table under the cursor">
                <span className="px-1 text-caption font-semibold text-primary">Table:</span>
                <button type="button" title="Add a column to the right of the cursor" onClick={() => editTable(addColumn)} className={`${smallBtn} !h-7 !px-2 text-caption`}>
                  + Column
                </button>
                <button type="button" title="Add a row below the cursor" onClick={() => editTable(addRow)} className={`${smallBtn} !h-7 !px-2 text-caption`}>
                  + Row
                </button>
                <button type="button" title="Remove the cursor's column" onClick={() => editTable(removeColumn)} className={`${smallBtn} !h-7 !px-2 text-caption`}>
                  − Column
                </button>
                <button type="button" title="Remove the cursor's row (not the heading row)" onClick={() => editTable(removeRow)} className={`${smallBtn} !h-7 !px-2 text-caption`}>
                  − Row
                </button>
              </span>
            )}
            {TOOLS.slice(TABLE_AFTER).map(toolButton)}
          </>
        )}
        <div className="ml-auto flex rounded-md border border-border bg-bg p-0.5" role="group" aria-label="Editor layout">
          {(['write', 'split', 'preview'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`rounded px-2 py-0.5 text-caption font-semibold ${view === v ? 'bg-primary text-on-primary' : 'text-text-secondary hover:text-text'}`}
            >
              {v === 'write' ? 'Write' : v === 'split' ? 'Side by side' : 'Preview'}
            </button>
          ))}
        </div>
      </div>
      <div className={`grid ${view === 'split' ? 'md:grid-cols-2' : ''}`}>
        {view !== 'preview' && (
          <TextArea
            ref={area}
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={onKeyDown}
            onSelect={checkTable}
            disabled={disabled}
            rows={rows}
            spellCheck
            placeholder="Write the page here. Use the buttons above for headings, lists, code, tables and tip boxes. Tab indents; Esc then Tab moves on."
            className={`${input} min-h-64 resize-none overflow-hidden rounded-none border-0 font-mono text-[13px] leading-6 focus:outline-none`}
          />
        )}
        {view !== 'write' && (
          <div className={`min-h-64 min-w-0 overflow-x-auto rounded-b-lg bg-bg p-4 ${view === 'split' ? 'border-t border-border md:border-t-0 md:border-l' : ''}`}>
            {html ? (
              <div className="lesson-html" dangerouslySetInnerHTML={{ __html: html }} />
            ) : (
              <p className="text-body-sm text-text-secondary">The preview appears here as you write.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
