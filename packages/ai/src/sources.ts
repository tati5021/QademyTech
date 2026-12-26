import { createHash } from 'node:crypto';
import { hasLessonVideo, parseVtt } from '@qademy/shared';

/** A piece of a page: a few sentences of its text, or half a minute or so of what its video says. */
export interface Passage {
  text: string;
  /** When it is said in the page's video; null for the page's text. */
  seconds: number | null;
}
export interface PageSource {
  pageId: string;
  title: string;
  lesson: string;
  hasVideo: boolean;
  passages: Passage[];
}
/** What is read of a page of a course package. */
export interface SourcePage {
  pageId: string;
  title: string;
  lesson: string;
  html: string;
}

const PASSAGE_CHARS = 700;
const PASSAGE_SECONDS = 40;
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”' };

/** A page's HTML as lines of text. */
export function plainLines(html: string): string[] {
  return html
    .replace(/<(script|style|figure class="qv")\b[\s\S]*?<\/(?:script|style|figure)>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(?:p|div|li|h[1-6]|tr|pre|blockquote|dd|dt|table|ul|ol)>/gi, '\n')
    .replace(/<\/t[dh]>/gi, ' | ')
    .replace(/<[^>]+>/g, '')
    .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (whole, dec, hex, name) => {
      const code = dec ? Number(dec) : hex ? parseInt(hex, 16) : 0;
      return code ? (code <= 0x10ffff ? String.fromCodePoint(code) : whole) : (ENTITIES[name?.toLowerCase()] ?? whole);
    })
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .filter((l) => l.trim());
}

function textPassages(html: string): Passage[] {
  const out: Passage[] = [];
  let text = '';
  const flush = () => {
    if (text.trim()) out.push({ text: text.trim(), seconds: null });
    text = '';
  };
  for (const line of plainLines(html)) {
    if (text && text.length + line.length > PASSAGE_CHARS) flush();
    // A very long line is cut at spaces, so that no passage is enormous.
    for (let rest = line; rest; ) {
      if (rest.length <= PASSAGE_CHARS) {
        text += `${rest}\n`;
        break;
      }
      const at = rest.lastIndexOf(' ', PASSAGE_CHARS);
      const cut = at > 0 ? at : PASSAGE_CHARS;
      text += rest.slice(0, cut);
      flush();
      rest = rest.slice(cut).trimStart();
    }
  }
  flush();
  return out;
}

function spokenPassages(vtt: string): Passage[] {
  const out: Passage[] = [];
  for (const line of parseVtt(vtt) ?? []) {
    const last = out.at(-1);
    const words = line.text.replace(/\s+/g, ' ').trim();
    if (!words) continue;
    if (last && line.start - last.seconds! < PASSAGE_SECONDS && last.text.length + words.length < PASSAGE_CHARS) last.text += ` ${words}`;
    else out.push({ text: words, seconds: Math.floor(line.start) });
  }
  return out;
}

/** What can be read of a page: what its video says, from the subtitles stored on Qademy in the course's language, then its text. */
export function pageSource(page: SourcePage, language: string, readSubtitles: (file: string) => string | null): PageSource {
  const figure = /<figure class="qv"[\s\S]*?<\/figure>/.exec(page.html)?.[0] ?? '';
  const files = [...figure.matchAll(/<track kind="subtitles" src="subtitles\/([^"]+)" srclang="([^"]*)"/g)].map(([, file, lang]) => ({ file, lang }));
  const file = files.find((f) => f.lang.split('-')[0] === language) ?? files[0];
  const vtt = file ? readSubtitles(file.file) : null;
  return {
    pageId: page.pageId,
    title: page.title,
    lesson: page.lesson,
    hasVideo: hasLessonVideo(page.html),
    passages: [...(vtt ? spokenPassages(vtt) : []), ...textPassages(page.html)],
  };
}

export const sourceLength = (page: PageSource) => page.passages.reduce((n, p) => n + p.text.length, 0);
/** Changes when what is read of the page changes. */
export const sourceHash = (page: PageSource) => createHash('sha256').update(JSON.stringify([page.title, page.passages])).digest('hex').slice(0, 32);
