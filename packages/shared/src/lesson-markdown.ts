/**
 * Lesson Markdown → the HTML Qademy's course player shows. Used by the course builder's preview (web) and when a course
 * is published (API), so what the instructor sees is what learners get.
 *
 * Markdown with tables (GitHub style), plus:
 *   ++text++                underline
 *   x^2^  H~2~O             superscript and subscript (no space just inside the marks; ~~text~~ is still strikethrough)
 *   ::: tip Title … :::     a callout box (tip, warn or note), as the player styles them
 *   ::: center … :::        aligned text (left, center, right, justify)
 *   ```output … ```         program output (the player's grey output block)
 *   ```mermaid … ```        a diagram, drawn as a picture in the player and the builder's preview (see diagramHtml)
 *
 * Raw HTML in the text is shown as text, never run, and only http(s), mailto and in-page links are kept.
 */
import { Marked, type Tokens } from 'marked';
import { CAPTION_LANG, isCaptionsAddress, uploadedSubtitles, videoFileKind, type DraftCaption } from './video';

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c]);

/** Code blocks in these languages are drawn as pictures. */
export const DIAGRAM_LANGUAGES = ['mermaid'];

/**
 * A diagram written as code: <figure class="diagram diagram-mermaid"> holding the code in <div class="diagram-src">.
 * The course player (js/diagrams.js in its templates) and the builder's preview draw it as a picture with Mermaid; until
 * then, and wherever Mermaid can't load, the code shows as it is. Classes only, so lesson HTML pages keep them too.
 */
export const diagramHtml = (language: string, code: string) =>
  `<figure class="diagram diagram-${language}" aria-label="Diagram"><div class="diagram-src">${escapeHtml(code.trimEnd())}</div></figure>\n`;

const safeUrl = (href: string) => /^(https?:|mailto:|#)/i.test(href.trim());

const underline = {
  name: 'underline',
  level: 'inline' as const,
  start: (src: string) => src.indexOf('++'),
  tokenizer(this: { lexer: { inlineTokens(src: string): Tokens.Generic[] } }, src: string) {
    const m = /^\+\+(?=\S)([\s\S]*?\S)\+\+/.exec(src);
    if (m) return { type: 'underline', raw: m[0], tokens: this.lexer.inlineTokens(m[1]) };
    return undefined;
  },
  renderer(this: { parser: { parseInline(tokens: Tokens.Generic[]): string } }, token: Tokens.Generic) {
    return `<u>${this.parser.parseInline(token.tokens ?? [])}</u>`;
  },
};

/**
 * x^2^ and H~2~O. The text between the marks can't start or end with a space or cross a line, so a lone ^ or ~
 * (2^10 on its own, ~5 minutes) stays as it is. A single ~ is taken here before GFM's strikethrough sees it;
 * ~~text~~ is left to GFM.
 */
const raised = (name: 'superscript' | 'subscript', mark: '^' | '~', tag: 'sup' | 'sub') => ({
  name,
  level: 'inline' as const,
  start: (src: string) => src.indexOf(mark),
  tokenizer(this: { lexer: { inlineTokens(src: string): Tokens.Generic[] } }, src: string) {
    const m = (mark === '^' ? /^\^(?=\S)([^^\n]*?\S)\^/ : /^~(?!~)(?=\S)([^~\n]*?\S)~(?!~)/).exec(src);
    if (m) return { type: name, raw: m[0], tokens: this.lexer.inlineTokens(m[1]) };
    return undefined;
  },
  renderer(this: { parser: { parseInline(tokens: Tokens.Generic[]): string } }, token: Tokens.Generic) {
    return `<${tag}>${this.parser.parseInline(token.tokens ?? [])}</${tag}>`;
  },
});

const marked = new Marked({
  gfm: true,
  breaks: false,
  extensions: [underline, raised('superscript', '^', 'sup'), raised('subscript', '~', 'sub')],
  renderer: {
    html: ({ text }) => escapeHtml(text),
    link({ href, title, tokens }) {
      const text = this.parser.parseInline(tokens);
      if (!safeUrl(href)) return text;
      const external = /^https?:/i.test(href);
      return `<a href="${escapeHtml(href)}"${title ? ` title="${escapeHtml(title)}"` : ''}${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${text}</a>`;
    },
    image({ href, title, text }) {
      if (!/^https:/i.test(href)) return escapeHtml(text);
      return `<figure><img src="${escapeHtml(href)}" alt="${escapeHtml(text)}" loading="lazy">${title ? `<figcaption>${escapeHtml(title)}</figcaption>` : ''}</figure>`;
    },
    code({ text, lang }) {
      const language = (lang ?? '').trim().split(/\s+/)[0].toLowerCase();
      if (language === 'output') return `<pre class="out"><code>${escapeHtml(text)}</code></pre>\n`;
      if (DIAGRAM_LANGUAGES.includes(language)) return diagramHtml(language, text);
      return `<pre><code${language ? ` class="language-${escapeHtml(language)}"` : ''}>${escapeHtml(text)}</code></pre>\n`;
    },
  },
});

const OPEN = /^ {0,3}:::[ \t]*(tip|warn|note|left|center|right|justify)\b[ \t]*(.*?)[ \t]*\r?$/i;
const CLOSE = /^ {0,3}:::[ \t]*\r?$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;

/** Renders one block of Markdown (no ::: containers). */
const block = (md: string) => marked.parse(md, { async: false }) as string;

/** Lesson Markdown → HTML. */
export function renderLessonMarkdown(markdown: string): string {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  let out = '';
  let buf: string[] = [];
  let fence: string | null = null;
  let open: { kind: string; title: string; lines: string[] } | null = null;
  const flush = () => {
    if (buf.length) out += block(buf.join('\n'));
    buf = [];
  };
  for (const line of lines) {
    const target = open ? open.lines : buf;
    if (fence) {
      target.push(line);
      const end = new RegExp(`^ {0,3}${fence[0] === '`' ? '`' : '~'}{${fence.length},}[ \\t]*$`);
      if (end.test(line)) fence = null;
      continue;
    }
    const f = FENCE.exec(line);
    if (f) {
      fence = f[1];
      target.push(line);
      continue;
    }
    const o: RegExpExecArray | null = open ? null : OPEN.exec(line);
    if (o) {
      flush();
      open = { kind: o[1].toLowerCase(), title: o[2], lines: [] };
      continue;
    }
    if (open && CLOSE.test(line)) {
      out += container(open.kind, open.title, open.lines.join('\n'));
      open = null;
      continue;
    }
    target.push(line);
  }
  if (open) out += container(open.kind, open.title, open.lines.join('\n'));
  flush();
  return out.trim();
}

function container(kind: string, title: string, body: string): string {
  const inner = block(body);
  if (kind === 'tip' || kind === 'warn' || kind === 'note') {
    const cls = kind === 'note' ? 'callout' : `callout ${kind}`;
    const heading = title ? `<b>${marked.parseInline(title, { async: false }) as string}</b>` : '';
    // The player's callouts put the bold title and the text side by side in one box; single paragraphs are unwrapped.
    const text = /^<p>[\s\S]*<\/p>$/.test(inner.trim()) && inner.trim().split('<p>').length === 2 ? inner.trim().slice(3, -4) : inner;
    return `<div class="${cls}">${heading}${text}</div>\n`;
  }
  return `<div style="text-align:${kind}">${inner}</div>\n`;
}

/** One line of Markdown (a quiz choice): inline formatting only. */
export function renderInlineMarkdown(markdown: string): string {
  return marked.parseInline(markdown, { async: false }) as string;
}

/** A YouTube or Vimeo link → the embedded player's address, or null. */
export function videoEmbedUrl(url: string): string | null {
  const yt = /^https:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{6,})/.exec(url);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`;
  const vimeo = /^https:\/\/(?:www\.)?vimeo\.com\/(\d+)/.exec(url);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`;
  return null;
}

/**
 * A video file or stream for Qademy's own player (FR-LRN-001). Without the player script it is a plain <video> with
 * the browser's controls (MP4 and WebM play everywhere, HLS in Safari); the course player's qademy-video.js turns it
 * into the full player, with HLS through hls.js where the browser can't play it itself.
 */
export function videoFileHtml(url: string, title: string, captions: DraftCaption[] = []): string {
  const kind = videoFileKind(url);
  if (!kind) return '';
  const type = kind === 'hls' ? 'application/vnd.apple.mpegurl' : `video/${kind}`;
  // Only complete captions are shown (a draft may still have a half-filled row).
  captions = captions.filter((c) => CAPTION_LANG.test(c.lang) && c.label.trim() && isCaptionsAddress(c.url));
  const tracks = captions
    .map((c, i) => `<track kind="subtitles" src="${escapeHtml(uploadedSubtitles(c.url) ? `subtitles/${uploadedSubtitles(c.url)}` : c.url)}" srclang="${escapeHtml(c.lang)}" label="${escapeHtml(c.label.trim())}"${i === 0 ? ' data-default' : ''}>`)
    .join('');
  return (
    `<figure class="qv" data-kind="${kind}" data-src="${escapeHtml(url)}" data-title="${escapeHtml(title)}">` +
    // Uploaded subtitles load from the player's own address, which checks who may read them (FR-ADV-008).
    // Streams (fetched by hls.js) and captions files from another site need CORS; a plain file does not, so it isn't asked for.
    `<video controls preload="metadata" playsinline${kind === 'hls' || captions.some((c) => !uploadedSubtitles(c.url)) ? ' crossorigin="anonymous"' : ''} aria-label="${escapeHtml(`Video: ${title}`)}">` +
    `<source src="${escapeHtml(url)}" type="${type}">${tracks}</video></figure>\n`
  );
}

/** The HTML of a whole text, code or lab page: its video (if any) and then its text. */
export function renderPageHtml(page: { markdown: string; videoUrl?: string; captions?: DraftCaption[]; title: string }): string {
  const embed = page.videoUrl ? videoEmbedUrl(page.videoUrl) : null;
  const video = embed
    ? `<div style="position:relative;aspect-ratio:16/9;margin:0 0 1em"><iframe src="${escapeHtml(embed)}" title="${escapeHtml(page.title)}" style="position:absolute;inset:0;width:100%;height:100%;border:0" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe></div>\n`
    : page.videoUrl
      ? videoFileHtml(page.videoUrl, page.title, page.captions)
      : '';
  return video + renderLessonMarkdown(page.markdown);
}

// ------------------------------------------------------------------------------------------------ lesson HTML

/** Tags allowed in lesson HTML (pages of courses imported from lesson packages). The API sanitizes to this list. */
export const LESSON_HTML_TAGS = [
  'p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'b', 'strong', 'i', 'em', 'u', 's', 'sub', 'sup', 'small', 'mark',
  'code', 'pre', 'kbd', 'samp', 'var', 'span', 'div', 'blockquote', 'ul', 'ol', 'li', 'dl', 'dt', 'dd',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col', 'figure', 'figcaption',
  'a', 'img', 'details', 'summary',
  'svg', 'g', 'defs', 'marker', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan', 'title', 'desc',
];
const NOT_A_TAG = new RegExp(`<(?!/?(?:${LESSON_HTML_TAGS.join('|')})(?=[\\s/>])|!--)`, 'gi');

/**
 * Escape every "<" that doesn't start an allowed tag. Lesson HTML often has C++ such as vector<int> or Grid<char, 3>
 * written straight into the text: browsers would take it for an unknown tag and hide it.
 */
export const escapeStrayBrackets = (html: string) => html.replace(NOT_A_TAG, '&lt;');
