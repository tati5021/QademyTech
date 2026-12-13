/**
 * Lesson videos (FR-LRN-001). A page's video is either
 *  - a YouTube or Vimeo link, shown in that site's own embedded player, or
 *  - a video file or stream the course hosts: an HLS stream (.m3u8, with several qualities) or a single MP4 or WebM
 *    file, played in Qademy's own player (play, pause, seek, speed 0.5x to 2x, quality, captions, full screen).
 * Captions are WebVTT files (.vtt), one per language.
 *
 * Addresses must use https. Outside production, http://localhost and http://127.0.0.1 are allowed too, so videos can
 * be tried (and tested) from a local server.
 */

/** YouTube and Vimeo links (shown as an embedded player). */
export const VIDEO_URL = /^https:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=[\w-]{6,}|youtu\.be\/[\w-]{6,}|vimeo\.com\/\d+)/;

export type VideoKind = 'hls' | 'mp4' | 'webm';

export interface DraftCaption {
  /** A language tag such as en, hi or ta-IN. */
  lang: string;
  /** What the captions menu shows, such as English or हिन्दी. */
  label: string;
  /** The WebVTT file. */
  url: string;
}

export const VIDEO_LIMITS = { url: 300, captions: 5, captionLabel: 40 } as const;
export const CAPTION_LANG = /^[a-z]{2,3}(?:-[A-Za-z]{2,4})?$/;

const isProduction = () => typeof process !== 'undefined' && process.env?.NODE_ENV === 'production';
const SAFE = /^[^\s"'<>\\`]+$/;

/** Whether `url` is an address a lesson may load a video or captions file from (https, or a local server outside production). */
export function isMediaAddress(url: string): boolean {
  if (!SAFE.test(url) || url.length > VIDEO_LIMITS.url) return false;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.username || u.password) return false;
  if (u.protocol === 'https:') return true;
  return u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1') && !isProduction();
}

/** The kind of a video file or stream address, from its extension; null for anything else (including YouTube and Vimeo). */
export function videoFileKind(url: string): VideoKind | null {
  if (!isMediaAddress(url)) return null;
  const path = new URL(url).pathname.toLowerCase();
  if (path.endsWith('.m3u8')) return 'hls';
  if (path.endsWith('.mp4') || path.endsWith('.m4v')) return 'mp4';
  if (path.endsWith('.webm')) return 'webm';
  return null;
}

/** Whether a page's video address is usable: a YouTube or Vimeo link, or a video file or stream. */
export const isVideoAddress = (url: string) => VIDEO_URL.test(url) || videoFileKind(url) !== null;

/** Whether `url` is a WebVTT captions file address. */
export const isCaptionsAddress = (url: string) => isMediaAddress(url) && new URL(url).pathname.toLowerCase().endsWith('.vtt');

/** Problems with a page's captions, as sentences; empty when they are fine. `at` names the page. */
export function captionProblems(captions: DraftCaption[], at: string): string[] {
  const out: string[] = [];
  if (captions.length > VIDEO_LIMITS.captions) out.push(`${at}: at most ${VIDEO_LIMITS.captions} captions files`);
  const langs = new Set<string>();
  captions.forEach((c, i) => {
    const where = `${at}, captions ${i + 1}`;
    if (!isCaptionsAddress(c.url)) out.push(`${where}: the captions must be a .vtt file at an https address`);
    if (!CAPTION_LANG.test(c.lang)) out.push(`${where}: give the language as a code such as en, hi or ta-IN`);
    else if (langs.has(c.lang.toLowerCase())) out.push(`${where}: there are already captions in ${c.lang}`);
    langs.add(c.lang.toLowerCase());
    if (!c.label.trim() || c.label.trim().length > VIDEO_LIMITS.captionLabel) out.push(`${where}: give the language's name, up to ${VIDEO_LIMITS.captionLabel} characters`);
  });
  return out;
}
