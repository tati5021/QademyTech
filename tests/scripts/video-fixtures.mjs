/**
 * Test videos for the video player (FR-LRN-001), made without ffmpeg: Chrome records a canvas to fragmented MP4
 * (MediaRecorder), and each recording is split into an HLS init segment (ftyp + moov) and one media segment
 * (moof + mdat). Three qualities, 360p, 720p and 1080p, each showing its height and a running clock, make an HLS
 * stream with a master playlist; the 360p recording is also kept whole as a plain .mp4 file. Captions are a WebVTT file.
 *
 * serveFixtures() serves them over http on 127.0.0.1 with CORS, as a CDN would, with byte ranges for the .mp4.
 */
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';

export const QUALITIES = [
  { height: 360, width: 640, kbps: 600 },
  { height: 720, width: 1280, kbps: 1500 },
  { height: 1080, width: 1920, kbps: 3000 },
];
export const SECONDS = 6;
export const CAPTION_TEXT = 'Hello from the Qademy captions';

/** Record one quality in Chrome; returns the fragmented MP4's bytes. */
async function record(page, { width, height, kbps }) {
  const bytes = await page.evaluate(
    async ({ width, height, kbps, seconds }) => {
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      document.body.append(c);
      const g = c.getContext('2d');
      const stream = c.captureStream(30);
      const rec = new MediaRecorder(stream, { mimeType: 'video/mp4;codecs=avc1', videoBitsPerSecond: kbps * 1000 });
      const chunks = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.start(250);
      const t0 = performance.now();
      await new Promise((done) => {
        const draw = () => {
          const t = (performance.now() - t0) / 1000;
          g.fillStyle = `hsl(${(t * 40) % 360}, 55%, 32%)`;
          g.fillRect(0, 0, width, height);
          g.fillStyle = '#fff';
          g.font = `bold ${Math.round(height / 6)}px sans-serif`;
          g.fillText(`${height}p`, width * 0.08, height * 0.45);
          g.font = `${Math.round(height / 10)}px monospace`;
          g.fillText(`${t.toFixed(1)} s`, width * 0.08, height * 0.7);
          if (t >= seconds) done();
          else setTimeout(draw, 1000 / 30);
        };
        draw();
      });
      rec.stop();
      await new Promise((r) => (rec.onstop = r));
      c.remove();
      return Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer()));
    },
    { width, height, kbps, seconds: SECONDS },
  );
  return Buffer.from(bytes);
}

/** The top-level boxes of an MP4: [{ type, start, end }]. */
function boxes(buf) {
  const out = [];
  for (let at = 0; at + 8 <= buf.length; ) {
    let size = buf.readUInt32BE(at);
    const type = buf.toString('latin1', at + 4, at + 8);
    if (size === 1) size = Number(buf.readBigUInt64BE(at + 8));
    if (size === 0) size = buf.length - at;
    out.push({ type, start: at, end: at + size });
    at += size;
  }
  return out;
}

/** Make the test videos in `dir` (once: an existing set is reused). Returns the file names. */
export async function makeVideoFixtures(dir) {
  const files = { master: 'hls/master.m3u8', mp4: 'file/clip-360p.mp4', captions: 'captions/en.vtt', captionsHi: 'captions/hi.vtt' };
  if (existsSync(join(dir, 'done.json'))) return files;
  mkdirSync(join(dir, 'hls'), { recursive: true });
  mkdirSync(join(dir, 'file'), { recursive: true });
  mkdirSync(join(dir, 'captions'), { recursive: true });
  // Software rendering: headless Chrome's canvas capture records nothing without it.
  const browser = await chromium.launch({ channel: process.env.TEST_BROWSER_CHANNEL ?? 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    await page.goto('about:blank');
    const variants = [];
    for (const q of QUALITIES) {
      const mp4 = await record(page, q);
      const parts = boxes(mp4);
      const moov = parts.find((b) => b.type === 'moov');
      const media = parts.filter((b) => b.type === 'moof' || b.type === 'mdat');
      if (!moov || !media.length) throw new Error(`The ${q.height}p recording is not a fragmented MP4 (${parts.map((b) => b.type).join(', ')})`);
      const name = `${q.height}p`;
      mkdirSync(join(dir, 'hls', name), { recursive: true });
      writeFileSync(join(dir, 'hls', name, 'init.mp4'), mp4.subarray(0, moov.end));
      writeFileSync(join(dir, 'hls', name, 'seg0.m4s'), Buffer.concat(media.map((b) => mp4.subarray(b.start, b.end))));
      writeFileSync(
        join(dir, 'hls', name, 'index.m3u8'),
        `#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-TARGETDURATION:${SECONDS}\n#EXT-X-PLAYLIST-TYPE:VOD\n#EXT-X-MAP:URI="init.mp4"\n#EXTINF:${SECONDS}.0,\nseg0.m4s\n#EXT-X-ENDLIST\n`,
      );
      variants.push(`#EXT-X-STREAM-INF:BANDWIDTH=${q.kbps * 1000},RESOLUTION=${q.width}x${q.height}\n${name}/index.m3u8`);
      if (q.height === 360) writeFileSync(join(dir, files.mp4), mp4);
    }
    writeFileSync(join(dir, files.master), `#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-INDEPENDENT-SEGMENTS\n${variants.join('\n')}\n`);
    writeFileSync(join(dir, files.captions), `WEBVTT\n\n00:00:00.000 --> 00:00:${String(SECONDS).padStart(2, '0')}.000\n${CAPTION_TEXT}\n`);
    writeFileSync(join(dir, files.captionsHi), `WEBVTT\n\n00:00:00.000 --> 00:00:${String(SECONDS).padStart(2, '0')}.000\nक़ाडेमी से नमस्ते\n`);
    writeFileSync(join(dir, 'done.json'), JSON.stringify({ made: new Date().toISOString(), qualities: QUALITIES.map((q) => q.height) }));
  } finally {
    await browser.close();
  }
  return files;
}

const TYPES = { '.m3u8': 'application/vnd.apple.mpegurl', '.mp4': 'video/mp4', '.m4s': 'video/iso.segment', '.vtt': 'text/vtt; charset=utf-8' };

/** Serve `dir` on 127.0.0.1 (a free port) with CORS and byte ranges. Returns { base, requests, close }. */
export async function serveFixtures(dir) {
  const requests = [];
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^[\\/]+/, '');
    requests.push(path.replaceAll('\\', '/'));
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Range');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range');
    if (req.method === 'OPTIONS') return res.writeHead(204).end();
    const file = join(dir, path);
    if (path.startsWith('..') || !existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end();
    const size = statSync(file).size;
    res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
    res.setHeader('Accept-Ranges', 'bytes');
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    if (range) {
      const start = range[1] ? Number(range[1]) : size - Number(range[2]);
      const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      res.writeHead(206, { 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
      return createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { 'Content-Length': size });
    createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { base, requests, close: () => new Promise((r) => server.close(r)) };
}

/** Read a fixture file (for checks). */
export const fixture = (dir, file) => readFileSync(join(dir, file));
