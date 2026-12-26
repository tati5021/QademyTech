import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { VideoOfflineJob } from '@qademy/shared';

/** The quality kept on phones: sharp on their screens, and about a third of 1080p's size. */
const HEIGHT = 720;

/**
 * An uploaded video as one MP4 file, for the mobile app to keep (FR-LRN-012), made the first time someone asks. The
 * pictures and sound are copied from the stream as they are, so it takes seconds, not a second transcoding.
 */
export async function offlineVideo({ videoId, hlsDir, file }: VideoOfflineJob): Promise<void> {
  if (existsSync(file)) return;
  const heights = (await readdir(hlsDir)).flatMap((f) => (/^\d+p\.m3u8$/.test(f) ? [parseInt(f)] : [])).sort((a, b) => a - b);
  const height = heights.filter((h) => h <= HEIGHT).at(-1) ?? heights[0];
  if (!height) throw new Error(`video ${videoId} has no stream`);
  const tmp = `${file}.tmp`;
  try {
    await new Promise<void>((resolve, reject) => {
      const args = ['-hide_banner', '-loglevel', 'error', '-y', '-protocol_whitelist', 'file', '-i', join(hlsDir, `${height}p.m3u8`), '-c', 'copy', '-movflags', '+faststart', '-f', 'mp4', tmp];
      const child = spawn(process.env.FFMPEG_PATH || 'ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
      let log = '';
      child.stderr.on('data', (d: Buffer) => (log = (log + d.toString()).slice(-2000)));
      child.on('error', reject);
      child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with code ${code}: ${log}`))));
    });
    await rename(tmp, file);
    console.log(`Video ${videoId}: ${height}p kept as one file for the app`);
  } finally {
    await rm(tmp, { force: true });
  }
}
