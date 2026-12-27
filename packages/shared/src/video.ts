import type { VideoCaptions } from './captions';
/**
 * Lesson videos (FR-LRN-001). A page's video is either
 *  - a YouTube or Vimeo link, shown in that site's own embedded player, or
 *  - a video file or stream the course hosts: an HLS stream (.m3u8, with several qualities) or a single MP4 or WebM
 *    file, played in Qademy's own player (play, pause, seek, speed 0.5x to 2x, quality, captions, full screen).
 * Captions are WebVTT files (.vtt), one per language: uploaded to Qademy (subtitles.ts) or at another address.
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

export const VIDEO_LIMITS = { url: 300, captions: 20, captionLabel: 40 } as const;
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
  if (uploadedVideoId(url)) return 'hls';
  if (!isMediaAddress(url)) return null;
  const path = new URL(url).pathname.toLowerCase();
  if (path.endsWith('.m3u8')) return 'hls';
  if (path.endsWith('.mp4') || path.endsWith('.m4v')) return 'mp4';
  if (path.endsWith('.webm')) return 'webm';
  return null;
}

/** Whether a page's video address is usable: a YouTube or Vimeo link, or a video file or stream. */
export const isVideoAddress = (url: string) => VIDEO_URL.test(url) || videoFileKind(url) !== null;

/** What to do when it is not (said by the builder and the submit checks). */
export const VIDEO_ADDRESS_HELP = 'Use a YouTube or Vimeo link, or an https address ending in .m3u8, .mp4 or .webm.';

/** Whether a lesson page's HTML shows a video the player can follow: Qademy's own player, YouTube or Vimeo. */
export const hasLessonVideo = (html: string | undefined | null) =>
  /<figure[^>]*\sclass="(?:[^"]*\s)?qv[\s"]|<iframe[^>]*\ssrc="https:\/\/(?:www\.youtube-nocookie\.com\/embed|player\.vimeo\.com\/video)\//.test(html ?? '');

const UPLOADED_SUBTITLES = /^\/media\/subtitles\/([a-f0-9]{24}\.vtt)$/;
/** The stored name of a subtitles file, and the address a page keeps for it. */
export const SUBTITLE_FILE = /^[a-f0-9]{24}\.vtt$/;
export const uploadedSubtitlesUrl = (file: string) => `/media/subtitles/${file}`;
/** The stored file of uploaded subtitles, or null when `url` is not one. */
export const uploadedSubtitles = (url: string | undefined | null): string | null => UPLOADED_SUBTITLES.exec(url ?? '')?.[1] ?? null;

/** Whether `url` is a WebVTT captions file: one uploaded to Qademy, or an address on another site. */
export const isCaptionsAddress = (url: string) => uploadedSubtitles(url) !== null || (isMediaAddress(url) && new URL(url).pathname.toLowerCase().endsWith('.vtt'));

/** Whether a video plays in Qademy's own players, so subtitles can be added: YouTube and Vimeo show their own. */
export const takesSubtitles = (url: string | undefined | null): boolean => !!url?.trim() && !VIDEO_URL.test(url.trim()) && videoFileKind(url.trim()) !== null;

/** Captions from outside or from the database: only their three texts, or an error. Whether they can be used is captionProblems. */
export function parseCaptions(raw: unknown): DraftCaption[] {
  if (raw === null || raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > VIDEO_LIMITS.captions) throw new Error(`the subtitles must be a list of at most ${VIDEO_LIMITS.captions}`);
  return raw.map((c: Record<string, unknown> | null) => {
    const text = (key: 'lang' | 'label' | 'url', max: number) => {
      const v = c?.[key];
      if (typeof v !== 'string' || v.length > max) throw new Error(`the ${key} of subtitles is not a text of at most ${max} characters`);
      return v;
    };
    return { lang: text('lang', 12), label: text('label', VIDEO_LIMITS.captionLabel), url: text('url', VIDEO_LIMITS.url) };
  });
}

/** Problems with a page's captions, as sentences; empty when they are fine. `at` names the page. */
export function captionProblems(captions: DraftCaption[], at: string): string[] {
  const out: string[] = [];
  if (captions.length > VIDEO_LIMITS.captions) out.push(`${at}: at most ${VIDEO_LIMITS.captions} captions files`);
  const langs = new Set<string>();
  captions.forEach((c, i) => {
    const where = `${at}, captions ${i + 1}`;
    if (!isCaptionsAddress(c.url)) out.push(`${where}: the captions must be a .vtt file at an https address, or a file uploaded here`);
    if (!CAPTION_LANG.test(c.lang)) out.push(`${where}: give the language as a code such as en, hi or ta-IN`);
    else if (langs.has(c.lang.toLowerCase())) out.push(`${where}: there are already captions in ${c.lang}`);
    langs.add(c.lang.toLowerCase());
    if (!c.label.trim() || c.label.trim().length > VIDEO_LIMITS.captionLabel) out.push(`${where}: give the language's name, up to ${VIDEO_LIMITS.captionLabel} characters`);
  });
  return out;
}

// ------------------------------------------------------------------------------------------------ uploaded videos

/**
 * Videos instructors upload in the course builder (FR-INS-003). The file is sent to the API in pieces of
 * VIDEO_UPLOAD.chunkBytes, up to MAX_VIDEO_UPLOAD_BYTES (4 GB); the worker then transcodes it to an HLS stream at
 * 360p, 720p and 1080p (never above the source's own height). A page refers to the stream by its site-relative address,
 * /media/videos/<id>/master.m3u8, which the web app passes to the API, so it plays in Qademy's player with the
 * quality menu, on any domain the site runs on.
 */
export const VIDEO_UPLOAD = {
  /** Size of each piece sent to the API. */
  chunkBytes: 8 * 1024 * 1024,
  /** File types accepted: what the transcoder reads (MP4 and MOV from phones and cameras, WebM, MKV, AVI). */
  extensions: ['mp4', 'm4v', 'mov', 'webm', 'mkv', 'avi'],
  /** Longest file name kept. */
  name: 200,
} as const;

/** The `accept` list for the builder's file picker. */
export const VIDEO_ACCEPT = VIDEO_UPLOAD.extensions.map((e) => `.${e}`).join(',') + ',video/*';

/** The HLS qualities made from an upload, with their video and audio bitrates (kbit/s). */
export const VIDEO_RENDITIONS = [
  { height: 360, videoKbps: 800, audioKbps: 96 },
  { height: 720, videoKbps: 2800, audioKbps: 128 },
  { height: 1080, videoKbps: 5000, audioKbps: 128 },
] as const;

/** The qualities made from a source `sourceHeight` pixels tall: those not above it, and always at least 360p. */
export function renditionsFor(sourceHeight: number): (typeof VIDEO_RENDITIONS)[number][] {
  const fit = VIDEO_RENDITIONS.filter((r) => r.height <= sourceHeight);
  return fit.length ? fit : [VIDEO_RENDITIONS[0]];
}

/** An uploaded video's id: 24 hex characters, random. */
export const VIDEO_ID = /^[a-f0-9]{24}$/;
const UPLOADED_VIDEO = /^\/media\/videos\/([a-f0-9]{24})\/master\.m3u8$/;

/** The address a page keeps for an uploaded video. It names the video and never changes; it plays through a signed one (SignedVideo). */
export const uploadedVideoUrl = (id: string) => `/media/videos/${id}/master.m3u8`;

/** The id of the uploaded video at `url`, or null when `url` is not one. */
export const uploadedVideoId = (url: string | undefined | null): string | null => UPLOADED_VIDEO.exec(url ?? '')?.[1] ?? null;

/** Where an uploaded video plays from, for someone who may watch it: a signed address, and how long it works (NFR-002). */
export interface SignedVideo {
  url: string;
  expiresInSeconds: number;
}

/** Whether a file name has an extension the transcoder accepts. */
export function isVideoUploadType(name: string): boolean {
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase();
  return !!ext && (VIDEO_UPLOAD.extensions as readonly string[]).includes(ext);
}

/** Where an uploaded video is: still arriving, being transcoded (or waiting to be), playable, or failed. */
export type VideoUploadStatus = 'UPLOADING' | 'PROCESSING' | 'READY' | 'FAILED';

/** An uploaded video, as the builder shows it. */
export interface UploadedVideo {
  id: string;
  /** The file name it was uploaded with. */
  name: string;
  /** Its size in bytes, and how much of it has arrived. */
  size: number;
  received: number;
  status: VideoUploadStatus;
  /** Transcoding progress, 0 to 100. */
  progress: number;
  /** Its length, once it has been read. */
  durationSeconds: number | null;
  /** The qualities made, such as [360, 720, 1080], once ready. */
  renditions: number[];
  /** Why it failed, for the instructor. */
  error: string | null;
  /** The address for the page's video. */
  url: string;
  /** Captions made from what is said (FR-INS-008); null where the server can't make them. */
  captions: VideoCaptions | null;
}
