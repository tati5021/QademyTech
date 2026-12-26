/**
 * Subtitles in several languages (FR-ADV-008): files instructors upload in the course builder for a lesson video, one
 * per language, as WebVTT (.vtt) or SubRip (.srt, which is turned into WebVTT). Each is stored once under a random name
 * and a page refers to it as /media/subtitles/<name>.vtt, which opens nothing by itself: the player loads it from its own
 * address (subtitles/<name>.vtt), where the API checks that the person may open a page it is on.
 */
import { COURSE_LANGUAGE_OPTIONS } from './preferences';
import { parseVtt, vttSeconds } from './transcript';

export const SUBTITLE_LIMITS = {
  /** Largest file: 2 MB, the most a transcript reads. */
  bytes: 2 * 1024 * 1024,
} as const;
export const SUBTITLE_ACCEPT = '.vtt,.srt';

export const isSubtitleType = (name: string) => /\.(?:vtt|srt)$/i.test(name);

/** What an upload gives back: the address for the page, how many lines it has and when the last one ends. */
export interface UploadedSubtitles {
  url: string;
  lines: number;
  endSeconds: number;
}

/** Videos of a course with subtitles in a language, for the course page. */
export interface SubtitleCount {
  lang: string;
  videos: number;
}

const SRT_TIMING = /^\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})/;

/** Seconds as WebVTT writes them: 01:02:03.450. */
export function vttTime(seconds: number): string {
  const ms = Math.round(seconds * 1000);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(ms / 3_600_000))}:${two(Math.floor(ms / 60_000) % 60)}:${two(Math.floor(ms / 1000) % 60)}.${String(ms % 1000).padStart(3, '0')}`;
}

/** A line of a SubRip file's text as WebVTT. */
const srtLine = (line: string) =>
  line
    .replace(/\{\\[^}]*\}/g, '') // positions such as {\an8}
    .replace(/<\/?font[^>]*>/gi, '')
    .replace(/&(?!(?:#\d+|#x[0-9a-f]+|[a-z]+);)/gi, '&amp;')
    .replace(/<(?!\/?[biu]>)/gi, '&lt;')
    .replace(/-->/g, '→');

/**
 * A subtitles file as WebVTT, or why it can't be used. SubRip files are told by their contents, so one named .vtt works
 * too. Formatting other than bold, italic and underline is left out of a SubRip file.
 */
export function readSubtitles(source: string): { vtt: string; lines: number; endSeconds: number } | { problem: string } {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\0/g, '').trimEnd();
  if (!text.trim()) return { problem: 'The file is empty.' };
  let vtt = `${text}\n`;
  if (!/^WEBVTT(?:[ \t\n]|$)/.test(text)) {
    const cues = text.split('\n');
    if (!cues.some((l) => SRT_TIMING.test(l))) return { problem: 'This is not a subtitles file. Upload a WebVTT (.vtt) or SubRip (.srt) file.' };
    vtt = `WEBVTT\n\n${cues
      .map((l) => {
        const m = SRT_TIMING.exec(l);
        return m ? `${vttTime(vttSeconds(m[1]))} --> ${vttTime(vttSeconds(m[2]))}` : srtLine(l);
      })
      .join('\n')
      .trimStart()}\n`;
  }
  const lines = parseVtt(vtt);
  if (!lines?.length) return { problem: 'The file has no lines with times, so there is nothing to show.' };
  return { vtt, lines: lines.length, endSeconds: Math.round(lines.reduce((end, l) => Math.max(end, l.end), 0)) };
}

/** The language without its region: "ta" of ta-IN. Subtitles are chosen and filtered by it. */
export const baseLanguage = (tag: string) => tag.split('-')[0].toLowerCase();

/** The one in the wanted language: the same tag, or else the same language for another region. */
export const inLanguage = <T extends { lang: string }>(list: T[], wanted: string | null | undefined): T | undefined =>
  wanted ? (list.find((x) => x.lang === wanted) ?? list.find((x) => baseLanguage(x.lang) === baseLanguage(wanted))) : undefined;

const nameIn = (locale: string, code: string) => {
  try {
    const name = new Intl.DisplayNames([locale], { type: 'language' }).of(code);
    return name && name !== code ? name : null;
  } catch {
    return null;
  }
};

/** What the player's menu calls a language: its own name, such as हिन्दी, or its English one. */
export const subtitleLabel = (code: string) => nameIn(code, code) ?? nameIn('en', code) ?? '';

/** The language a file's name says it is in: "loops.hi.srt", "loops_ta-IN.vtt" or "Loops Hindi.vtt"; "" when it doesn't say. */
export function languageOfFile(name: string): string {
  const stem = name.replace(/\.[a-z]+$/i, '');
  const known: readonly string[] = COURSE_LANGUAGE_OPTIONS;
  const code = /(?:^|[._\s-])([a-z]{2,3})(?:-([a-z]{2}))?$/i.exec(stem);
  if (code && known.includes(code[1].toLowerCase())) return code[1].toLowerCase() + (code[2] ? `-${code[2].toUpperCase()}` : '');
  const words = stem.toLowerCase().split(/[^\p{L}]+/u);
  return known.find((c) => words.includes((nameIn('en', c) ?? '').toLowerCase())) ?? '';
}
