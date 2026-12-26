import { createWriteStream } from 'node:fs';
import { mkdir, stat } from 'node:fs/promises';
import { dirname } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream } from 'node:stream/web';
import { prisma } from '@qademy/db';
import type { LiveRecordingJob, VideoTranscodeJob } from '@qademy/shared';

/** Only Zoom's own servers get its key (or the test's stand-in for them, ZOOM_API_URL). */
export function fromZoom(address: string, env: NodeJS.ProcessEnv = process.env): boolean {
  try {
    const u = new URL(address);
    if (env.ZOOM_API_URL && u.origin === new URL(env.ZOOM_API_URL).origin) return true;
    return u.protocol === 'https:' && /(^|\.)zoom\.us$/.test(u.hostname);
  } catch {
    return false;
  }
}

/** Bring a live class's recording from Zoom (FR-ADV-004), then have it transcoded like any uploaded video. */
export async function fetchRecording(job: LiveRecordingJob, transcode: (job: VideoTranscodeJob) => Promise<unknown>, last: boolean): Promise<void> {
  const { videoId, sourcePath, outputDir, subtitlesDir } = job;
  try {
    if (!fromZoom(job.downloadUrl)) throw new Error('the recording is not at Zoom');
    // fetch drops the key when Zoom sends us on to its storage.
    const res = await fetch(job.downloadUrl, { headers: { authorization: `Bearer ${job.token}` } });
    if (!res.ok || !res.body) throw new Error(`Zoom answered ${res.status}`);
    if (/text\/html/.test(res.headers.get('content-type') ?? '')) throw new Error('Zoom sent a page, not the recording');
    await mkdir(dirname(sourcePath), { recursive: true });
    await pipeline(Readable.fromWeb(res.body as ReadableStream), createWriteStream(sourcePath));
    const { size } = await stat(sourcePath);
    if (!size) throw new Error('the recording is empty');
    await prisma.videoAsset.update({ where: { id: videoId }, data: { sizeBytes: BigInt(size), receivedBytes: BigInt(size) } });
    await transcode({ videoId, sourcePath, outputDir, subtitlesDir });
  } catch (err) {
    if (last) await prisma.videoAsset.updateMany({ where: { id: videoId }, data: { status: 'FAILED', error: 'The recording could not be fetched from Zoom. Download it there and upload it here.' } });
    throw err;
  }
}
