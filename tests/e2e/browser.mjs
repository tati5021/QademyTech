/**
 * Browser journeys: drive the real web app in Chrome (Playwright, with the Chrome already installed on the machine)
 * and keep evidence for every step: the address it was on, what was done, and a screenshot.
 *
 * Screenshots go to docs/testing/screenshots/<test id>/NN-<step>.jpg, and the steps of every journey to
 * docs/testing/results/browser-evidence.json, which the runner (scripts/run.mjs) adds to the test report.
 *
 * A journey can also run in Edge, Firefox or WebKit, Safari's engine (NFR-013). Firefox and WebKit are Playwright's own:
 *   npx playwright-core install firefox webkit
 *
 * TEST_BROWSER_CHANNEL picks the browser (chrome by default; msedge also works). TEST_HEADED=1 shows the window.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright-core';
import { SESSION_COOKIE } from '@qademy/shared';
import { WEB } from './helpers.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SHOTS_DIR = join(ROOT, 'docs', 'testing', 'screenshots');
export const EVIDENCE_FILE = join(ROOT, 'docs', 'testing', 'results', 'browser-evidence.json');

export const DESKTOP = { width: 1366, height: 860 };
export const MOBILE = { width: 360, height: 760 };

let browser;
const engines = {};
/** Edge as installed, or Playwright's Firefox or WebKit; null when this computer doesn't have it. */
export async function launchEngine(name) {
  const options = { headless: !process.env.TEST_HEADED };
  engines[name] ??= await { edge: () => chromium.launch({ ...options, channel: 'msedge' }), firefox: () => firefox.launch(options), webkit: () => webkit.launch(options) }[name]().catch((err) => {
    if (/Executable doesn't exist|is not found at/.test(err.message)) return null;
    throw err;
  });
  return engines[name];
}
/** One Chrome for the whole file; each journey gets its own context (cookies), so journeys do not share a session. */
export async function launch(args = []) {
  browser ??= await chromium.launch({ channel: process.env.TEST_BROWSER_CHANNEL ?? 'chrome', headless: !process.env.TEST_HEADED, args });
  return browser;
}
export async function closeBrowser() {
  await browser?.close();
  browser = undefined;
  for (const name of Object.keys(engines)) {
    await engines[name]?.close();
    delete engines[name];
  }
}

/** @type {Record<string, object>} evidence recorded in this run, by test case ID */
const recorded = {};

const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
const pathOf = (url) => {
  const u = new URL(url);
  return u.origin === new URL(WEB).origin ? u.pathname + u.search + u.hash : url;
};

/**
 * Start a journey for a test case: a fresh browser context and page, with evidence kept as it goes.
 * @param {string} id test case ID, e.g. UI-05
 * @param {{ viewport?: {width: number, height: number}, session?: string, joins?: object }} [options] session: sign in with this session token;
 *   consent: the cookie choices already made (NFR-005), all allowed unless given; null: none yet, so the banner asks
 *   engine: edge, firefox or webkit instead of Chrome
 *   joins: another journey of the same case, for a second device: its steps and screenshots go with that journey's
 */
export async function journey(id, { viewport = DESKTOP, session, timezoneId = 'Asia/Kolkata', joins, engine, consent = 'v2.partners.videos.statistics' } = {}) {
  const b = engine ? await launchEngine(engine) : await launch();
  // The browser's time zone: India unless a case sets another (FR-ACC-007 suggests the device's).
  const context = await b.newContext({ viewport, deviceScaleFactor: 1, locale: 'en-IN', timezoneId });
  if (session) await context.addCookies([{ name: SESSION_COOKIE, value: session, url: WEB }]);
  if (consent) {
    const choice = () => context.addCookies([{ name: 'qademy_consent', value: consent, url: WEB }]);
    await choice();
    // Tests log out by clearing the cookies; the choice stays, as it does when a person logs out.
    const clear = context.clearCookies.bind(context);
    context.clearCookies = async (options) => {
      await clear(options);
      if (!options) await choice();
    };
  }
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on('dialog', (d) => d.accept()); // the quiz asks before submitting with unanswered questions

  if (!joins) rmSync(join(SHOTS_DIR, id), { recursive: true, force: true });
  mkdirSync(join(SHOTS_DIR, id), { recursive: true });
  const evidence = joins?.evidence ?? { id, ranAt: new Date().toISOString(), viewport: `${viewport.width} x ${viewport.height}`, steps: [], paths: [], failedRequests: [], consoleErrors: [] };
  recorded[id] = evidence;

  // Every address the main frame visits, in order (repeats in a row collapsed).
  page.on('framenavigated', (frame) => {
    if (frame !== page.mainFrame()) return;
    const p = pathOf(frame.url());
    if (p !== 'about:blank' && evidence.paths.at(-1) !== p) evidence.paths.push(p);
  });
  // Failed requests, with their address (the browser's console only gives the status).
  page.on('response', (r) => {
    if (r.status() >= 400) evidence.failedRequests.push(`${r.status()} ${r.request().method()} ${pathOf(r.url())}`);
  });
  page.on('console', (m) => {
    // Next's dev overlay and React DevTools hints are noise; keep real errors.
    if (m.type() === 'error' && !/Download the React DevTools|\[Fast Refresh\]|favicon|Failed to load resource/i.test(m.text())) evidence.consoleErrors.push(m.text().slice(0, 300));
  });

  return {
    page,
    context,
    evidence,
    /** Go to a site path and wait for the page to settle. */
    async go(path) {
      await page.goto(WEB + path, { waitUntil: 'load' });
      await settle(page);
    },
    /**
     * Record a step: what was done (and seen), the address, and a screenshot.
     * @param {string} action
     * @param {{ fullPage?: boolean, shot?: boolean }} [o]
     */
    async step(action, { fullPage = false, shot = true } = {}) {
      await settle(page);
      const n = evidence.steps.length + 1;
      const file = `${String(n).padStart(2, '0')}-${slugify(action)}.jpg`;
      if (shot) await page.screenshot({ path: join(SHOTS_DIR, id, file), fullPage, type: 'jpeg', quality: 72, animations: 'disabled', caret: 'initial' });
      evidence.steps.push({ n, action, path: pathOf(page.url()), screenshot: shot ? `screenshots/${id}/${file}` : null });
    },
    async close() {
      await context.close();
    },
  };
}

/** Wait for the network to go quiet and fonts to load, so screenshots show the finished page. */
export async function settle(page) {
  await page.waitForLoadState('load').catch(() => {});
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {});
  await page.evaluate(() => document.fonts?.ready).catch(() => {});
  await page.waitForTimeout(250);
}

/** The course player's frame (same origin, under /learn-player/). */
export async function playerFrame(page) {
  const handle = await page.waitForSelector('iframe[src*="/learn-player/"]');
  const frame = await handle.contentFrame();
  await frame.waitForLoadState('load');
  await frame.waitForSelector('body');
  await page.waitForTimeout(800);
  return frame;
}

/** Merge this file's evidence into the evidence file (other journeys' evidence from earlier runs is kept). */
export function saveEvidence() {
  let all = {};
  try {
    all = JSON.parse(readFileSync(EVIDENCE_FILE, 'utf8'));
  } catch {
    // first run
  }
  mkdirSync(dirname(EVIDENCE_FILE), { recursive: true });
  writeFileSync(EVIDENCE_FILE, JSON.stringify({ ...all, ...recorded }, null, 2) + '\n');
}
