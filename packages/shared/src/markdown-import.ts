/**
 * Inserting a Markdown file into a page in the course builder: the file's text, tidied for lesson Markdown, and notes
 * on anything in it that the course player won't show as the file's author meant.
 */
import { LIMITS } from './course-builder';

/** Files the builder offers to insert. */
export const MARKDOWN_FILE_TYPES = ['.md', '.markdown', '.txt'] as const;
/** The <input type="file"> accept list for them. */
export const MARKDOWN_FILE_ACCEPT = [...MARKDOWN_FILE_TYPES, 'text/markdown', 'text/plain'].join(
  ',',
);
/** The largest file read: a page holds at most LIMITS.markdown characters, and a character takes up to 4 bytes. */
export const MARKDOWN_FILE_MAX_BYTES = LIMITS.markdown * 4;

export const isMarkdownFileName = (name: string) =>
  MARKDOWN_FILE_TYPES.some((ext) => name.toLowerCase().endsWith(ext));

export interface PreparedMarkdown {
  /** The text to insert. */
  text: string;
  /** Things the instructor should know about, one sentence each; empty when nothing needs saying. */
  notes: string[];
}

/** <sup>, <sub> and <u> around a short run of text with no space at either end, on one line. */
const INLINE_TAG = /<(sup|sub|u)>(\S(?:[^<\n]*?\S)?)<\/\1>/gi;
/** Code blocks in these languages are drawings the player can't draw (Mermaid it can), so it shows them as code. */
const UNDRAWN_DIAGRAMS = ['plantuml', 'puml', 'dot', 'graphviz', 'd2'];
const MARK: Record<string, [string, string]> = {
  sup: ['^', '^'],
  sub: ['~', '~'],
  u: ['++', '++'],
};

/**
 * Which lines are inside ``` or ~~~ code blocks (left exactly as they are), and the language named on each block's
 * opening line ("mermaid", "python", or "" for none).
 */
function codeBlocks(lines: string[]): { inCode: boolean[]; languages: string[] } {
  const inCode: boolean[] = [];
  const languages: string[] = [];
  let fence: string | null = null;
  for (const line of lines) {
    const m = /^\s{0,3}(`{3,}|~{3,})\s*([^\s`]*)/.exec(line);
    if (fence) {
      inCode.push(true);
      if (m && m[1][0] === fence[0] && m[1].length >= fence.length && !m[2]) fence = null;
    } else if (m) {
      inCode.push(true);
      fence = m[1];
      languages.push(m[2].toLowerCase());
    } else inCode.push(false);
  }
  return { inCode, languages };
}

/**
 * Tidies a Markdown file's text for a lesson page:
 * - a byte-order mark, Windows line endings and YAML front matter (--- … --- at the top) are removed;
 * - <sup>x</sup>, <sub>x</sub> and <u>x</u> become the page's own ^x^, ~x~ and ++x++, outside code;
 * - runs of more than two blank lines become one, and the text ends with a single line break.
 *
 * It notes what the player can't show: diagram code other than Mermaid, such as PlantUML (shown as code; Mermaid is
 * drawn as a picture), images with a local path (not
 * shown; pages link images by https:// address), and other HTML tags (shown as text).
 */
export function prepareMarkdownFile(raw: string): PreparedMarkdown {
  let text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const front = /^---\n[\s\S]*?\n(?:---|\.\.\.)\n/.exec(text);
  if (front) text = text.slice(front[0].length);

  const lines = text.split('\n');
  const { inCode, languages } = codeBlocks(lines);
  const notes: string[] = [];
  const diagrams = languages.filter((l) => UNDRAWN_DIAGRAMS.includes(l)).length;
  let localImages = 0;
  const tags = new Set<string>();
  for (let i = 0; i < lines.length; i++) {
    if (inCode[i]) continue;
    lines[i] = lines[i].replace(INLINE_TAG, (_, tag: string, inner: string) => {
      const [open, close] = MARK[tag.toLowerCase()];
      return open + inner + close;
    });
    for (const m of lines[i].matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]+)/g))
      if (!/^https?:\/\//i.test(m[1])) localImages++;
    // HTML tags outside `inline code`.
    for (const m of lines[i].replace(/`[^`]*`/g, '').matchAll(/<\/?([a-z][a-z0-9-]*)\b[^>]*>/gi))
      tags.add(m[1].toLowerCase());
  }
  text =
    lines
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/^\n+/, '')
      .trimEnd() + '\n';

  if (diagrams) {
    notes.push(
      `${diagrams === 1 ? 'A diagram' : `${diagrams} diagrams`} written as PlantUML or Graphviz code will show as code, not as a picture: only Mermaid diagrams are drawn. Rewrite ${diagrams === 1 ? 'it' : 'them'} in Mermaid, or use an image.`,
    );
  }
  if (localImages) {
    notes.push(
      `${localImages === 1 ? 'An image uses' : `${localImages} images use`} a file path instead of an https:// address, so ${localImages === 1 ? 'it' : 'they'} won’t show. Upload the image somewhere public and use its address.`,
    );
  }
  if (tags.size) {
    notes.push(
      `HTML tags (${[...tags]
        .sort()
        .map((t) => `<${t}>`)
        .join(', ')}) show as plain text on the page. Use the toolbar’s formatting instead.`,
    );
  }
  return { text, notes };
}

// ------------------------------------------------------------------------------------------------ Word and PDF files

/** What kind of file Insert file can take: Markdown (or plain text), Word (.docx) or PDF. */
export type InsertableKind = 'markdown' | 'word' | 'pdf';

const KIND_BY_EXTENSION: Record<string, InsertableKind> = { '.md': 'markdown', '.markdown': 'markdown', '.txt': 'markdown', '.docx': 'word', '.pdf': 'pdf' };

/** The kind of file a name says it is, or null for a file Insert file can't take. */
export function insertableKind(name: string): InsertableKind | null {
  const lower = name.toLowerCase();
  const ext = Object.keys(KIND_BY_EXTENSION).find((e) => lower.endsWith(e));
  return ext ? KIND_BY_EXTENSION[ext] : null;
}

/** The <input type="file"> accept list for Insert file. */
export const INSERT_FILE_ACCEPT = [
  ...Object.keys(KIND_BY_EXTENSION),
  'text/markdown',
  'text/plain',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
].join(',');

/** The largest Word or PDF file read (pictures make them large; only their text is used). */
export const DOCUMENT_FILE_MAX_BYTES = 25 * 1024 * 1024;

/**
 * The parts of a Turndown service (HTML → Markdown, https://github.com/mixmark-io/turndown) that addLessonRules uses,
 * so this package doesn't depend on it.
 */
type TagName = keyof HTMLElementTagNameMap;
export interface TurndownLike {
  addRule(key: string, rule: { filter: TagName | TagName[] | ((node: HTMLElement) => boolean); replacement: (content: string, node: HTMLElement) => string }): unknown;
  turndown(html: string): string;
}

/** Options for a Turndown service that writes lesson Markdown. */
export const TURNDOWN_OPTIONS = {
  headingStyle: 'atx',
  hr: '---',
  bulletListMarker: '-',
  codeBlockStyle: 'fenced',
  emDelimiter: '_',
  strongDelimiter: '**',
} as const;

/** mammoth's style map for Word → HTML: underline and strikethrough kept (mammoth leaves underline out by default). */
export const WORD_STYLE_MAP = ['u => u', 'strike => s'];

/** Text wrapped in a lesson mark (^x^, ~x~, ++x++), if it can be: on one line, with no space at either end. */
const marked = (open: string, close: string, content: string) => {
  const inner = content.trim();
  return inner && !inner.includes('\n') ? `${content.match(/^\s*/)![0]}${open}${inner}${close}${content.match(/\s*$/)![0]}` : content;
};

/**
 * Teaches a Turndown service lesson Markdown's extras, for HTML converted from a Word file:
 * - <sup>, <sub>, <u>/<ins> and <s>/<del>/<strike> become ^x^, ~x~, ++x++ and ~~x~~;
 * - every table becomes a Markdown table, its first row the heading row (Word tables have no heading cells);
 * - pictures are left out unless they have an https:// address (Word's are inside the file);
 * - links to Word's footnotes, which go nowhere on a page, keep only their text;
 * - list items start "- " or "1. ", as the editor's own lists do (Turndown's own put three spaces after the marker).
 */
export function addLessonRules(td: TurndownLike): TurndownLike {
  td.addRule('listItem', {
    filter: 'li',
    replacement: (content, node) => {
      const list = node.parentNode as HTMLElement | null;
      const start = Number(list?.getAttribute('start')) || 1;
      const prefix = list?.nodeName === 'OL' ? `${start + Array.prototype.indexOf.call(list.children, node)}. ` : '- ';
      const body = content.replace(/^\n+/, '').replace(/\n+$/, '\n').replace(/\n/gm, `\n${' '.repeat(prefix.length)}`);
      return prefix + body + (node.nextSibling && !/\n$/.test(body) ? '\n' : '');
    },
  });
  td.addRule('superscript', { filter: 'sup', replacement: (c) => marked('^', '^', c) });
  td.addRule('subscript', { filter: 'sub', replacement: (c) => marked('~', '~', c) });
  td.addRule('underline', { filter: ['u', 'ins'], replacement: (c) => marked('++', '++', c) });
  td.addRule('strikethrough', { filter: (node) => ['S', 'DEL', 'STRIKE'].includes(node.nodeName), replacement: (c) => marked('~~', '~~', c) });
  td.addRule('image', {
    filter: 'img',
    replacement: (_c, node) => {
      const src = node.getAttribute('src') ?? '';
      return /^https:\/\//i.test(src) ? `![${(node.getAttribute('alt') ?? '').replace(/[[\]]/g, '')}](${src})` : '';
    },
  });
  td.addRule('footnoteLink', {
    filter: (node) => node.nodeName === 'A' && /^#(footnote|endnote)/.test(node.getAttribute('href') ?? ''),
    replacement: (c) => (c.trim() === '↑' ? '' : c),
  });
  td.addRule('table', {
    filter: 'table',
    replacement: (_c, node) => {
      // Plain DOM calls only: Turndown also runs on a minimal DOM outside the browser.
      const kids = (el: Node) => Array.prototype.slice.call(el.childNodes) as HTMLElement[];
      const rows = kids(node).flatMap((k) => (k.nodeName === 'TR' ? [k] : /^T(HEAD|BODY|FOOT)$/.test(k.nodeName) ? kids(k).filter((r) => r.nodeName === 'TR') : []));
      const cells = rows.map((tr) =>
        kids(tr)
          .filter((c) => c.nodeName === 'TD' || c.nodeName === 'TH')
          .map((c) => td.turndown(c.innerHTML).replace(/\s*\n+\s*/g, ' ').replace(/\|/g, '\\|').trim()),
      );
      const width = Math.max(0, ...cells.map((r) => r.length));
      if (!width) return '';
      const line = (r: string[]) => `| ${Array.from({ length: width }, (_, i) => r[i] ?? '').join(' | ')} |`;
      return `\n\n${[line(cells[0]), line(Array(width).fill('---')), ...cells.slice(1).map(line)].join('\n')}\n\n`;
    },
  });
  return td;
}

/** A run of text on a PDF page: its position (from the bottom left, in points), width and font size. */
export interface PdfTextItem {
  text: string;
  x: number;
  y: number;
  width: number;
  size: number;
}

const BULLET = /^[•◦▪▫●○■□‣⁃∙·\-–*]\s+/;
const NUMBERED = /^(\d{1,3}|[a-z])[.)]\s+/;

/**
 * Rebuilds a PDF's text as lesson Markdown from where its runs of text sit on each page. A PDF keeps text, not
 * structure, so this guesses:
 * - lines: runs at the same height, left to right, with a space where there is a gap;
 * - paragraphs: lines close together are joined (a word broken with a hyphen at a line end is put back together);
 * - headings: lines in a larger size than the body text (the largest #, the next ##, any larger ones ###);
 * - lists: lines that start with a bullet or a number;
 * - page numbers, and lines repeated at the top or bottom of most pages (running headers and footers), are left out.
 */
export function pdfTextToMarkdown(pages: PdfTextItem[][]): string {
  type Line = { text: string; size: number; y: number; gapAbove: number };
  const pageLines: Line[][] = pages.map((items) => {
    const sorted = items.filter((i) => i.text.trim()).sort((a, b) => b.y - a.y || a.x - b.x);
    const lines: { y: number; size: number; items: PdfTextItem[] }[] = [];
    for (const item of sorted) {
      const line = lines.find((l) => Math.abs(l.y - item.y) < Math.max(l.size, item.size) * 0.5);
      if (line) {
        line.items.push(item);
        line.size = Math.max(line.size, item.size);
      } else lines.push({ y: item.y, size: item.size, items: [item] });
    }
    lines.sort((a, b) => b.y - a.y);
    return lines.map((l, i) => {
      const runs = l.items.sort((a, b) => a.x - b.x);
      let text = '';
      let end = -Infinity;
      for (const r of runs) {
        const gap = r.x - end;
        if (text && gap > r.size * 0.2 && !/\s$/.test(text) && !/^\s/.test(r.text)) text += ' ';
        text += r.text;
        end = r.x + r.width;
      }
      return { text: text.replace(/\s+/g, ' ').trim(), size: Math.round(l.size * 10) / 10, y: l.y, gapAbove: i ? lines[i - 1].y - l.y : Infinity };
    });
  });

  // Running headers and footers: the same text first or last on most pages (of 3 or more).
  const repeated = new Set<string>();
  if (pages.length >= 3) {
    const seen = new Map<string, number>();
    for (const lines of pageLines) {
      for (const t of new Set([lines[0]?.text, lines[lines.length - 1]?.text].filter(Boolean) as string[])) {
        const key = t.replace(/\d+/g, '#');
        seen.set(key, (seen.get(key) ?? 0) + 1);
      }
    }
    for (const [key, n] of seen) if (n >= Math.ceil(pages.length / 2)) repeated.add(key);
  }
  const lines = pageLines.flatMap((ls) => ls.filter((l, i) => !/^\d{1,4}$/.test(l.text) && !((i === 0 || i === ls.length - 1) && repeated.has(l.text.replace(/\d+/g, '#')))));
  if (!lines.length) return '';

  // The body size: the size most of the text is in. Larger sizes are headings, the largest first.
  const chars = new Map<number, number>();
  for (const l of lines) chars.set(l.size, (chars.get(l.size) ?? 0) + l.text.length);
  const body = [...chars].sort((a, b) => b[1] - a[1])[0][0];
  const headingSizes = [...new Set(lines.map((l) => l.size).filter((s) => s >= body * 1.15))].sort((a, b) => b - a);
  const level = (size: number) => '#'.repeat(Math.min(3, headingSizes.indexOf(size) + 1));

  const blocks: string[] = [];
  let paragraph: string[] = [];
  let last: Line | null = null;
  const flush = () => {
    if (paragraph.length) blocks.push(paragraph.join(' '));
    paragraph = [];
  };
  for (const l of lines) {
    if (headingSizes.includes(l.size)) {
      flush();
      // A heading that runs onto a second line continues the one before.
      if (last && headingSizes.includes(last.size) && last.size === l.size && l.gapAbove < l.size * 1.6) blocks[blocks.length - 1] += ` ${l.text}`;
      else blocks.push(`${level(l.size)} ${l.text}`);
    } else if (BULLET.test(l.text) || NUMBERED.test(l.text)) {
      flush();
      const item = BULLET.test(l.text) ? `- ${l.text.replace(BULLET, '')}` : l.text.replace(NUMBERED, (m, n: string) => (/\d/.test(n) ? `${n}. ` : `- `));
      // List items stay together; a blank line only before the first.
      if (blocks.length && /^(- |\d+\. )/.test(blocks[blocks.length - 1].split('\n').pop()!) && l.gapAbove < l.size * 2) blocks[blocks.length - 1] += `\n${item}`;
      else blocks.push(item);
    } else if (last && !headingSizes.includes(last.size) && l.gapAbove < l.size * 1.7 && (paragraph.length || /^(- |\d+\. )/.test(blocks[blocks.length - 1]?.split('\n').pop() ?? ''))) {
      // The next line of a paragraph, or of the list item above.
      if (paragraph.length) paragraph.push(l.text);
      else blocks[blocks.length - 1] += ` ${l.text}`;
    } else {
      flush();
      paragraph.push(l.text);
    }
    last = l;
  }
  flush();
  return blocks.join('\n\n').replace(/(\w)- (?=[a-z])/g, '$1') + '\n';
}
