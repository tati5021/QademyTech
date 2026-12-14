/**
 * Video upload and transcoding (FR-INS-003): suite UT-UPL. The uploaded-video address, the quality ladder, reading
 * the source from ffmpeg's description, and the ffmpeg command. Needs no ffmpeg: the worker's functions are pure.
 */
import assert from 'node:assert/strict';
import { tc } from '../scripts/tc.mjs';

const ID = '0123456789abcdef01234567';

tc('UT-UPL-01', async () => {
  const { uploadedVideoUrl, uploadedVideoId, videoFileKind, isVideoAddress, isVideoUploadType, renditionsFor, renderPageHtml, MAX_VIDEO_UPLOAD_BYTES, VIDEO_UPLOAD } = await import('@qademy/shared');

  // The address a page keeps, and only that exact form.
  const url = uploadedVideoUrl(ID);
  assert.equal(url, `/media/videos/${ID}/master.m3u8`);
  assert.equal(uploadedVideoId(url), ID);
  assert.equal(videoFileKind(url), 'hls');
  assert.ok(isVideoAddress(url));
  for (const bad of [`/media/videos/${ID}/720p.m3u8`, `/media/videos/${ID.toUpperCase()}/master.m3u8`, `/media/videos/${ID}x/master.m3u8`, `/media/videos/../${ID}/master.m3u8`, `//evil.example/media/videos/${ID}/master.m3u8`, `/media/avatars/${ID}/master.m3u8`]) {
    assert.equal(uploadedVideoId(bad), null, bad);
    assert.ok(!isVideoAddress(bad), bad);
  }
  assert.equal(uploadedVideoId(undefined), null);
  // It plays in Qademy's player, with hls.js.
  assert.match(renderPageHtml({ markdown: 'Text', videoUrl: url, title: 'Intro' }), new RegExp(`<figure class="qv" data-kind="hls" data-src="/media/videos/${ID}/master.m3u8"`));

  // Files accepted, and the limits.
  for (const name of ['a.mp4', 'B.MOV', 'c.m4v', 'd.webm', 'e.mkv', 'f.avi', 'lecture 1 — intro.Mp4']) assert.ok(isVideoUploadType(name), name);
  for (const name of ['a.exe', 'a.mp4.exe', 'mp4', 'a.', 'a.gif', 'a.m3u8']) assert.ok(!isVideoUploadType(name), name);
  assert.equal(MAX_VIDEO_UPLOAD_BYTES, 4 * 1024 ** 3);
  assert.equal(VIDEO_UPLOAD.chunkBytes, 8 * 1024 * 1024);

  // 360p, 720p and 1080p, never enlarged; a very small source still gets 360p.
  const heights = (h) => renditionsFor(h).map((r) => r.height);
  assert.deepEqual(heights(2160), [360, 720, 1080]);
  assert.deepEqual(heights(1080), [360, 720, 1080]);
  assert.deepEqual(heights(1079), [360, 720]);
  assert.deepEqual(heights(720), [360, 720]);
  assert.deepEqual(heights(480), [360]);
  assert.deepEqual(heights(240), [360]);
});

tc('UT-UPL-02', async () => {
  const { parseSourceInfo, hlsArgs } = await import('../../apps/worker/dist/jobs/video-transcode.js');

  const landscape = `Input #0, mov,mp4,m4a,3gp,3g2,mj2, from 'source.mp4':
  Duration: 00:01:02.50, start: 0.000000, bitrate: 5123 kb/s
  Stream #0:0[0x1](und): Video: h264 (High) (avc1 / 0x31637661), yuv420p(progressive), 1920x1080 [SAR 1:1 DAR 16:9], 4990 kb/s, 25 fps, 25 tbr, 12800 tbn (default)
  Stream #0:1[0x2](und): Audio: aac (LC) (mp4a / 0x6134706D), 48000 Hz, stereo, fltp, 128 kb/s (default)
At least one output file must be specified`;
  assert.deepEqual(parseSourceInfo(landscape), { width: 1920, height: 1080, durationSeconds: 62.5, hasAudio: true });

  // A phone's portrait video: stored landscape with a rotation, and no sound.
  const portrait = `  Duration: 00:00:10.00, start: 0.000000, bitrate: 9000 kb/s
  Stream #0:0[0x1](und): Video: hevc (Main) (hvc1 / 0x31637668), yuv420p(tv, bt709), 1920x1080, 8000 kb/s, 30 fps (default)
      Side data:
        displaymatrix: rotation of -90.00 degrees`;
  assert.deepEqual(parseSourceInfo(portrait), { width: 1080, height: 1920, durationSeconds: 10, hasAudio: false });
  assert.equal(parseSourceInfo("text.mp4: Invalid data found when processing input"), null);
  assert.equal(parseSourceInfo('  Stream #0:0: Audio: mp3, 44100 Hz, stereo'), null, 'sound only');

  // One ffmpeg run for every quality: H.264 and AAC, 6-second VOD segments, named after the quality.
  const { args, heights } = hlsArgs('/up/source.mp4', '/up/hls.tmp', parseSourceInfo(landscape));
  assert.deepEqual(heights, [360, 720, 1080]);
  const after = (flag) => args[args.indexOf(flag) + 1];
  assert.equal(after('-i'), '/up/source.mp4');
  assert.equal(after('-filter_complex'), '[0:v]split=3[s0][s1][s2];[s0]scale=-2:360[v0];[s1]scale=-2:720[v1];[s2]scale=-2:1080[v2]');
  assert.equal(after('-var_stream_map'), 'v:0,a:0,name:360p v:1,a:1,name:720p v:2,a:2,name:1080p');
  assert.deepEqual([after('-c:v'), after('-c:a'), after('-f'), after('-hls_time'), after('-hls_playlist_type'), after('-master_pl_name')], ['libx264', 'aac', 'hls', '6', 'vod', 'master.m3u8']);
  assert.deepEqual([after('-b:v:0'), after('-b:v:1'), after('-b:v:2')], ['800k', '2800k', '5000k']);
  assert.match(after('-hls_segment_filename'), /hls\.tmp[\\/]%v_%05d\.ts$/);
  assert.match(args.at(-1), /hls\.tmp[\\/]%v\.m3u8$/);
  assert.equal(args.filter((a) => a === '0:a:0').length, 3, 'the sound goes into every quality');

  // Portrait: the shorter side sets the quality; no sound, so no audio streams.
  const p = hlsArgs('/up/s.mov', '/up/out', parseSourceInfo(portrait));
  assert.equal(p.args[p.args.indexOf('-filter_complex') + 1], '[0:v]split=3[s0][s1][s2];[s0]scale=360:-2[v0];[s1]scale=720:-2[v1];[s2]scale=1080:-2[v2]');
  assert.equal(p.args[p.args.indexOf('-var_stream_map') + 1], 'v:0,name:360p v:1,name:720p v:2,name:1080p');
  assert.ok(!p.args.includes('-c:a') && !p.args.includes('0:a:0'));
});
