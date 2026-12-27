import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseCaptions, SUBTITLE_FILE, uploadedSubtitles } from '@qademy/shared';

/**
 * Pictures people upload (profile photos, FR-ACC-005, and course thumbnails, FR-INS-005), kept on disk under UPLOADS_DIR
 * (default: ./uploads next to where the API runs). Served at /api/media/<kind>/<file>.
 * Each upload gets a new random name, so a file never changes and can be cached for good.
 */
export const uploadsDir = () => resolve(process.env.UPLOADS_DIR ?? join(process.cwd(), 'uploads'));

export const MEDIA_KINDS = ['avatars', 'courses'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

/** The only file names ever written: <owner id>-<16 hex>.webp. */
export const MEDIA_FILE = /^[a-z0-9]{1,40}-[a-f0-9]{16}\.webp$/;

export const mediaPath = (kind: MediaKind, file: string) => join(uploadsDir(), kind, file);
export const mediaUrl = (kind: MediaKind, file: string) => `/media/${kind}/${file}`;

export async function saveMedia(kind: MediaKind, ownerId: string, data: Buffer): Promise<string> {
  const file = `${ownerId.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40)}-${randomBytes(8).toString('hex')}.webp`;
  await mkdir(join(uploadsDir(), kind), { recursive: true });
  await writeFile(mediaPath(kind, file), data);
  return mediaUrl(kind, file);
}

/** Remove a file this store wrote, given its URL. Anything else (an outside URL, a made-up path) is left alone. */
export async function removeMedia(url: string | null | undefined): Promise<void> {
  const m = /^\/media\/([a-z]+)\/([^/]+)$/.exec(url ?? '');
  if (!m || !(MEDIA_KINDS as readonly string[]).includes(m[1]) || !MEDIA_FILE.test(m[2])) return;
  await rm(mediaPath(m[1] as MediaKind, m[2]), { force: true });
}

// ------------------------------------------------------------------------------------------------ lecture resources

/**
 * Files instructors attach to pages for learners to download (FR-LRN-005), under UPLOADS_DIR/resources. Each upload
 * gets a new random name (RESOURCE_FILE), so a stored file never changes; drafts and published courses refer to it
 * by that name, and who may download it is decided by the page it is on.
 */
export const resourcePath = (file: string) => join(uploadsDir(), 'resources', file);

export async function saveResource(ext: string, data: Buffer): Promise<string> {
  const file = `${randomBytes(12).toString('hex')}.${ext}`;
  await mkdir(join(uploadsDir(), 'resources'), { recursive: true });
  await writeFile(resourcePath(file), data);
  return file;
}

// ------------------------------------------------------------------------------------------------ subtitles

/** Subtitles instructors upload for lesson videos (FR-ADV-008), as WebVTT under UPLOADS_DIR/subtitles, each under a new random name (SUBTITLE_FILE). */
export const subtitlesDir = () => join(uploadsDir(), 'subtitles');
export const subtitlesPath = (file: string) => join(subtitlesDir(), file);

/** The stored file of subtitles uploaded for a promo video, when `file` is one of its `captions` (FR-ADV-008); null otherwise. */
export function promoSubtitlesFile(captions: unknown, file: string): string | null {
  if (!SUBTITLE_FILE.test(file) || !parseCaptions(captions).some((c) => uploadedSubtitles(c.url) === file)) return null;
  const path = subtitlesPath(file);
  return existsSync(path) ? path : null;
}

export async function saveSubtitles(vtt: string): Promise<string> {
  const file = `${randomBytes(12).toString('hex')}.vtt`;
  await mkdir(join(uploadsDir(), 'subtitles'), { recursive: true });
  await writeFile(subtitlesPath(file), vtt, 'utf8');
  return file;
}

// ------------------------------------------------------------------------------------------------ handed-in work

/**
 * Files learners hand in for assignments (FR-LRN-008), under UPLOADS_DIR/submissions, each under a new random name
 * (SUBMISSION_FILE). Who may download one is decided by the work it belongs to.
 */
export const submissionPath = (file: string) => join(uploadsDir(), 'submissions', file);

export async function saveSubmissionFile(ext: string, data: Buffer): Promise<string> {
  const file = `${randomBytes(12).toString('hex')}.${ext}`;
  await mkdir(join(uploadsDir(), 'submissions'), { recursive: true });
  await writeFile(submissionPath(file), data);
  return file;
}

/**
 * Camera photos from proctored exams (FR-ADV-005), under UPLOADS_DIR/exam-photos, each under a new random name
 * (EXAM_PHOTO_FILE). Shown only to the learner and the course's instructor, and deleted by the worker's daily clean-up.
 */
export const examPhotoPath = (file: string) => join(uploadsDir(), 'exam-photos', file);

export async function saveExamPhoto(data: Buffer): Promise<string> {
  const file = `${randomBytes(12).toString('hex')}.jpg`;
  await mkdir(join(uploadsDir(), 'exam-photos'), { recursive: true });
  await writeFile(examPhotoPath(file), data);
  return file;
}
export const removeExamPhotos = (files: string[]) => Promise.all(files.map((f) => rm(examPhotoPath(f), { force: true })));

export const removeSubmissionFiles = (files: string[]) => Promise.all(files.map((f) => rm(submissionPath(f), { force: true })));
