import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { prisma } from '@qademy/db';
import { captionLanguage, QueueName, renditionsFor, type VideoCaptionsJob, type VideoTranscodeJob } from '@qademy/shared';
import { reportError } from '../error-tracking';
import { captionsModel } from './video-captions';

/**
 * Transcode an uploaded video to HLS at 360p, 720p and 1080p (FR-INS-003, NFR-001), never above the source's own
 * height, with ffmpeg: H.264 video and AAC audio, 6-second segments, a keyframe every 2 seconds so every quality
 * switches cleanly. Progress (0 to 100), the video's length and the qualities made are recorded on its VideoAsset
 * row, which the course builder shows.
 *
 * ffmpeg: FFMPEG_PATH, or `ffmpeg` on the PATH. Without it the video is marked failed, saying so.
 *
 * The stream is written to <outputDir>.tmp and renamed to <outputDir> once complete, so the API (which serves
 * whatever is in <outputDir>) never serves half a stream. The uploaded file is removed once transcoded.
 */
const ffmpegPath = () => process.env.FFMPEG_PATH || 'ffmpeg';
const SEGMENT_SECONDS = 6;
const KEYFRAME_SECONDS = 2;

/** What `ffmpeg -i` says about the source. */
export interface SourceInfo {
  width: number;
  height: number;
  durationSeconds: number;
  hasAudio: boolean;
}

class TranscodeError extends Error {}

/** Read the source's picture size (as shown, after any rotation), length and whether it has sound. */
export function parseSourceInfo(stderr: string): SourceInfo | null {
  const video = /Stream #\d+:\d+[^\n]*?: Video: [^\n]*?, (\d{2,5})x(\d{2,5})[\s,\]]/.exec(stderr);
  if (!video) return null;
  let width = Number(video[1]);
  let height = Number(video[2]);
  // Phones store portrait video as landscape with a rotation; ffmpeg turns it upright when transcoding.
  const rotation = /rotation of (-?\d+(?:\.\d+)?) degrees/.exec(stderr) ?? /\brotate\s*:\s*(-?\d+)/.exec(stderr);
  if (rotation && Math.abs(Number(rotation[1])) % 180 === 90) [width, height] = [height, width];
  const d = /Duration: (\d+):(\d{2}):(\d{2}(?:\.\d+)?)/.exec(stderr);
  const durationSeconds = d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : 0;
  return { width, height, durationSeconds, hasAudio: /Stream #\d+:\d+[^\n]*?: Audio: /.test(stderr) };
}

/** The ffmpeg arguments for the HLS stream of `info`, into `dir`. Qualities are named after the shorter side. */
export function hlsArgs(source: string, dir: string, info: SourceInfo): { args: string[]; heights: number[] } {
  const ladder = renditionsFor(Math.min(info.width, info.height));
  const portrait = info.height > info.width;
  const n = ladder.length;
  const filter =
    `[0:v]split=${n}${ladder.map((_, i) => `[s${i}]`).join('')};` +
    ladder.map((r, i) => `[s${i}]scale=${portrait ? `${r.height}:-2` : `-2:${r.height}`}[v${i}]`).join(';');
  const args = ['-hide_banner', '-nostats', '-y', ...SOURCE_ONLY, '-i', source, '-filter_complex', filter];
  ladder.forEach((r, i) => {
    args.push('-map', `[v${i}]`, `-b:v:${i}`, `${r.videoKbps}k`, `-maxrate:v:${i}`, `${Math.round(r.videoKbps * 1.07)}k`, `-bufsize:v:${i}`, `${r.videoKbps * 1.5}k`);
    if (info.hasAudio) args.push('-map', '0:a:0', `-b:a:${i}`, `${r.audioKbps}k`);
  });
  args.push(
    '-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', 'main', '-pix_fmt', 'yuv420p',
    '-force_key_frames', `expr:gte(t,n_forced*${KEYFRAME_SECONDS})`, '-sc_threshold', '0',
  );
  if (info.hasAudio) args.push('-c:a', 'aac', '-ac', '2', '-ar', '48000');
  args.push(
    '-f', 'hls',
    '-hls_time', String(SEGMENT_SECONDS),
    '-hls_playlist_type', 'vod',
    '-hls_flags', 'independent_segments',
    '-hls_segment_filename', join(dir, '%v_%05d.ts'),
    '-master_pl_name', 'master.m3u8',
    '-var_stream_map', ladder.map((r, i) => `v:${i}${info.hasAudio ? `,a:${i}` : ''},name:${r.height}p`).join(' '),
    '-progress', 'pipe:1',
    join(dir, '%v.m3u8'),
  );
  return { args, heights: ladder.map((r) => r.height) };
}

/**
 * Before every `-i`: the file is read as one of the kinds of video Qademy takes, from the disk only. Without it, ffmpeg goes by
 * what is inside, and a small list of other files or addresses named "lesson.mp4" would make it open those (NFR-004).
 */
export const SOURCE_ONLY = ['-protocol_whitelist', 'file,pipe', '-format_whitelist', 'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi'];

/** Run ffmpeg; resolves with its stderr when it succeeds. `onTime` gets the seconds transcoded so far. */
function ffmpeg(args: string[], onTime?: (seconds: number) => void, okExitCodes = [0]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath(), args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let stderr = '';
    let progress = '';
    child.stderr.on('data', (d: Buffer) => {
      stderr += d.toString();
      if (stderr.length > 200_000) stderr = stderr.slice(-100_000); // the start (the source's details) is read from the probe, not here
    });
    child.stdout.on('data', (d: Buffer) => {
      progress += d.toString();
      const lines = progress.split('\n');
      progress = lines.pop() ?? '';
      for (const line of lines) {
        const m = /^out_time_(?:us|ms)=(\d+)/.exec(line);
        if (m && onTime) onTime(Number(m[1]) / 1e6);
      }
    });
    child.on('error', (err: NodeJS.ErrnoException) =>
      reject(err.code === 'ENOENT' ? new TranscodeError('ffmpeg is not installed on the server. Ask the site administrator to install it or set FFMPEG_PATH.') : err),
    );
    child.on('close', (code) => (code !== null && okExitCodes.includes(code) ? resolve(stderr) : reject(Object.assign(new Error(`ffmpeg exited with code ${code}`), { stderr }))));
  });
}

/** `caption` queues the video's captions (FR-INS-008). */
export async function transcodeVideo(job: VideoTranscodeJob, caption: (job: VideoCaptionsJob) => Promise<unknown>): Promise<void> {
  const { videoId, sourcePath, outputDir, subtitlesDir } = job;
  const row = await prisma.videoAsset.findUnique({ where: { id: videoId }, select: { status: true } });
  if (!row || row.status !== 'PROCESSING') {
    console.log(`Video ${videoId}: nothing to transcode (${row ? row.status : 'removed'})`);
    return;
  }
  const tmp = `${outputDir}.tmp`;
  const started = Date.now();
  try {
    if (!existsSync(sourcePath)) throw new TranscodeError('The uploaded file is missing. Upload it again.');
    // `ffmpeg -i` with no output describes the source and exits with code 1.
    const probe = await ffmpeg(['-hide_banner', ...SOURCE_ONLY, '-i', sourcePath], undefined, [0, 1]);
    const info = parseSourceInfo(probe);
    if (!info) throw new TranscodeError('The file has no video Qademy can read. Upload an MP4, MOV, WebM, MKV or AVI video.');
    const durationSeconds = Math.round(info.durationSeconds);
    await prisma.videoAsset.update({ where: { id: videoId }, data: { durationSeconds, progress: 0 } });

    await rm(tmp, { recursive: true, force: true });
    await mkdir(tmp, { recursive: true });
    const { args, heights } = hlsArgs(sourcePath, tmp, info);
    let shown = 0;
    let lastWrite = 0;
    await ffmpeg(args, (seconds) => {
      if (!info.durationSeconds) return;
      const pct = Math.min(99, Math.floor((seconds / info.durationSeconds) * 100));
      if (pct > shown && Date.now() - lastWrite > 1000) {
        shown = pct;
        lastWrite = Date.now();
        void prisma.videoAsset.update({ where: { id: videoId }, data: { progress: pct } }).catch(() => {});
      }
    });

    await rm(outputDir, { recursive: true, force: true });
    await rename(tmp, outputDir);
    await prisma.videoAsset.update({ where: { id: videoId }, data: { status: 'READY', progress: 100, renditions: heights, error: null, readyAt: new Date() } });
    // Captions, in the course's language. The video is ready whether or not they can be made.
    if (info.hasAudio && subtitlesDir && captionsModel()) {
      try {
        const asset = await prisma.videoAsset.findUnique({ where: { id: videoId }, select: { draftId: true } });
        const draft = asset?.draftId ? await prisma.courseDraft.findUnique({ where: { id: asset.draftId }, select: { language: true } }) : null;
        const language = captionLanguage(draft?.language ?? 'en');
        if (language) {
          await prisma.videoAsset.update({ where: { id: videoId }, data: { captionsStatus: 'QUEUED', captionsLanguage: language } });
          await caption({ videoId, hlsDir: outputDir, subtitlesDir, language });
        }
      } catch (err) {
        console.error(`Captions of ${videoId} could not be queued: ${(err as Error).message}`);
      }
    }
    await rm(sourcePath, { force: true });
    console.log(`Video ${videoId}: ${heights.map((h) => `${h}p`).join(', ')} from ${info.width}x${info.height}, ${durationSeconds} s, in ${Math.round((Date.now() - started) / 1000)} s`);
  } catch (err) {
    const e = err as Error & { stderr?: string };
    const damaged = /Invalid data found|could not find codec|Error opening input|moov atom not found/i.test(e.stderr ?? '');
    // A damaged file is its instructor's to replace; anything else, ffmpeg missing included, is ours.
    if (!damaged && !(err instanceof TranscodeError && !e.message.startsWith('ffmpeg'))) reportError(err, QueueName.VIDEO_TRANSCODE);
    const reason =
      err instanceof TranscodeError
        ? e.message
        : damaged
          ? 'The file is damaged or is not a video Qademy can read. Upload an MP4, MOV, WebM, MKV or AVI video.'
          : 'The video could not be processed. Try again, or upload the video in another format, such as MP4.';
    console.error(`Video ${videoId} failed: ${e.message}${e.stderr ? `\n${e.stderr.slice(-2000)}` : ''}`);
    await rm(tmp, { recursive: true, force: true });
    await rm(sourcePath, { force: true });
    await prisma.videoAsset.update({ where: { id: videoId }, data: { status: 'FAILED', error: reason } }).catch(() => {});
  }
}
