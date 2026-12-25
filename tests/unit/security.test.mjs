/** Security (NFR-004): sealed lesson code, addresses to go on to, headers, other sites, secrets and video files (UT-SEC-01 to UT-SEC-06). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { COUNTRY_HEADERS, countryHeaders, priceCountryOf, safePath, visitorCountry } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

const security = () => import('../../apps/api/dist/security.js');

tc('UT-SEC-01', async () => {
  const { canSealPlayer, canSealTryIt, sealPlayer, sealTryIt, PLAYER_SEALED } = await import('../../apps/api/dist/modules/learning/player-sealed.js');
  // Every course player in use: the templates new courses get, and the published courses and drafts.
  const root = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR, '..') : null;
  const found = { 'player.js': new Set(), 'try-it.js': new Set() };
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (found[name] && /[\\/]js$/.test(dir)) found[name].add(readFileSync(path, 'utf8'));
    }
  };
  if (root) for (const part of ['templates', 'published', 'drafts']) { try { walk(join(root, part)); } catch { /* not there */ } }
  // No course files here, as in GitHub's checks: the same shapes, shortened.
  if (!found['player.js'].size) found['player.js'].add('await loadPython();\nx();\ntry { await pyodide.runPythonAsync(code.value, { globals: ns }); }\nfinally {}\nprint("\\n>>> Program finished\\n", "sys");\nloadPyodide({});');
  if (!found['try-it.js'].size) found['try-it.js'].add('workers[key] = new Worker(workerUrl);');
  for (const source of found['player.js']) {
    assert.ok(canSealPlayer(source));
    const out = sealPlayer(source);
    assert.ok(out.includes('window.__qademySealed.python('));
    assert.ok(!out.includes('runPythonAsync') && !/[^.]\bloadPyodide\(/.test(out), 'nothing runs Python in the page');
    if (root) assert.doesNotThrow(() => new Function(out), 'still a working script');
  }
  for (const source of found['try-it.js']) {
    assert.ok(canSealTryIt(source));
    const out = sealTryIt(source);
    assert.ok(out.includes('window.__qademySealed.worker(WORKER)') && !/\bnew Worker\(/.test(out));
    if (root) assert.doesNotThrow(() => new Function(out));
  }
  // A player it doesn't know can't run Python at all.
  assert.equal(sealPlayer('p = await loadPyodide({});'), 'p = await window.__qademySealed.refuse({});');
  assert.equal(sealTryIt('w = new Worker(other);'), 'w = window.__qademySealed.refuse(other);');
  assert.doesNotThrow(() => new Function(PLAYER_SEALED));
  assert.deepEqual(PLAYER_SEALED.match(/"sandbox", "[^"]*"/g), ['"sandbox", "allow-scripts allow-modals"'], 'never allow-same-origin');
});

tc('UT-SEC-02', () => {
  for (const good of ['/', '/my-learning', '/courses/a?coupon=X&y=1#reviews', '/courses/नमस्ते', '/a//b']) assert.equal(safePath(good), good);
  for (const bad of ['', '//evil.example', '/\\evil.example', '/\t/evil.example', '/\n/evil.example', '/\r\\evil.example', '/a\\b', '\t//evil.example', 'https://evil.example', 'javascript:alert(1)', 'evil', ` /x`, '/' + 'a'.repeat(2000), null, undefined, ['/x'], 7]) {
    assert.equal(safePath(bad), null, JSON.stringify(bad));
  }
  // What it lets through stays on the site, as a browser reads it.
  for (let c = 0; c < 128; c++) {
    const next = safePath(`/${String.fromCharCode(c)}/evil.example`);
    if (next) assert.equal(new URL(next, 'https://qademy.test').origin, 'https://qademy.test', `character ${c}`);
  }
});

tc('UT-SEC-03', async () => {
  const { securityHeaders, fromOwnSite, ownOrigins, sameSiteOnly } = await security();
  const headersOf = (env) => {
    const h = {};
    securityHeaders(env)({}, { setHeader: (k, v) => (h[k] = v) }, () => (h.next = true));
    return h;
  };
  const dev = headersOf({});
  assert.ok(dev.next && dev['X-Content-Type-Options'] === 'nosniff' && dev['X-Frame-Options'] === 'SAMEORIGIN' && dev['Content-Security-Policy'].includes("frame-ancestors 'self'"));
  assert.equal(dev['Strict-Transport-Security'], undefined, 'not on plain HTTP in development');
  assert.match(headersOf({ NODE_ENV: 'production' })['Strict-Transport-Security'], /max-age=31536000/);

  const env = { CORS_ORIGIN: 'https://qademy.test', APP_URL: 'https://www.qademy.test/' };
  const own = ownOrigins(env);
  assert.deepEqual([...own], ['https://qademy.test', 'https://www.qademy.test']);
  for (const origin of ['https://evil.example', 'null', '', 'https://qademy.test.evil.example', 'http://qademy.test']) {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.equal(fromOwnSite(method, origin, own), false, `${method} from ${origin}`);
    assert.equal(fromOwnSite('GET', origin, own), true);
  }
  assert.ok(fromOwnSite('POST', 'https://qademy.test', own) && fromOwnSite('POST', undefined, own), 'its own pages, and servers');
  let passed;
  sameSiteOnly(env)({ method: 'POST', headers: { origin: 'https://evil.example' } }, {}, (e) => (passed = e));
  assert.deepEqual([passed.getStatus(), passed.getResponse().code], [403, 'OTHER_SITE']);
});

tc('UT-SEC-04', async () => {
  const { secretProblems } = await security();
  const good = { NODE_ENV: 'production', AUTH_SECRET: 'x'.repeat(40), DATABASE_URL: 'postgresql://site:long-password@db/qademy' };
  assert.deepEqual(secretProblems(good), []);
  assert.deepEqual(secretProblems({ AUTH_SECRET: 'change-me' }), [], 'development starts with the example file');
  for (const [more, about] of [
    [{ AUTH_SECRET: undefined }, /AUTH_SECRET is not set/],
    [{ AUTH_SECRET: '' }, /AUTH_SECRET is not set/],
    [{ AUTH_SECRET: 'change-me' }, /AUTH_SECRET is too short/],
    [{ AUTH_SECRET: undefined, JWT_ACCESS_SECRET: 'change-me' }, /JWT_ACCESS_SECRET is too short/],
    [{ DATABASE_URL: 'postgresql://qademy:qademy@localhost:5432/qademy' }, /DATABASE_URL/],
    [{ MEILI_MASTER_KEY: 'qademy-dev-master-key' }, /MEILI_MASTER_KEY/],
    [{ S3_SECRET_KEY: 'qademy-secret' }, /S3_SECRET_KEY/],
  ]) {
    const problems = secretProblems({ ...good, ...more });
    assert.equal(problems.length, 1);
    assert.match(problems[0], about);
    assert.ok(!/change-me|qademy:qademy|dev-master|qademy-secret/.test(problems[0]), 'the value itself is never shown');
  }
});

tc('UT-SEC-05', async () => {
  const { hlsArgs, SOURCE_ONLY } = await import('../../apps/worker/dist/jobs/video-transcode.js');
  const { args } = hlsArgs('in.mp4', 'out', { width: 640, height: 360, durationSeconds: 5, hasAudio: false });
  const at = args.indexOf('-i');
  assert.deepEqual(args.slice(at - SOURCE_ONLY.length, at), SOURCE_ONLY, 'they apply to the file read');
  const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
  if (spawnSync(ffmpeg, ['-version']).error) return; // no ffmpeg here
  const dir = mkdtempSync(join(tmpdir(), 'qademy-sec-'));
  try {
    writeFileSync(join(dir, 'other.txt'), 'something private');
    const lists = { 'a.mp4': 'ffconcat version 1.0\nfile other.txt\n', 'b.mp4': '#EXTM3U\n#EXT-X-TARGETDURATION:9\n#EXTINF:9,\nother.txt\n#EXT-X-ENDLIST\n' };
    for (const [name, text] of Object.entries(lists)) {
      writeFileSync(join(dir, name), text);
      const r = spawnSync(ffmpeg, ['-hide_banner', ...SOURCE_ONLY, '-i', join(dir, name)], { encoding: 'utf8' });
      assert.notEqual(r.status, 0);
      assert.ok(!r.stderr.includes('other.txt'), `${name}: the file it names is not opened`);
    }
    // A real video still reads.
    const real = join(dir, 'real.mp4');
    assert.equal(spawnSync(ffmpeg, ['-hide_banner', '-f', 'lavfi', '-i', 'color=size=64x64:duration=0.2', real]).status, 0);
    assert.match(spawnSync(ffmpeg, ['-hide_banner', ...SOURCE_ONLY, '-i', real], { encoding: 'utf8' }).stderr, /Video: /);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

tc('UT-SEC-06', () => {
  const live = { NODE_ENV: 'production' };
  const cloudflare = { ...live, COUNTRY_HEADER: ' CF-IPCountry ' };
  assert.deepEqual(countryHeaders({}), COUNTRY_HEADERS, 'any of them while developing');
  assert.deepEqual(countryHeaders(live), []);
  assert.deepEqual(countryHeaders({ ...live, COUNTRY_HEADER: 'not a header' }), []);
  assert.deepEqual(countryHeaders(cloudflare), ['cf-ipcountry']);
  const seen = (headers, env) => visitorCountry((n) => headers[n], env);
  const lk = { country: 'LK' };
  // Not named: a made-up header changes nothing, and nobody gets a regional price.
  for (const name of COUNTRY_HEADERS) assert.equal(seen({ [name]: 'LK' }, live), null);
  assert.equal(priceCountryOf(lk, null, live), null, 'a country chosen at sign-up is not enough');
  assert.equal(priceCountryOf(null, null, live), null);
  // Named: only that header counts, beside any other a visitor adds.
  assert.equal(seen({ 'cf-ipcountry': 'IN', 'cloudfront-viewer-country': 'LK', 'x-vercel-ip-country': 'LK' }, cloudflare), 'IN');
  assert.equal(seen({ 'x-vercel-ip-country': 'LK' }, cloudflare), null);
  assert.equal(priceCountryOf(lk, seen({ 'cf-ipcountry': 'LK' }, cloudflare), cloudflare), 'LK');
  assert.equal(priceCountryOf(lk, seen({ 'cf-ipcountry': 'IN' }, cloudflare), cloudflare), null);
  assert.equal(priceCountryOf(lk, seen({ 'cf-ipcountry': 'XX' }, cloudflare), cloudflare), null, 'the network doesn’t know');
  assert.equal(priceCountryOf(null, 'LK', cloudflare), 'LK', 'a guest seen there');
});
