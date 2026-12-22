import { timingSafeEqual } from 'node:crypto';
import type { SignedVideo } from '@qademy/shared';
import { signature } from '../auth/signed-token';

const HOUR = 3_600_000;
const sign = (id: string, hour: string) => signature('video', `${id}.${hour}`);

/**
 * Addresses of uploaded videos are signed and expire (NFR-002). Pages keep a video's plain address,
 * /media/videos/<id>/master.m3u8, which plays nothing; whoever may watch it is given
 * /media/videos/<id>/<key>/master.m3u8, where the key is when it stops working and a signature over that and the id.
 * The playlists name their files relative to themselves, so the key carries over to every piece of the video.
 *
 * It works until the end of the next hour, one to two hours, and is the same for everyone within the hour, so browsers
 * (and a content network) can keep the pieces. Players ask for a new one before it ends.
 */
export function signedVideo(id: string, now = Date.now()): SignedVideo {
  const ends = Math.floor(now / HOUR) + 2;
  const hour = ends.toString(36);
  return { url: `/media/videos/${id}/${hour}-${sign(id, hour)}/master.m3u8`, expiresInSeconds: Math.floor((ends * HOUR - now) / 1000) };
}

/** Seconds a key still works for this video; 0 when it has expired, is for another video or was made up. */
export function videoKeySeconds(id: string, key: string, now = Date.now()): number {
  const [, hour, given] = /^([0-9a-z]{1,8})-([\w-]{43})$/.exec(key) ?? [];
  if (!hour) return 0;
  const a = Buffer.from(given);
  const b = Buffer.from(sign(id, hour));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return 0;
  return Math.max(0, Math.floor((parseInt(hour, 36) * HOUR - now) / 1000));
}
