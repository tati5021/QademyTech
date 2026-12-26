/**
 * Automatic captions of uploaded videos (FR-INS-008): the worker makes them from what is said, and the instructor reads
 * and corrects them in the course builder before adding them to the lesson.
 */
import { baseLanguage, vttTime } from './subtitles';
import type { TranscriptLine } from './transcript';

export type CaptionsStatus = 'NONE' | 'QUEUED' | 'RUNNING' | 'READY' | 'FAILED';

/** How a video's automatic captions are coming along. */
export interface VideoCaptions {
  status: CaptionsStatus;
  /** 0 to 100. */
  progress: number;
  /** The language spoken, such as "en". */
  language: string | null;
  /** The subtitles file, once ready, as a page names it. */
  url: string | null;
  error: string | null;
}

/** The languages Whisper understands. */
const HEARD =
  'af am ar as az ba be bg bn bo br bs ca cs cy da de el en es et eu fa fi fo fr gl gu ha haw he hi hr ht hu hy id is it ja jw ka kk km kn ko la lb ln lo lt lv mg mi mk ml mn mr ms mt my ne nl nn no oc pa pl ps pt ro ru sa sd si sk sl sn so sq sr su sv sw ta te tg th tk tl tr tt uk ur uz vi yi yo yue zh'.split(' ');

/** The language to listen for, from a language tag: "en" for en-IN. Null when captions can't be made in it. */
export function captionLanguage(tag: string): string | null {
  const base = baseLanguage(tag);
  return HEARD.includes(base) ? base : null;
}

export const CAPTION_LINE = {
  /** The longest text of a line, in characters. */
  text: 300,
} as const;

const escaped = (text: string) => text.replace(/\s+/g, ' ').trim().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A subtitles file (WebVTT) with these lines, in time order; lines without words are left out. */
export function writeVtt(lines: TranscriptLine[]): string {
  const cues = lines
    .filter((l) => l.text.trim())
    .sort((a, b) => a.start - b.start)
    .map((l) => `${vttTime(l.start)} --> ${vttTime(Math.max(l.end, l.start + 0.1))}\n${escaped(l.text)}\n`);
  return `WEBVTT\n\n${cues.join('\n')}`;
}

/** A time someone typed (75.5, 1:15.5 or 0:01:15.5) in seconds, or null. */
export function readTime(text: string): number | null {
  const m = /^(?:(?:(\d{1,2}):)?(\d{1,3}):)?(\d{1,5}(?:[.,]\d{1,3})?)$/.exec(text.trim());
  if (!m) return null;
  const seconds = Number(m[3].replace(',', '.'));
  if (m[2] !== undefined && seconds >= 60) return null;
  if (m[1] !== undefined && Number(m[2]) >= 60) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + seconds;
}

/** A time to correct: 1:15.50, or 1:01:15.50 from an hour on. */
export function editableTime(seconds: number): string {
  const hundredths = Math.round(seconds * 100);
  const s = ((hundredths % 6000) / 100).toFixed(2).padStart(5, '0');
  const minutes = Math.floor(hundredths / 6000);
  return minutes < 60 ? `${minutes}:${s}` : `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${s}`;
}

/** What is wrong with corrected lines: the index of the first and why. */
export function captionLineProblem(lines: { start: number | null; end: number | null; text: string }[]): { line: number; problem: string } | null {
  for (const [line, l] of lines.entries()) {
    if (l.start === null || l.end === null) return { line, problem: 'write each time as minutes and seconds, such as 1:15.50' };
    if (l.end <= l.start) return { line, problem: 'the line must end after it starts' };
    if (l.text.length > CAPTION_LINE.text) return { line, problem: `a line can have at most ${CAPTION_LINE.text} characters` };
  }
  return lines.some((l) => l.text.trim()) ? null : { line: 0, problem: 'write at least one line' };
}
