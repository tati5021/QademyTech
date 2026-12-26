import { randomBytes } from 'node:crypto';
import { mkdir, open, rm, truncate } from 'node:fs/promises';
import { join } from 'node:path';
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, PayloadTooLargeException, ServiceUnavailableException, type OnModuleDestroy } from '@nestjs/common';
import { prisma, type VideoAsset } from '@qademy/db';
import {
  formatBytes,
  isVideoUploadType,
  MAX_VIDEO_UPLOAD_BYTES,
  QueueName,
  uploadedVideoId,
  uploadedVideoUrl,
  VIDEO_ID,
  VIDEO_UPLOAD,
  captionLanguage,
  type DraftContent,
  type SessionUser,
  type SignedVideo,
  type UploadedVideo,
  type VideoCaptionsJob,
  type VideoTranscodeJob,
} from '@qademy/shared';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { mayChangeDraft } from '../auth/staff';
import { subtitlesDir, uploadsDir } from './media-store';
import { signedVideo } from './video-address';

/**
 * Videos instructors upload in the course builder (FR-INS-003).
 *
 * The builder starts an upload (name and size, up to 4 GB), then sends the file in pieces of VIDEO_UPLOAD.chunkBytes,
 * each at the offset the API has reached, so a 4 GB file never sits in memory and an interrupted upload carries on
 * from the last piece that arrived. When the last piece arrives, the worker transcodes the file to HLS at 360p, 720p
 * and 1080p (apps/worker/src/jobs/video-transcode.ts) and records the result on the VideoAsset row.
 *
 * Files: UPLOADS_DIR/videos/<id>/source.<ext> (the upload, removed once transcoded) and UPLOADS_DIR/videos/<id>/hls/
 * (the stream, which only exists once it is complete), served at /api/media/videos/<id>/<key>/<file> (video-address.ts).
 */
export const videoDir = (id: string) => join(uploadsDir(), 'videos', id);
export const videoHlsDir = (id: string) => join(videoDir(id), 'hls');
/** The one file made of a video for the mobile app to keep (FR-LRN-012; apps/worker/src/jobs/video-offline.ts), served as download.mp4. */
export const videoOfflineFile = (id: string) => join(videoDir(id), 'offline.mp4');
const sourcePath = (row: Pick<VideoAsset, 'id' | 'originalName'>) => join(videoDir(row.id), `source.${extOf(row.originalName)}`);
const extOf = (name: string) => /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? 'bin';

/** The files of a stream: the master playlist, one playlist per quality, and their segments. Nothing else is served. */
export const HLS_FILE = /^(?:master|(?:360|720|1080)p)\.m3u8$|^(?:360|720|1080)p_\d{5}\.ts$/;

const notFound = () => new NotFoundException({ code: 'VIDEO_NOT_FOUND', message: 'There is no such video.' });

export function toUploadedVideo(row: VideoAsset): UploadedVideo {
  return {
    id: row.id,
    name: row.originalName,
    size: Number(row.sizeBytes),
    received: Number(row.receivedBytes),
    status: row.status,
    progress: row.progress,
    durationSeconds: row.durationSeconds,
    renditions: row.renditions,
    error: row.error,
    url: uploadedVideoUrl(row.id),
    // FR-INS-008: null where this server can't make captions.
    captions: process.env.WHISPER_MODEL
      ? { status: row.captionsStatus, progress: row.captionsProgress, language: row.captionsLanguage, url: row.captionsStatus === 'READY' ? row.captionsUrl : null, error: row.captionsError }
      : null,
  };
}

type DraftOwner = { id: string; authorId: string; courseId: string | null };

/** Which of these videos a draft may use: its author's, and those uploaded to it or to another version of its course. */
async function draftVideos(draft: DraftOwner, rows: VideoAsset[]): Promise<Set<string>> {
  const others = rows.filter((r) => r.ownerId !== draft.authorId && r.draftId).map((r) => r.draftId!);
  const ofCourse = new Set(
    others.length
      ? (await prisma.courseDraft.findMany({ where: { id: { in: others }, OR: [{ id: draft.id }, ...(draft.courseId ? [{ courseId: draft.courseId }] : [])] }, select: { id: true } })).map((d) => d.id)
      : [],
  );
  return new Set(rows.filter((r) => r.ownerId === draft.authorId || (r.draftId && ofCourse.has(r.draftId))).map((r) => r.id));
}

/** Where a draft's uploaded video plays from, for someone who may open the draft (the caller checks that). */
export async function draftVideoAddress(draft: DraftOwner, id: string): Promise<SignedVideo> {
  const row = VIDEO_ID.test(id) ? await prisma.videoAsset.findUnique({ where: { id } }) : null;
  if (!row || !(await draftVideos(draft, [row])).has(id)) throw notFound();
  return signedVideo(id);
}

/**
 * Problems with a draft's uploaded videos, for its submission (FR-INS-006): the promo video and each page's uploaded video must be
 * transcoded, and belong to the author or to this course (uploaded to this draft or another version of the course, by
 * an earlier instructor or a reviewer editing it directly). Worded like the builder's other checks (draftProblems).
 */
export async function uploadedVideoProblems(draft: DraftOwner, content: DraftContent, promoVideoUrl?: string | null): Promise<string[]> {
  const uses: { at: string; id: string }[] = [];
  const promo = uploadedVideoId(promoVideoUrl);
  if (promo) uses.push({ id: promo, at: 'Promo video' });
  content.modules.forEach((m, mi) =>
    m.lessons.forEach((l, li) =>
      l.pages.forEach((p, pi) => {
        const id = uploadedVideoId(p.videoUrl);
        if (id) uses.push({ id, at: `${m.title.trim() || `Module ${mi + 1}`} › ${l.title.trim() || `lesson ${li + 1}`} › ${p.title.trim() || `page ${pi + 1}`}` });
      }),
    ),
  );
  if (!uses.length) return [];
  const rows = await prisma.videoAsset.findMany({ where: { id: { in: uses.map((u) => u.id) } } });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const allowed = await draftVideos(draft, rows);
  return uses.flatMap(({ id, at }) => {
    const row = byId.get(id);
    if (!row || !allowed.has(id)) return [`${at}: the uploaded video was not found. Upload it again.`];
    if (row.status === 'UPLOADING') return [`${at}: the video has not finished uploading. Upload it again.`];
    if (row.status === 'PROCESSING') return [`${at}: the video is still being processed (${row.progress}%). Submit the course when it is ready.`];
    if (row.status === 'FAILED') return [`${at}: the video could not be processed${row.error ? ` (${row.error})` : ''}. Upload another file.`];
    return [];
  });
}

@Injectable()
export class VideosService implements OnModuleDestroy {
  private readonly logger = new Logger(VideosService.name);
  private connection?: IORedis;
  private transcodeQueue?: Queue<VideoTranscodeJob>;
  private captionsQueue?: Queue<VideoCaptionsJob>;

  private queue(): Queue<VideoTranscodeJob> {
    if (!this.transcodeQueue) {
      this.connection = new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379', { maxRetriesPerRequest: null });
      this.transcodeQueue = new Queue<VideoTranscodeJob>(QueueName.VIDEO_TRANSCODE, { connection: this.connection });
    }
    return this.transcodeQueue;
  }

  async onModuleDestroy() {
    await this.transcodeQueue?.close();
    await this.captionsQueue?.close();
    await this.connection?.quit();
  }

  /** Start uploading a video to a draft the instructor may change. Returns the video, with nothing received yet. */
  async start(user: SessionUser, draftId: string, rawName: unknown, rawSize: unknown): Promise<UploadedVideo & { chunkBytes: number }> {
    const draft = await prisma.courseDraft.findUnique({ where: { id: draftId }, select: { authorId: true, status: true, course: { select: { instructorId: true } } } });
    if (!draft || !mayChangeDraft(user, draft)) throw new NotFoundException({ code: 'DRAFT_NOT_FOUND', message: 'There is no such course draft.' });
    if (draft.status === 'IN_REVIEW') throw new ConflictException({ code: 'IN_REVIEW', message: 'This course is being reviewed. Withdraw it from review to change it.' });
    if (draft.status === 'APPROVED') throw new ConflictException({ code: 'APPROVED', message: 'This version is published. Start a new edit of the course to change it.' });
    return this.create(user, draftId, rawName, rawSize);
  }

  /** Start an upload for someone who was checked: to a draft, or a live class's recording (no draft). */
  async create(user: SessionUser, draftId: string | null, rawName: unknown, rawSize: unknown): Promise<UploadedVideo & { chunkBytes: number }> {
    const name = typeof rawName === 'string' ? rawName.replace(/[\u0000-\u001f\u007f/\\]/g, '').trim().slice(-VIDEO_UPLOAD.name) : '';
    const size = typeof rawSize === 'number' ? rawSize : NaN;
    if (!name) throw new BadRequestException({ code: 'VIDEO_NAME', message: 'Give the file name.' });
    if (!isVideoUploadType(name)) {
      throw new BadRequestException({ code: 'VIDEO_TYPE', message: `Upload a video file: ${VIDEO_UPLOAD.extensions.map((e) => `.${e}`).join(', ')}.` });
    }
    if (!Number.isSafeInteger(size) || size <= 0) throw new BadRequestException({ code: 'VIDEO_EMPTY', message: 'The file is empty.' });
    if (size > MAX_VIDEO_UPLOAD_BYTES) {
      throw new PayloadTooLargeException({ code: 'VIDEO_TOO_LARGE', message: `The video is ${(size / 1024 ** 3).toFixed(1)} GB; a video can be at most ${MAX_VIDEO_UPLOAD_BYTES / 1024 ** 3} GB.` });
    }
    const row = await prisma.videoAsset.create({
      data: { id: randomBytes(12).toString('hex'), ownerId: user.id, draftId, originalName: name, sizeBytes: BigInt(size), renditions: [] },
    });
    await mkdir(videoDir(row.id), { recursive: true });
    // The whole file's room is not taken up front; pieces are written at their offsets.
    await (await open(sourcePath(row), 'w')).close();
    this.logger.log(`Upload ${row.id} started: ${name}, ${formatBytes(size)}`);
    return { ...toUploadedVideo(row), chunkBytes: VIDEO_UPLOAD.chunkBytes };
  }

  private async own(user: SessionUser, id: string): Promise<VideoAsset> {
    if (!VIDEO_ID.test(id)) throw notFound();
    const row = await prisma.videoAsset.findUnique({ where: { id } });
    if (!row || row.ownerId !== user.id) throw notFound();
    return row;
  }

  /** Where a video is: for its owner, and for whoever is changing the course it was uploaded to. */
  async get(user: SessionUser, id: string): Promise<UploadedVideo> {
    const row = VIDEO_ID.test(id) ? await prisma.videoAsset.findUnique({ where: { id } }) : null;
    if (!row) throw notFound();
    if (row.ownerId !== user.id) {
      const from = row.draftId ? await prisma.courseDraft.findUnique({ where: { id: row.draftId }, select: { id: true, courseId: true } }) : null;
      const changing = from
        ? await prisma.courseDraft.findMany({
            where: { authorId: user.id, status: { not: 'APPROVED' }, OR: [{ id: from.id }, ...(from.courseId ? [{ courseId: from.courseId }] : [])] },
            select: { authorId: true, course: { select: { instructorId: true } } },
          })
        : [];
      if (!changing.some((d) => mayChangeDraft(user, d))) throw notFound();
    }
    return toUploadedVideo(row);
  }

  /**
   * Store one piece of the file, which must start where the upload has reached (409 with `received` otherwise, so the
   * builder can carry on from there). After the last piece, the video is queued for transcoding.
   */
  async receive(user: SessionUser, id: string, rawOffset: unknown, body: AsyncIterable<Buffer>): Promise<UploadedVideo> {
    const row = await this.own(user, id);
    const received = Number(row.receivedBytes);
    const size = Number(row.sizeBytes);
    if (row.status !== 'UPLOADING') throw new ConflictException({ code: 'VIDEO_UPLOADED', message: 'This video has already been uploaded.', received });
    const offset = typeof rawOffset === 'string' && /^\d+$/.test(rawOffset) ? Number(rawOffset) : NaN;
    if (offset !== received) throw new ConflictException({ code: 'VIDEO_OFFSET', message: `Send the file from byte ${received}.`, received });
    const room = Math.min(VIDEO_UPLOAD.chunkBytes, size - received);
    const parts: Buffer[] = [];
    let length = 0;
    for await (const part of body) {
      length += part.length;
      if (length > room) {
        throw new PayloadTooLargeException({ code: 'VIDEO_CHUNK', message: `Send at most ${room} bytes from byte ${received}.`, received });
      }
      parts.push(part);
    }
    if (!length) throw new BadRequestException({ code: 'VIDEO_CHUNK', message: 'The piece is empty.', received });
    const file = await open(sourcePath(row), 'r+');
    try {
      await file.write(Buffer.concat(parts, length), 0, length, offset);
    } finally {
      await file.close();
    }
    const now = received + length;
    const done = now === size;
    // Only one piece may move the upload on from `received`: another request sending the same piece gets 409.
    const moved = await prisma.videoAsset.updateMany({
      where: { id, receivedBytes: BigInt(received), status: 'UPLOADING' },
      data: { receivedBytes: BigInt(now), ...(done ? { status: 'PROCESSING', progress: 0 } : {}) },
    });
    if (!moved.count) throw new ConflictException({ code: 'VIDEO_OFFSET', message: 'Another piece arrived first.', received });
    if (done) {
      await truncate(sourcePath(row), size); // a piece written after a failed attempt may have left bytes past the end
      // One attempt: the worker records a failure on the video itself, and trying again would fail the same way.
      await this.queue().add(
        'transcode',
        { videoId: id, sourcePath: sourcePath(row), outputDir: videoHlsDir(id), subtitlesDir: subtitlesDir() },
        { jobId: id, removeOnComplete: 1000, removeOnFail: 1000 },
      );
      this.logger.log(`Upload ${id} complete (${formatBytes(size)}); queued for transcoding`);
    }
    return toUploadedVideo((await prisma.videoAsset.findUnique({ where: { id } }))!);
  }

  /**
   * Make captions for a video that is ready (FR-INS-008), in the language it is spoken in; also to make them again in
   * another. The worker makes them for every new video by itself (video-transcode.ts).
   */
  async makeCaptions(user: SessionUser, id: string, rawLanguage: unknown): Promise<UploadedVideo> {
    await this.get(user, id); // may they work with it?
    if (!process.env.WHISPER_MODEL) throw new ServiceUnavailableException({ code: 'CAPTIONS_UNAVAILABLE', message: 'Automatic captions are not set up on this server.' });
    const language = typeof rawLanguage === 'string' ? captionLanguage(rawLanguage) : null;
    if (!language) throw new BadRequestException({ code: 'CAPTIONS_LANGUAGE', message: 'Captions can’t be made in this language. Upload a subtitles file instead.' });
    const asked = await prisma.videoAsset.updateMany({
      where: { id, status: 'READY', OR: [{ captionsStatus: { in: ['NONE', 'READY', 'FAILED'] } }, { captionsLanguage: { not: language } }] },
      data: { captionsStatus: 'QUEUED', captionsProgress: 0, captionsLanguage: language, captionsUrl: null, captionsError: null },
    });
    const row = (await prisma.videoAsset.findUnique({ where: { id } }))!;
    if (!asked.count) {
      if (row.status !== 'READY') throw new ConflictException({ code: 'VIDEO_NOT_READY', message: 'Captions can be made once the video is ready.' });
      return toUploadedVideo(row); // already on its way
    }
    this.queue(); // connects
    this.captionsQueue ??= new Queue<VideoCaptionsJob>(QueueName.VIDEO_CAPTIONS, { connection: this.connection! });
    await this.captionsQueue.add('captions', { videoId: id, hlsDir: videoHlsDir(id), subtitlesDir: subtitlesDir(), language }, { removeOnComplete: 1000, removeOnFail: 1000 });
    return toUploadedVideo(row);
  }

  /** Cancel an upload that hasn't finished, or remove one that failed. Transcoding and ready videos stay (pages may use them). */
  async remove(user: SessionUser, id: string): Promise<void> {
    const row = await this.own(user, id);
    if (row.status === 'PROCESSING' || row.status === 'READY') {
      throw new ConflictException({ code: 'VIDEO_IN_USE', message: 'Only an upload in progress or a video that failed can be removed.' });
    }
    await prisma.videoAsset.delete({ where: { id } });
    await rm(videoDir(id), { recursive: true, force: true });
  }
}
