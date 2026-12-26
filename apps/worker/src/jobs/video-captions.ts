import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { prisma } from '@qademy/db';
import { QueueName, parseVtt, uploadedSubtitlesUrl, writeVtt, type TranscriptLine, type VideoCaptionsJob } from '@qademy/shared';
import { reportError } from '../error-tracking';

/**
 * Automatic captions for an uploaded video (FR-INS-008), made on this server with Whisper, an open-source speech
 * recogniser that ffmpeg (8 or later) can run. Nothing is sent anywhere.
 *
 * The sound is cut where the speaker pauses, into parts of at most PART_SECONDS (Whisper hears 30 seconds at a time), so
 * no word is cut in two and silent parts are left out: Whisper makes words up for silence. The lines are kept as a
 * subtitles file; the instructor reads it, corrects it and adds it to the lesson in the course builder.
 *
 * WHISPER_MODEL is the model file (ggml format); without it there are no automatic captions. WHISPER_GPU=off keeps to the processor.
 */
const PART_SECONDS = 28;
/** A pause: this quiet for this long. */
const QUIET = { decibels: -35, seconds: 0.35 };
/** Sound kept before and after speech, so its first and last sounds aren't lost. */
const EDGE = 0.2;
/** The longest line, in characters: two rows of a player. */
const LINE_CHARACTERS = 84;

export const captionsModel = () => process.env.WHISPER_MODEL || '';

class CaptionsError extends Error {}
export interface Span {
  start: number;
  end: number;
}

/** The pauses that ffmpeg's silencedetect reports. One that lasts to the end has no end of its own. */
export function parsePauses(log: string, duration: number): Span[] {
  const out: Span[] = [];
  let start: number | null = null;
  for (const [, what, at] of log.matchAll(/silence_(start|end): (-?[\d.]+)/g)) {
    if (what === 'start') start = Math.max(0, Number(at));
    else if (start !== null) {
      out.push({ start, end: Math.min(duration, Number(at)) });
      start = null;
    }
  }
  if (start !== null && start < duration) out.push({ start, end: duration });
  return out;
}

/** The parts to listen to: each as long as fits, ending in a pause where there is one, without the silence at its ends. */
export function speechParts(pauses: Span[], duration: number, most = PART_SECONDS): Span[] {
  const parts: Span[] = [];
  let at = 0;
  while (at < duration - 0.05) {
    // Straight past a pause this part would start in.
    const inside = pauses.find((p) => p.start <= at + 0.01 && p.end > at);
    if (inside) {
      at = inside.end >= duration ? duration : Math.max(at, inside.end - EDGE);
      if (inside.end >= duration) break;
    }
    const next = pauses.filter((p) => p.start > at + 1 && p.start + EDGE <= at + most);
    // A long pause ends a part early, so its silence isn't listened to.
    const pause = next.find((p) => p.end - p.start > 2) ?? next.at(-1);
    const end = at + most >= duration && !next.some((p) => p.end - p.start > 2 || p.end >= duration) ? duration : pause ? Math.min(pause.start + EDGE, pause.end) : Math.min(at + most, duration);
    parts.push({ start: at, end });
    at = pause && end !== duration ? Math.max(end, pause.end - EDGE) : end;
  }
  return parts;
}

/** Whisper's lines for a part (one JSON object a line), at their times in the video. Sounds it describes, such as [Music], are left out. */
export function readPart(json: string, part: Span): TranscriptLine[] {
  const out: TranscriptLine[] = [];
  for (const row of json.split('\n')) {
    if (!row.trim()) continue;
    let said: { start?: number; end?: number; text?: string };
    try {
      said = JSON.parse(row);
    } catch {
      continue;
    }
    const text = String(said.text ?? '').replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*|[♪♫]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!/[\p{L}\p{N}]/u.test(text)) continue;
    const start = Math.min(part.end, part.start + Number(said.start ?? 0) / 1000);
    const end = Math.min(part.end, Math.max(start + 0.5, part.start + Number(said.end ?? 0) / 1000));
    // When it loses its way Whisper says the same line over and over.
    if (out.at(-1)?.text === text) out.at(-1)!.end = end;
    else out.push({ start, end, text });
  }
  return out;
}

/** A value for an option of an ffmpeg filter: read twice, as the filter's option and as part of the list of filters. */
export const filterValue = (value: string) => value.replace(/[\\':]/g, '\\$&').replace(/[\\'[\],;]/g, '\\$&');

/** Run ffmpeg in `cwd`; resolves with what it wrote. */
function ffmpeg(args: string[], cwd: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.FFMPEG_PATH || 'ffmpeg', ['-hide_banner', '-nostats', '-y', ...args], { cwd, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
    let log = '';
    child.stderr.on('data', (d: Buffer) => (log += d.toString()));
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve(log) : reject(new Error(`ffmpeg exited with code ${code}: ${log.slice(-1500)}`))));
  });
}

export async function captionVideo(job: VideoCaptionsJob): Promise<void> {
  const { videoId, hlsDir, subtitlesDir, language } = job;
  const claimed = await prisma.videoAsset.updateMany({ where: { id: videoId, status: 'READY', captionsStatus: 'QUEUED' }, data: { captionsStatus: 'RUNNING', captionsProgress: 0 } });
  if (!claimed.count) return console.log(`Captions of ${videoId}: nothing to do`);
  const tmp = join(dirname(hlsDir), 'captions.tmp');
  const started = Date.now();
  const set = (data: Parameters<typeof prisma.videoAsset.updateMany>[0]['data']) => prisma.videoAsset.updateMany({ where: { id: videoId, captionsStatus: 'RUNNING' }, data });
  try {
    const model = captionsModel();
    if (!model || !existsSync(model)) throw new CaptionsError('Automatic captions are not set up on this server.');
    // Every quality has the same sound: the smallest is the quickest to read.
    const smallest = (await readdir(hlsDir)).filter((f) => /^\d+p\.m3u8$/.test(f)).sort((a, b) => parseInt(a) - parseInt(b))[0];
    if (!smallest) throw new CaptionsError('The video’s files are missing. Upload it again.');
    await rm(tmp, { recursive: true, force: true });
    await mkdir(tmp, { recursive: true });
    let log: string;
    try {
      log = await ffmpeg(['-protocol_whitelist', 'file', '-i', join(hlsDir, smallest), '-map', '0:a:0', '-af', `silencedetect=noise=${QUIET.decibels}dB:d=${QUIET.seconds}`, '-ac', '1', '-ar', '16000', 'sound.wav'], tmp);
    } catch (err) {
      if (/matches no streams/i.test((err as Error).message)) throw new CaptionsError('The video has no sound.');
      throw err;
    }
    const d = /Duration: (\d+):(\d{2}):(\d{2}(?:\.\d+)?)/.exec(log);
    const duration = d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : 0;
    const parts = speechParts(parsePauses(log, duration), duration);
    const lines: TranscriptLine[] = [];
    for (const [i, part] of parts.entries()) {
      await rm(join(tmp, 'part.json'), { force: true });
      const filter = `whisper=model=${filterValue(model.replace(/\\/g, '/'))}:language=${language}:queue=30:max_len=${LINE_CHARACTERS}:destination=part.json:format=json${process.env.WHISPER_GPU === 'off' ? ':use_gpu=false' : ''}`;
      await ffmpeg(['-ss', part.start.toFixed(3), '-t', (part.end - part.start).toFixed(3), '-i', 'sound.wav', '-af', filter, '-f', 'null', '-'], tmp);
      lines.push(...readPart(await readFile(join(tmp, 'part.json'), 'utf8').catch(() => ''), part));
      // Asked for again in another language meanwhile, or the video is gone: leave it to that job.
      if (!(await set({ captionsProgress: Math.floor((100 * (i + 1)) / (parts.length + 1)) })).count) return;
    }
    const vtt = writeVtt(lines);
    if (!parseVtt(vtt)?.length) throw new CaptionsError('No speech was heard in the video.');
    const file = `${randomBytes(12).toString('hex')}.vtt`;
    await mkdir(subtitlesDir, { recursive: true });
    await writeFile(join(subtitlesDir, file), vtt, 'utf8');
    await set({ captionsStatus: 'READY', captionsProgress: 100, captionsUrl: uploadedSubtitlesUrl(file), captionsError: null });
    console.log(`Captions of ${videoId}: ${lines.length} lines (${language}) from ${Math.round(duration)} s, in ${Math.round((Date.now() - started) / 1000)} s`);
  } catch (err) {
    console.error(`Captions of ${videoId} failed: ${(err as Error).message}`);
    if (!(err instanceof CaptionsError)) reportError(err, QueueName.VIDEO_CAPTIONS);
    await set({ captionsStatus: 'FAILED', captionsError: err instanceof CaptionsError ? err.message : 'The captions could not be made. Try again, or upload a subtitles file.' }).catch(() => {});
  } finally {
    await rm(tmp, { recursive: true, force: true }).catch(() => {});
  }
}
