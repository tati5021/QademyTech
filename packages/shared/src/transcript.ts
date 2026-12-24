/**
 * Transcripts (FR-LRN-010): the text of a lesson video, from its WebVTT captions file, shown beside the course player as
 * a list of lines with their times. The list can be searched, follows the video, and a line plays the video from its
 * time. Only videos with captions have one (hosted files and streams; YouTube and Vimeo show their own).
 */

export interface TranscriptLine {
  /** When the line is spoken, in seconds. */
  start: number;
  end: number;
  text: string;
}

/** A captions file of a page's video, as the player lists it. */
export interface TranscriptSource {
  lang: string;
  label: string;
  url: string;
}

export const TRANSCRIPT_LIMITS = {
  /** The most of a captions file read: 2 MB. */
  bytes: 2 * 1024 * 1024,
  /** The most lines kept. */
  lines: 10_000,
} as const;

const TIMING = /^((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})\s+-->\s+((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})(?:\s|$)/;
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', lrm: '', rlm: '' };

/** A WebVTT time (hh:mm:ss.ttt or mm:ss.ttt) in seconds. */
export function vttSeconds(time: string): number {
  const parts = time.replace(',', '.').split(':').map(Number);
  return parts.reduce((total, n) => total * 60 + n, 0);
}

/** A cue's text as plain text: tags such as <v Name>, <i> and <00:00:01.000> taken out, entities decoded, lines joined. */
function plain(lines: string[]): string {
  return lines
    .join(' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The lines of a WebVTT file, in time order. Notes, styles and regions are skipped, as are cues with no text; a line
 * repeated in the next cue (captions that roll up) is kept once. Returns null when it is not a WebVTT file.
 */
export function parseVtt(source: string): TranscriptLine[] | null {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!/^WEBVTT(?:[ \t].*)?(?:\n|$)/.test(text)) return null;
  const lines: TranscriptLine[] = [];
  for (const block of text.split(/\n{2,}/).slice(1)) {
    const rows = block.split('\n').filter((r, i) => i > 0 || r.trim());
    const at = rows.findIndex((r) => TIMING.test(r.trim()));
    if (at < 0 || at > 1) continue; // NOTE, STYLE and REGION blocks, or a block that is not a cue
    const m = TIMING.exec(rows[at].trim())!;
    const words = plain(rows.slice(at + 1));
    if (!words) continue;
    const start = vttSeconds(m[1]);
    const end = Math.max(start, vttSeconds(m[2]));
    const last = lines.at(-1);
    if (last && last.text === words && start <= last.end + 0.5) {
      last.end = Math.max(last.end, end);
      continue;
    }
    lines.push({ start, end, text: words });
    if (lines.length >= TRANSCRIPT_LIMITS.lines) break;
  }
  return lines.sort((a, b) => a.start - b.start);
}

/** The line being spoken at `seconds`: the last one that has started, or -1 before the first. */
export function activeLine(lines: TranscriptLine[], seconds: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].start <= seconds + 0.05) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

/**
 * Text in a simple form for searching: lower case, accents taken off, spaces made single. Vowel signs of Indian
 * scripts are letters, not accents, and stay: “की” is not “का”.
 */
export function searchForm(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** The lines that hold every word searched for, in any order, ignoring case and accents: their indexes, in time order. */
export function searchTranscript(lines: TranscriptLine[], query: string): number[] {
  const words = searchForm(query).split(' ').filter(Boolean);
  if (!words.length) return [];
  const out: number[] = [];
  lines.forEach((l, i) => {
    const t = searchForm(l.text);
    if (words.every((w) => t.includes(w))) out.push(i);
  });
  return out;
}
