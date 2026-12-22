/** Signed, expiring addresses of uploaded videos (NFR-002): suite UT-SIG. */
import assert from 'node:assert/strict';
import { tc } from '../scripts/tc.mjs';

tc('UT-SIG-01', async () => {
  const { signedVideo, videoKeySeconds } = await import('../../apps/api/dist/modules/media/video-address.js');
  const { uploadedVideoId } = await import('@qademy/shared');
  const [A, B] = ['a', 'b'].map((c) => c.repeat(24));
  const HOUR = 3_600_000;
  const start = 497_000 * HOUR;
  const keyOf = (v) => v.url.split('/')[4];

  const at = start + 10 * 60_000; // ten past the hour
  const video = signedVideo(A, at);
  assert.match(video.url, new RegExp(`^/media/videos/${A}/[0-9a-z]+-[\\w-]{43}/master\\.m3u8$`));
  assert.equal(video.expiresInSeconds, 110 * 60, 'until the end of the next hour');
  assert.equal(uploadedVideoId(video.url), null, 'it is not an address a page can keep');
  // The same for the whole hour, so browsers can keep what they loaded; another the next hour.
  assert.equal(signedVideo(A, start).url, video.url);
  assert.equal(signedVideo(A, start + HOUR - 1).url, video.url);
  assert.notEqual(signedVideo(A, start + HOUR).url, video.url);

  const key = keyOf(video);
  assert.equal(videoKeySeconds(A, key, at), 110 * 60);
  assert.equal(videoKeySeconds(A, key, start + 2 * HOUR - 1000), 1);
  assert.equal(videoKeySeconds(A, key, start + 2 * HOUR), 0, 'expired');
  assert.equal(videoKeySeconds(B, key, at), 0, 'for another video');
  // Moving the end on, changing the signature, or no key at all.
  const [hour, signature] = [key.slice(0, key.indexOf('-')), key.slice(key.indexOf('-') + 1)];
  const later = (parseInt(hour, 36) + 1000).toString(36);
  for (const bad of [`${later}-${signature}`, `${hour}-${signature.slice(1)}A`, `${hour}-${'A'.repeat(43)}`, `${hour}-`, hour, '', 'master.m3u8', `${hour.toUpperCase()}-${signature}`]) assert.equal(videoKeySeconds(A, bad, at), 0, bad);
});
