'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  escapeStrayBrackets,
  INSERT_FILE_ACCEPT,
  LIMITS,
  prepareMarkdownFile,
  renderLessonMarkdown,
  renderPageHtml,
  type CodeLanguage,
} from '@qademy/shared';
import { input, smallBtn } from './ui';
import { TextArea } from './clearable';
import { useDiagrams } from './use-diagrams';
import { fileToMarkdown, NotInsertable } from './file-to-markdown';
import { CODE_INDENT, handleTabKey, TEXT_INDENT } from './tab-indent';
import { addColumn, addRow, newTable, removeColumn, removeRow, tableAt, type Edited, type TableAt } from './table-tools';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';

type Edit = { before: string; after: string; placeholder: string; block?: boolean };
/** What inserting a Markdown file did: how much went in and any notes about it, or why it didn't. */
type FileReport = { name: string; chars?: number; from?: string; notes?: string[]; error?: string; reading?: boolean };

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
  { label: 'Output', title: 'Program output', edit: { before: '```output\n', after: '\n```', placeholder: 'Hello', block: true } },
  { label: 'Tip', title: 'Tip box', edit: { before: '::: tip Tip\n', after: '\n:::', placeholder: 'A helpful hint.', block: true } },
  { label: 'Warning', title: 'Warning box', edit: { before: '::: warn Watch out\n', after: '\n:::', placeholder: 'A common mistake.', block: true } },
  { label: 'Note', title: 'Note box', edit: { before: '::: note Note\n', after: '\n:::', placeholder: 'Something to remember.', block: true } },
  { label: 'Center', title: 'Centre the text', edit: { before: '::: center\n', after: '\n:::', placeholder: 'Centred text', block: true } },
  { label: 'Image', title: 'Image from an https:// address', edit: { before: '![', after: '](https://)', placeholder: 'description' } },
];
/** The same tools for pages written in HTML (courses imported from lesson packages), in the same order. */
const HTML_TOOLS: typeof TOOLS = [
  { label: 'B', title: 'Bold', edit: { before: '<b>', after: '</b>', placeholder: 'bold text' }, className: 'font-bold' },
  { label: 'I', title: 'Italic', edit: { before: '<i>', after: '</i>', placeholder: 'italic text' }, className: 'italic' },
  { label: 'U', title: 'Underline', edit: { before: '<u>', after: '</u>', placeholder: 'underlined text' }, className: 'underline' },
  { label: 'x²', title: 'Superscript (Ctrl+.)', edit: { before: '<sup>', after: '</sup>', placeholder: '2' } },
  { label: 'x₂', title: 'Subscript (Ctrl+,)', edit: { before: '<sub>', after: '</sub>', placeholder: '2' } },
  { label: 'H2', title: 'Heading', edit: { before: '<h2>', after: '</h2>', placeholder: 'Heading', block: true } },
  { label: 'H3', title: 'Smaller heading', edit: { before: '<h3>', after: '</h3>', placeholder: 'Heading', block: true } },
  { label: '• List', title: 'Bulleted list', edit: { before: '<ul>\n  <li>', after: '</li>\n</ul>', placeholder: 'item', block: true } },
  { label: '1. List', title: 'Numbered list', edit: { before: '<ol>\n  <li>', after: '</li>\n</ol>', placeholder: 'item', block: true } },
  { label: 'Link', title: 'Link', edit: { before: '<a href="https://">', after: '</a>', placeholder: 'link text' } },
  { label: '`code`', title: 'Code in a sentence', edit: { before: '<code>', after: '</code>', placeholder: 'code' }, className: 'font-mono' },
  { label: 'Output', title: 'Program output', edit: { before: '<pre class="out"><code>', after: '</code></pre>', placeholder: 'Hello', block: true } },
  { label: 'Tip', title: 'Tip box', edit: { before: '<div class="callout tip"><b>Tip</b>', after: '</div>', placeholder: 'A helpful hint.', block: true } },
  { label: 'Warning', title: 'Warning box', edit: { before: '<div class="callout warn"><b>Watch out</b>', after: '</div>', placeholder: 'A common mistake.', block: true } },
  { label: 'Note', title: 'Note box', edit: { before: '<div class="callout"><b>Note</b>', after: '</div>', placeholder: 'Something to remember.', block: true } },
  { label: 'Center', title: 'Centre the text', edit: { before: '<p style="text-align:center">', after: '</p>', placeholder: 'Centred text', block: true } },
  { label: 'Image', title: 'Image from an https:// address', edit: { before: '<img src="https://" alt="', after: '">', placeholder: 'description' } },
  { label: '¶', title: 'Paragraph', edit: { before: '<p>', after: '</p>', placeholder: 'A paragraph.', block: true } },
];

/** An HTML table with a heading row; the first heading is selected. */
function newHtmlTable(cols: number, rows: number): { md: string; select: [number, number] } {
  const head = `  <tr>${Array.from({ length: cols }, (_, i) => `<th>Heading ${i + 1}</th>`).join('')}</tr>`;
  const body = Array.from({ length: rows }, () => `  <tr>${'<td></td>'.repeat(cols)}</tr>`).join('\n');
  const md = `<table>\n${head}\n${body}\n</table>`;
  const start = md.indexOf('Heading 1');
  return { md, select: [start, start + 'Heading 1'.length] };
}

/**
 * What the builder shows for HTML it previews: no scripts, frames, event handlers or javascript: links. The published
 * course is sanitized on the server (an allowlist); this only keeps the instructor's own preview harmless.
 */
function previewHtml(html: string): string {
  const doc = new DOMParser().parseFromString(escapeStrayBrackets(html), 'text/html');
  doc.querySelectorAll('script, iframe, object, embed, link, meta, style, form, input, button, textarea, select, base').forEach((el) => el.remove());
  doc.querySelectorAll('*').forEach((el) => {
    for (const attr of [...el.attributes]) {
      const value = attr.value.trim().toLowerCase();
      if (attr.name.startsWith('on') || ((attr.name === 'href' || attr.name === 'src' || attr.name.endsWith(':href')) && /^(javascript|data|vbscript):/.test(value))) {
        el.removeAttribute(attr.name);
      }
    }
  });
  // Long lines of code scroll sideways: a Tab stop lets the keyboard do it.
  doc.querySelectorAll('pre').forEach((el) => el.setAttribute('tabindex', '0'));
  return doc.body.innerHTML;
}

/** The code box goes after this many of TOOLS (after `code`), the table tools after this many (after Output). */
const CODE_AFTER = 11;
const TABLE_AFTER = 12;

/** Languages offered in the code box: the fence's language name, and what the instructor sees. */
const SNIPPET_LANGUAGES: { value: string; label: string }[] = [
  { value: 'python', label: 'Python' },
  { value: 'c', label: 'C' },
  { value: 'cpp', label: 'C++' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'java', label: 'Java' },
  { value: 'sql', label: 'SQL' },
  { value: 'bash', label: 'Shell' },
  { value: 'html', label: 'HTML' },
  { value: 'css', label: 'CSS' },
  { value: 'json', label: 'JSON' },
  { value: 'csharp', label: 'C#' },
  { value: 'go', label: 'Go' },
  { value: 'rust', label: 'Rust' },
  { value: 'kotlin', label: 'Kotlin' },
  { value: 'swift', label: 'Swift' },
  { value: 'php', label: 'PHP' },
  { value: 'ruby', label: 'Ruby' },
  { value: 'r', label: 'R' },
  { value: 'xml', label: 'XML' },
  { value: 'yaml', label: 'YAML' },
  { value: 'markdown', label: 'Markdown' },
  { value: '', label: 'Plain text' },
];
const OTHER = '__other';
/** A language name typed by the instructor, made safe for a code fence: letters, digits and + # - only. */
const cleanLanguage = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9+#-]/g, '')
    .slice(0, 30);
const COURSE_SNIPPET_LANGUAGE: Record<CodeLanguage, string> = { PYTHON: 'python', C: 'c', CPP: 'cpp', JAVASCRIPT: 'javascript', NONE: 'python' };

/** The code as a block for the page: a Markdown fence longer than any run of backticks in it, or escaped HTML. */
function codeBlock(code: string, lang: string, isHtml: boolean): string {
  const body = code.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  if (isHtml) {
    const esc = body.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return `<pre><code${lang ? ` class="language-${lang}"` : ''}>${esc}</code></pre>`;
  }
  const longest = Math.max(0, ...(body.match(/`+/g) ?? []).map((r) => r.length));
  const fence = '`'.repeat(Math.max(3, longest + 1));
  return `${fence}${lang}\n${body}\n${fence}`;
}

/**
 * The Code ▾ button and its box: choose the language (any: the list, or Other… and its name) and type or paste the
 * code; it goes in at the cursor, or in place of the selected text, as a code block. Used by the lesson editor and by
 * the quiz question box.
 */
export function CodeInsert({
  area,
  value,
  isHtml,
  language,
  open,
  onOpenChange,
  onInsert,
}: {
  area: React.RefObject<HTMLTextAreaElement | null>;
  value: string;
  isHtml: boolean;
  /** The course's code language: the box starts with it. */
  language?: CodeLanguage;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The new text, and where the cursor goes (after the block). */
  onInsert: (text: string, cursor: number) => void;
}) {
  const tx = useT();
  const [snippet, setSnippet] = useState({ lang: COURSE_SNIPPET_LANGUAGE[language ?? 'NONE'], other: '', code: '' });
  /** The selection the code box replaces, kept from when it opened (focus moves to the box). */
  const codeAt = useRef<[number, number]>([0, 0]);
  const lang = snippet.lang === OTHER ? cleanLanguage(snippet.other) : snippet.lang;
  const ready = !!snippet.code.trim() && (snippet.lang !== OTHER || !!lang);

  const openCodeMenu = () => {
    if (open) return onOpenChange(false);
    const el = area.current;
    const s = el?.selectionStart ?? value.length;
    const e = el?.selectionEnd ?? value.length;
    codeAt.current = [s, e];
    // Selected text becomes the code, to be put in a box.
    setSnippet((z) => ({ ...z, code: value.slice(s, e) }));
    onOpenChange(true);
  };

  const insertCode = () => {
    if (!ready) return;
    const [s, e] = codeAt.current;
    const before = value.slice(0, s);
    const after = value.slice(e);
    // Like a table, a code block stands apart from the text around it.
    const lead = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
    const trail = !after || after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n';
    const block = codeBlock(snippet.code, lang, isHtml);
    onOpenChange(false);
    setSnippet((z) => ({ ...z, code: '' }));
    onInsert(before + lead + block + trail + after, s + lead.length + block.length);
  };

  return (
    <span className="relative">
      <button
        type="button"
        title={tx('Insert a code block: choose the language and type or paste the code')}
        aria-expanded={open}
        onClick={openCodeMenu}
        className={`${smallBtn} !h-7 !px-2 text-caption ${open ? '!bg-bg-muted' : ''}`}
      >
        {tx('Code ▾')}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={tx('Insert a code block')}
          className="absolute top-full left-0 z-30 mt-1 w-[min(36rem,calc(100vw-2rem))] rounded-md border border-border bg-bg p-3 shadow-lg"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              onOpenChange(false);
              area.current?.focus({ preventScroll: true });
            }
            // Enter makes new lines in the code; Ctrl+Enter inserts it.
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              insertCode();
            }
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-caption text-text-secondary">
              {tx('Language')}
              <select className={`${input} !w-auto !py-1`} value={snippet.lang} onChange={(e) => setSnippet((z) => ({ ...z, lang: e.target.value }))}>
                {SNIPPET_LANGUAGES.map((l) => (
                  <option key={l.label} value={l.value}>
                    {tx(l.label)}
                  </option>
                ))}
                <option value={OTHER}>{tx('Other…')}</option>
              </select>
            </label>
            {snippet.lang === OTHER && (
              <input
                autoFocus
                aria-label={tx('Language name')}
                placeholder={tx('Its name, e.g. scala, dart, haskell')}
                maxLength={30}
                className={`${input} !w-56 !py-1`}
                value={snippet.other}
                onChange={(e) => setSnippet((z) => ({ ...z, other: e.target.value }))}
              />
            )}
          </div>
          <label className="mt-2 block text-caption text-text-secondary">
            {tx('Code')}
            <textarea
              autoFocus={snippet.lang !== OTHER}
              rows={10}
              spellCheck={false}
              aria-label={tx('Code')}
              placeholder={tx('Type or paste the code here.')}
              className={`${input} mt-1 resize-y font-mono text-[13px] leading-6`}
              value={snippet.code}
              onChange={(e) => setSnippet((z) => ({ ...z, code: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key !== 'Escape') handleTabKey(e, CODE_INDENT);
              }}
            />
          </label>
          <p className="mt-1 text-caption text-text-secondary">{tx('Learners see it in a code box, exactly as written. Tab indents; Ctrl+Enter inserts.')}</p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={insertCode}
              disabled={!ready}
              className={`${smallBtn} !h-7 bg-primary !text-on-primary hover:!bg-primary-hover disabled:opacity-50`}
            >
              {tx('Insert')}
            </button>
            <button type="button" onClick={() => onOpenChange(false)} className={`${smallBtn} !h-7`}>
              {tx('Cancel')}
            </button>
          </div>
        </div>
      )}
    </span>
  );
}

/**
 * Lesson Markdown with a formatting toolbar and a live preview of what learners will see.
 * Images are linked from https:// addresses; uploading files is not part of the builder yet.
 */
/** The tallest the text box (and the preview beside it) gets before it scrolls inside itself. */
const TEXT_BOX_MAX = 'max-h-[60vh]';

export function MarkdownEditor({
  id,
  value,
  onChange,
  title,
  videoUrl,
  disabled,
  rows = 16,
  format,
  language,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  title: string;
  videoUrl?: string;
  disabled?: boolean;
  rows?: number;
  /** 'html': the page is written in HTML (imported from a lesson package); otherwise lesson Markdown. */
  format?: 'html';
  /** The course's code language: the code box starts with it. */
  language?: CodeLanguage;
}) {
  const tx = useT();
  const area = useRef<HTMLTextAreaElement>(null);
  const [view, setView] = useState<'split' | 'write' | 'preview'>('split');
  const isHtml = format === 'html';
  const tools = isHtml ? HTML_TOOLS : TOOLS;
  const markdownHtml = useMemo(() => (isHtml ? '' : renderPageHtml({ markdown: value, videoUrl, title })), [isHtml, value, videoUrl, title]);
  // HTML pages are previewed with the browser's own parser, so only after the page has loaded in the browser.
  const [htmlPreview, setHtmlPreview] = useState('');
  useEffect(() => {
    if (!isHtml) return;
    const video = videoUrl ? renderPageHtml({ markdown: '', videoUrl, title }) : '';
    const timer = setTimeout(() => setHtmlPreview(video + previewHtml(value)), 150);
    return () => clearTimeout(timer);
  }, [isHtml, value, videoUrl, title]);
  const html = isHtml ? htmlPreview : markdownHtml;
  /** The preview: diagrams written as code are drawn in it as pictures. */
  const previewBox = useRef<HTMLDivElement>(null);
  useDiagrams(previewBox, view === 'write' ? '' : html);
  /** Whether the cursor is in a table: the column and row buttons show only then. */
  const [inTable, setInTable] = useState(false);
  const [tableMenu, setTableMenu] = useState(false);
  const [size, setSize] = useState({ cols: 3, rows: 2 });
  /** The code box (see CodeInsert): open or not. */
  const [codeMenu, setCodeMenu] = useState(false);
  /** Inserting a Markdown file: the file picker, what the last insert reported, and a file dragged over the text box. */
  const filePicker = useRef<HTMLInputElement>(null);
  const [fileReport, setFileReport] = useState<FileReport | null>(null);
  const [dragging, setDragging] = useState(false);
  const checkTable = () => {
    const el = area.current;
    // The column and row tools work on Markdown tables only.
    setInTable(!isHtml && !!el && tableAt(el.value, el.selectionStart) !== null);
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
    const { md, select } = isHtml ? newHtmlTable(size.cols, size.rows) : newTable(size.cols, size.rows);
    const at = s + lead.length;
    setTableMenu(false);
    commit({ text: before + lead + md + trail + after, select: [at + select[0], at + select[1]] });
  };

  // The text box grows with the text up to TEXT_BOX_MAX (60% of the window), then scrolls inside itself with its own
  // scroll bar, so a long page doesn't push the rest of the builder out of reach. The toolbar stays pinned above it.
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    // Measuring needs the box shrunk for a moment, which would shorten the page and lose its scroll position.
    const y = window.scrollY;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
    if (window.scrollY !== y) window.scrollTo({ top: y });
  }, [value, view]);

  /**
   * Insert a file's text at the cursor, replacing any selected text, as its own block (with a blank line before and
   * after): a Markdown file as it is, a Word or PDF file converted to Markdown (see file-to-markdown.ts). An HTML page
   * gets it turned into HTML. One step to undo.
   */
  const insertFile = async (file: File) => {
    setFileReport({ name: file.name, reading: true });
    let prepared: ReturnType<typeof prepareMarkdownFile>;
    let from: string;
    try {
      const converted = await fileToMarkdown(file);
      const tidied = prepareMarkdownFile(converted.markdown);
      prepared = { text: tidied.text, notes: [...converted.notes, ...tidied.notes] };
      from = converted.kind === 'word' ? 'from Word, ' : converted.kind === 'pdf' ? 'from PDF, ' : '';
    } catch (err) {
      setFileReport({ name: file.name, error: err instanceof NotInsertable ? err.message : 'The file could not be read.' });
      return;
    }
    if (!prepared.text.trim()) {
      setFileReport({ name: file.name, error: 'The file is empty.' });
      return;
    }
    const insert = isHtml ? renderLessonMarkdown(prepared.text).trimEnd() + '\n' : prepared.text;
    // In Preview there is no text box, so the file goes at the end of the page.
    // The text as it is now: reading a large file takes a moment, and the instructor may have typed meanwhile.
    const el = area.current;
    const current = el ? el.value : value;
    const s = el ? el.selectionStart : current.length;
    const e = el ? el.selectionEnd : current.length;
    const before = current.slice(0, s);
    const after = current.slice(e);
    const lead = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
    const trail = !after || after.startsWith('\n') ? '' : '\n';
    const text = before + lead + insert + trail + after;
    if (text.length > LIMITS.markdown) {
      setFileReport({
        name: file.name,
        error: `It doesn’t fit: the page would have ${text.length.toLocaleString('en-IN')} characters, and a page holds at most ${LIMITS.markdown.toLocaleString('en-IN')}. Split it across several pages.`,
      });
      return;
    }
    const at = before.length + lead.length + insert.length;
    commit({ text, select: [at, at] });
    setFileReport({ name: file.name, chars: insert.length, from, notes: prepared.notes });
  };

  const onDragOver = (e: React.DragEvent) => {
    if (disabled || !e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setDragging(true);
  };
  const onDrop = (e: React.DragEvent) => {
    setDragging(false);
    if (disabled || !e.dataTransfer.files.length) return;
    e.preventDefault();
    void insertFile(e.dataTransfer.files[0]);
  };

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
    <button key={t.title} type="button" title={tx(t.title)} onClick={() => apply(t.edit)} className={`${smallBtn} !h-7 !px-2 text-caption ${t.className ?? ''}`}>
      {tx(t.label)}
    </button>
  );

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (handleTabKey(e, TEXT_INDENT)) return;
    if (!(e.ctrlKey || e.metaKey)) return;
    const key = e.key.toLowerCase();
    // Ctrl+B, I, U; Ctrl+. superscript and Ctrl+, subscript, as in Google Docs (Ctrl+= would zoom the browser).
    const tool = key === 'b' ? tools[0] : key === 'i' ? tools[1] : key === 'u' ? tools[2] : key === '.' ? tools[3] : key === ',' ? tools[4] : null;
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
            {tools.slice(0, CODE_AFTER).map(toolButton)}
            <CodeInsert
              area={area}
              value={value}
              isHtml={isHtml}
              language={language}
              open={codeMenu}
              onOpenChange={(o) => {
                setCodeMenu(o);
                if (o) setTableMenu(false);
              }}
              onInsert={(text, at) => commit({ text, select: [at, at] })}
            />
            {tools.slice(CODE_AFTER, TABLE_AFTER).map(toolButton)}
            <span className="relative">
              <button
                type="button"
                title={tx('Insert a table')}
                aria-expanded={tableMenu}
                onClick={() => {
                  setCodeMenu(false);
                  setTableMenu((o) => !o);
                }}
                className={`${smallBtn} !h-7 !px-2 text-caption ${tableMenu ? '!bg-bg-muted' : ''}`}
              >
                {tx('Table ▾')}
              </button>
              {tableMenu && (
                <div
                  role="dialog"
                  aria-label={tx('Insert a table')}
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
                      {tx('Columns')}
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
                      {tx('Rows')}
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
                  <p className="mt-2 text-caption text-text-secondary">
                    {isHtml ? tx('Plus a heading row.') : tx('Plus a heading row. Add or remove columns and rows later from the toolbar.')}
                  </p>
                  <div className="mt-2 flex gap-2">
                    <button type="button" onClick={insertTable} className={`${smallBtn} !h-7 bg-primary !text-on-primary hover:!bg-primary-hover`}>
                      {tx('Insert')}
                    </button>
                    <button type="button" onClick={() => setTableMenu(false)} className={`${smallBtn} !h-7`}>
                      {tx('Cancel')}
                    </button>
                  </div>
                </div>
              )}
            </span>
            {inTable && (
              <span className="flex items-center gap-1 rounded-md bg-primary-subtle px-1 py-0.5" role="group" aria-label={tx('Table under the cursor')}>
                <span className="px-1 text-caption font-semibold text-primary">{tx('Table:')}</span>
                <button type="button" title={tx('Add a column to the right of the cursor')} onClick={() => editTable(addColumn)} className={`${smallBtn} !h-7 !px-2 text-caption`}>
                  {tx('+ Column')}
                </button>
                <button type="button" title={tx('Add a row below the cursor')} onClick={() => editTable(addRow)} className={`${smallBtn} !h-7 !px-2 text-caption`}>
                  {tx('+ Row')}
                </button>
                <button type="button" title={tx('Remove the cursor\'s column')} onClick={() => editTable(removeColumn)} className={`${smallBtn} !h-7 !px-2 text-caption`}>
                  {tx('− Column')}
                </button>
                <button type="button" title={tx('Remove the cursor\'s row (not the heading row)')} onClick={() => editTable(removeRow)} className={`${smallBtn} !h-7 !px-2 text-caption`}>
                  {tx('− Row')}
                </button>
              </span>
            )}
            {tools.slice(TABLE_AFTER).map(toolButton)}
            <button
              type="button"
              title={tx('Insert a Markdown, Word (.docx) or PDF file at the cursor. You can also drop the file onto the text box.')}
              onClick={() => filePicker.current?.click()}
              className={`${smallBtn} !h-7 !px-2 text-caption`}
            >
              {tx('Insert file')}
            </button>
            <input
              ref={filePicker}
              type="file"
              data-markdown-file
              accept={INSERT_FILE_ACCEPT}
              hidden
              aria-hidden="true"
              tabIndex={-1}
              onChange={(e) => {
                const file = e.target.files?.[0];
                // Cleared, so the same file can be chosen again.
                e.target.value = '';
                if (file) void insertFile(file);
              }}
            />
          </>
        )}
        <div className="ml-auto flex rounded-md border border-border bg-bg p-0.5" role="group" aria-label={tx('Editor layout')}>
          {(['write', 'split', 'preview'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`rounded px-2 py-0.5 text-caption font-semibold ${view === v ? 'bg-primary text-on-primary' : 'text-text-secondary hover:text-text'}`}
            >
              {v === 'write' ? tx('Write') : v === 'split' ? tx('Side by side') : tx('Preview')}
            </button>
          ))}
        </div>
      </div>
      {fileReport && (
        <div
          role={fileReport.error ? 'alert' : 'status'}
          className={`flex items-start gap-2 border-b border-border px-3 py-2 text-body-sm ${fileReport.error ? 'bg-danger-50 text-danger-600' : fileReport.reading ? 'bg-bg-subtle' : fileReport.notes?.length ? 'bg-amber-50' : 'bg-success-50'}`}
        >
          <div className="min-w-0 flex-1">
            {fileReport.reading ? (
              <p>
                {rich(tx, 'Reading {b}…', { b: <b>{fileReport.name}</b> })}
              </p>
            ) : fileReport.error ? (
              <p>
                {rich(tx, '{b} wasn’t inserted. {error}', { b: <b>{fileReport.name}</b>, error: tx(fileReport.error) })}
              </p>
            ) : (
              <p>
                {rich(tx, 'Inserted {b} (', { b: <b>{fileReport.name}</b> })}{fileReport.from}
                {tx('{n} characters). Undo (Ctrl+Z) takes it out again.', { n: (fileReport.chars ?? 0).toLocaleString('en-IN') })}
              </p>
            )}
            {!!fileReport.notes?.length && (
              <ul className="mt-1 list-disc pl-5 text-text">
                {fileReport.notes.map((n) => (
                  <li key={n}>{tx(n)}</li>
                ))}
              </ul>
            )}
          </div>
          <button type="button" aria-label={tx('Close this message')} title={tx('Close')} onClick={() => setFileReport(null)} className={`${smallBtn} !h-6 !px-1.5 text-caption`}>
            ×
          </button>
        </div>
      )}
      <div
        className={`grid ${view === 'split' ? 'md:grid-cols-2' : ''} ${dragging ? 'outline-2 -outline-offset-2 outline-primary outline-dashed' : ''}`}
        onDragOver={onDragOver}
        // Leaving for one of the box's own parts (the preview, the clear button) isn't leaving the box.
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setDragging(false)}
        onDrop={onDrop}
      >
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
            placeholder={
              isHtml
                ? tx('Write the page in HTML. The buttons above insert headings, lists, code, tables and tip boxes. Tab indents; Esc then Tab moves on.')
                : tx('Write the page here. Use the buttons above for headings, lists, code, tables and tip boxes. Tab indents; Esc then Tab moves on.')
            }
            className={`${input} ${TEXT_BOX_MAX} min-h-64 resize-none overflow-y-auto overscroll-contain rounded-none border-0 font-mono text-[13px] leading-6 focus:outline-none`}
          />
        )}
        {view !== 'write' && (
          <div tabIndex={0} role="region" aria-label={tx('Preview')} className={`relative ${TEXT_BOX_MAX} min-h-64 min-w-0 overflow-auto overscroll-contain rounded-b-lg bg-bg p-4 ${view === 'split' ? 'border-t border-border md:border-t-0 md:border-l' : ''}`}>
            {html ? (
              <div ref={previewBox} className="lesson-html" dangerouslySetInnerHTML={{ __html: html }} />
            ) : (
              <p className="text-body-sm text-text-secondary">{tx('The preview appears here as you write.')}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
