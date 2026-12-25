/**
 * How fast pages show their main content (NFR-007) and search answers (NFR-008), measured in Chrome on a production build.
 *
 *   npm run build, then in apps/web: npx next start -p 3100
 *   node tests/tools/page-speed.mjs [http://localhost:3100] [phone|laptop] [visits=3] [paths, separated by commas]
 *
 * "phone" is Lighthouse's slow phone: 1.6 Mbit/s, 150 ms round trip and a processor 4 times slower. LCP must be under 2,500 ms at
 * the 75th percentile, and 95% of searches under 300 ms. Run it with nothing else busy, never beside the tests.
 */
import { chromium } from 'playwright-core';

const [base = 'http://localhost:3100', only = '', visits = '3', paths = '/,/courses,/courses?q=python,/courses/python-essentials-1'] = process.argv.slice(2);
const PROFILES = {
  phone: { viewport: { width: 390, height: 844 }, latency: 150, down: 1.6e6 / 8, up: 750e3 / 8, cpu: 4 },
  laptop: { viewport: { width: 1366, height: 768 }, latency: 40, down: 10e6 / 8, up: 5e6 / 8, cpu: 1 },
};
const percentile = (list, p) => [...list].sort((a, b) => a - b)[Math.ceil(list.length * p) - 1];
let slow = false;

const SEARCHES = ['python', 'pyhton', 'c++', 'beginner', 'data', 'essentials', 'loops', 'programming language'];
const times = [];
for (let i = 0; i < 6; i++) {
  for (const q of SEARCHES) {
    const from = performance.now();
    await (await fetch(`${base}/courses?q=${encodeURIComponent(q)}`)).text();
    if (i) times.push(performance.now() - from); // the first round warms the server up
  }
}
slow ||= percentile(times, 0.95) >= 300;
console.log(`Search: half within ${Math.round(percentile(times, 0.5))} ms, 95% within ${Math.round(percentile(times, 0.95))} ms (limit 300)`);

const browser = await chromium.launch({ channel: 'chrome' });
for (const [name, p] of Object.entries(PROFILES).filter(([n]) => !only || n === only)) {
  for (const path of paths.split(',')) {
    const lcp = [];
    let kb = 0;
    let what = '';
    for (let i = 0; i < Number(visits); i++) {
      const context = await browser.newContext({ viewport: p.viewport, isMobile: name === 'phone' });
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: p.latency, downloadThroughput: p.down, uploadThroughput: p.up });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: p.cpu });
      let bytes = 0;
      cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; });
      await page.goto(base + path, { waitUntil: 'load' });
      await page.waitForTimeout(500);
      await page.screenshot(); // draws a frame: a page at rest may never report its reading
      const r = await page.evaluate(() => new Promise((done) => {
        const seen = [];
        new PerformanceObserver((l) => seen.push(...l.getEntries())).observe({ type: 'largest-contentful-paint', buffered: true });
        setTimeout(() => {
          const e = seen.at(-1);
          // Chrome sometimes reports none for a page that is painted at once: its first paint is used, and said so.
          done(e ? { at: e.startTime, what: e.element?.tagName ?? '' } : { at: performance.getEntriesByName('first-contentful-paint')[0].startTime, what: 'first paint' });
        }, 300);
      }));
      lcp.push(r.at);
      what = r.what;
      kb = Math.round(bytes / 1024);
      await context.close();
    }
    const p75 = Math.round(percentile(lcp, 0.75));
    slow ||= p75 >= 2500;
    console.log(`${name.padEnd(7)}${path.padEnd(32)} main content at ${p75} ms (limit 2500), ${kb} KB, ${what}`);
  }
}
await browser.close();
if (slow) process.exitCode = 1;
