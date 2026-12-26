import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/**
 * The Qademy brand (packages/brand) applied to the course packages' own player, without changing the packages:
 *
 *  - qademy-brand.css: the brand palette mapped onto the player's colour variables for its default theme
 *    ("Qademy Classic"), Plus Jakarta Sans and Inter, flat progress bars, and a lock icon for locked pages.
 *    The player's other themes (Midnight, Sepia, Ocean, High contrast) stay as reading options.
 *  - The player's logo, favicon and watermark images are replaced by the brand logos and a watermark built from them.
 *  - _brand/fonts.css and _brand/fonts/*: the brand's self-hosted fonts (they include the ₹ sign).
 *
 * Only the brand's palette variables (--teal-600, --gray-900 ...) are taken from tokens.css. Its semantic variables
 * are not, because some share a name with the player's own (--accent is amber in the brand, teal text in the player).
 */
const BRAND_DIR = dirname(require.resolve('@qademy/brand/tokens.json'));
const brandFile = (rel: string) => readFileSync(join(BRAND_DIR, rel));

/** Where each brand asset comes from, by the path the player asks for. */
const LOGOS: Record<string, string> = {
  'img/logo.svg': 'logos/qademy-logo.svg',
  'img/logo-dark.svg': 'logos/qademy-logo-reversed.svg',
  'img/favicon.svg': 'logos/qademy-mark.svg',
};
const FONTS = new Set(['Inter-Variable.woff2', 'PlusJakartaSans-Variable.woff2']);

/** The player's default theme, whichever way it is selected (no attribute yet, or data-theme="classic"). */
const CLASSIC = ':root:not([data-theme]), [data-theme="classic"]';
const IN_CLASSIC = ':is(html:not([data-theme]), html[data-theme="classic"])';

const OVERRIDES = `
/* ---- the brand palette on the player's default theme ---- */
${CLASSIC} {
  --brand: var(--teal-600); --brand-hover: var(--teal-700); --brand-dark: var(--gray-900); --brand-ink: var(--gray-900);
  --accent: var(--teal-700); --on-brand: var(--white); --on-accent: var(--white);
  --ink: var(--gray-900); --muted: var(--gray-600); --line: var(--gray-200);
  --paper: var(--white); --panel: var(--white); --surface: var(--white); --surface-alt: var(--gray-50);
  --code-bg: var(--gray-100); --code-ink: var(--teal-800); --editor-ink: var(--gray-900); --console-bg: var(--white);
  --ok: var(--success-600); --bad: var(--danger-600); --warn: var(--warning-700);
  --tint: var(--teal-50); --tint-strong: var(--teal-100);
  --tint-ok: var(--success-50); --tint-warn: var(--warning-50); --tint-bad: var(--danger-50);
  --table-bg: rgba(255,255,255,.92); --opt-bg: rgba(255,255,255,.9); --callout-bg: var(--teal-50);
  --out-bg: var(--gray-50); --out-head: var(--teal-50); --out-ink: var(--teal-700); --codebox-head: var(--gray-50);
  --quiz-bg: var(--gray-100); --quiz-q-bg: var(--white);
  --track: var(--teal-100); --mark: var(--gray-300);
  --dot-ok: var(--success-50); --dot-ok-line: var(--success-600);
  --dot-no: var(--danger-50); --dot-no-line: var(--danger-600);
  --dot-on: var(--teal-50); --dot-on-line: var(--teal-500);
  --handle: var(--gray-100); --handle-grip: var(--gray-400); --handle-hover: var(--teal-100);
  --pop-tools: var(--gray-900); --icon-ink: var(--gray-700); --bar-ink: var(--gray-100);
  --side-ink: var(--gray-100); --side-ink-2: var(--gray-300); --side-head: var(--teal-300); --side-tick: var(--teal-300);
  --sb-bg: var(--gray-50); --sb-line: var(--gray-200); --sb-step: var(--gray-100); --sb-step-ink: var(--teal-600);
  --sb-thumb: var(--teal-400); --sb-thumb-on: var(--teal-600); --sb-off: var(--gray-200); --sb-off-ink: var(--gray-400);
  --dg-fill: var(--teal-50); --dg-stroke: var(--teal-500);
  --dg-fill-2: var(--amber-50); --dg-stroke-2: var(--amber-500);
  --dg-fill-3: var(--gray-50); --dg-stroke-3: var(--gray-600);
  --dg-text: var(--gray-900); --dg-sub: var(--gray-600); --dg-line: var(--gray-600);
  --preview-bg: var(--white); --preview-note: var(--gray-600);
}

/* ---- the site's dark theme (FR-LRN-013) on the player's dark theme, Midnight: the same colours as the site's
   [data-theme="dark"] (apps/web/src/app/globals.css), each text pair at least 4.5:1 ---- */
[data-theme="midnight"] {
  --brand: #4fc1b3; --brand-hover: #73d0c4; --brand-dark: #0b0d10; --brand-ink: #9fd8cf;
  --accent: #62c7bb; --on-brand: #08332f; --on-accent: #08332f;
  --ink: #e6e8eb; --muted: #a8afb8; --line: #2f343b;
  --paper: #121417; --panel: #191c20; --surface: #191c20; --surface-alt: #23272d;
  --code-bg: #23272d; --code-ink: #9fd8cf; --editor-ink: #e6e8eb; --console-bg: #0f1114;
  --ok: #5cc983; --bad: #f28b82; --warn: #f0b35a;
  --tint: #10302c; --tint-strong: #163f3a;
  --tint-ok: #10291a; --tint-warn: #33250c; --tint-bad: #3a1614;
  --table-bg: rgba(25,28,32,.92); --opt-bg: rgba(25,28,32,.9); --callout-bg: #10302c;
  --out-bg: #0f2a27; --out-head: #133a36; --out-ink: #73d0c4; --codebox-head: #23272d;
  --quiz-bg: #0b0d10; --quiz-q-bg: #191c20;
  --track: #163f3a; --mark: #4a515a;
  --dot-ok: #10291a; --dot-ok-line: #5cc983; --dot-no: #3a1614; --dot-no-line: #f28b82;
  --dot-on: #10302c; --dot-on-line: #4fc1b3;
  --handle: #23272d; --handle-grip: #6e7680; --handle-hover: #163f3a;
  --pop-tools: #0b0d10; --icon-ink: #e6e8eb; --bar-ink: #e6e8eb;
  --side-ink: #e6e8eb; --side-ink-2: #a8afb8; --side-head: #62c7bb; --side-tick: #62c7bb;
  --sb-bg: #0b0d10; --sb-line: #2f343b; --sb-step: #163f3a; --sb-step-ink: #9fd8cf;
  --sb-thumb: #2fa295; --sb-thumb-on: #4fc1b3; --sb-off: #2f343b; --sb-off-ink: #6e7680;
  --dg-fill: #10302c; --dg-stroke: #4fc1b3; --dg-fill-2: #2b2112; --dg-stroke-2: #f5b331;
  --dg-fill-3: #23272d; --dg-stroke-3: #a8afb8; --dg-text: #e6e8eb; --dg-sub: #a8afb8; --dg-line: #a8afb8;
  --preview-bg: #121417; --preview-note: #a8afb8;
}
html[data-theme="midnight"] .bar i { background: #4fc1b3; }
html[data-theme="midnight"] .quiz-card { box-shadow: none; border: 1px solid var(--line); }
html[data-theme="midnight"] .btn { font-weight: 700; border-radius: 8px; }
html[data-theme="midnight"] .run-btn { border-radius: 8px; font-weight: 700; }

/* ---- type: Inter for text, Plus Jakarta Sans bold for headings ---- */
:root {
  --font: Inter, "Segoe UI", system-ui, -apple-system, Roboto, sans-serif;
  --font-heading: "Plus Jakarta Sans", "Segoe UI", system-ui, -apple-system, sans-serif;
}
h1, h2, h3, h4 { font-weight: 700; }
.text-pane h1 { letter-spacing: -0.02em; }

/* ---- shapes: flat bars, flat cards with a border, 8px buttons ---- */
${IN_CLASSIC} .bar i { background: var(--teal-500); }
${IN_CLASSIC} .quiz-card { box-shadow: none; border: 1px solid var(--line); }
${IN_CLASSIC} .scrim { background: rgba(22,25,29,.4); }
${IN_CLASSIC} .btn { font-weight: 700; border-radius: 8px; }
${IN_CLASSIC} .btn.ghost { border-color: var(--gray-900); color: var(--gray-900); }
${IN_CLASSIC} .run-btn { border-radius: 8px; font-weight: 700; }
.brand img { height: 32px; }

/* ---- inside the site, the /learn page's bar already shows the logo ---- */
html.in-site .brand { display: none; }

/* ---- how long each page, lesson and module takes, at the right of the contents list (FR-LRN-004) ---- */
.toc-time { margin-left: auto; flex: none; white-space: nowrap; font-size: 11px; font-weight: 400; color: var(--side-ink-2); font-variant-numeric: tabular-nums; }
.toc-page .tag + .toc-time { margin-left: 0; }
.toc-page .tag { flex: none; }
.toc-page.current .toc-time { color: inherit; }

/* ---- locked pages: a lock icon instead of an emoji ---- */
.toc-page.locked > span:nth-child(2)::after {
  content: ""; display: inline-block; width: 12px; height: 12px; margin-left: 6px; vertical-align: -1px; opacity: .75;
  background: currentColor;
  -webkit-mask: var(--lock-icon) center / contain no-repeat; mask: var(--lock-icon) center / contain no-repeat;
}
:root {
  --lock-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect width='18' height='11' x='3' y='11' rx='2'/%3E%3Cpath d='M7 11V7a5 5 0 0 1 10 0v4'/%3E%3C/svg%3E");
}
.lock-note { display: flex; gap: 12px; align-items: flex-start; }
.lock-note::before {
  content: ""; flex: none; width: 20px; height: 20px; margin-top: 2px; background: var(--brand);
  -webkit-mask: var(--lock-icon) center / contain no-repeat; mask: var(--lock-icon) center / contain no-repeat;
}
.lock-note p:last-child { margin-bottom: 0; }

/* ---- the lecture's summary under its video (FR-ADV-002) ---- */
.qademy-summary { margin: 0 0 1.4em; padding: 12px 16px; border: 1px solid var(--border, rgba(0,0,0,.12)); border-radius: 10px; }
.qademy-summary > summary { cursor: pointer; font-weight: 700; }
.qademy-summary > p { margin: 10px 0 0; }
.qademy-summary > ul { margin: 8px 0 0; padding-left: 1.3em; }
.qademy-summary > .qademy-summary-note { font-size: .85em; opacity: .8; }

/* ---- a page's downloads (FR-LRN-005) ---- */
:root {
  --download-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4'/%3E%3Cpath d='m7 10 5 5 5-5'/%3E%3Cpath d='M12 15V3'/%3E%3C/svg%3E");
}
.qademy-downloads { margin-top: 28px; padding: 14px 16px; border: 1px solid var(--border, rgba(0,0,0,.12)); border-radius: 10px; }
.qademy-downloads h3 { margin: 0 0 8px; font-size: 1rem; }
.qademy-downloads ul { margin: 0; padding: 0; list-style: none; }
.qademy-downloads li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; padding: 6px 0; }
.qademy-downloads li + li { border-top: 1px solid var(--border, rgba(0,0,0,.08)); }
.qademy-downloads a { font-weight: 600; overflow-wrap: anywhere; }
.qademy-downloads a::before {
  content: ""; display: inline-block; width: 15px; height: 15px; margin-right: 8px; vertical-align: -2px; background: currentColor;
  -webkit-mask: var(--download-icon) center / contain no-repeat; mask: var(--download-icon) center / contain no-repeat;
}
.qademy-downloads-meta { font-size: .85em; opacity: .7; }
`;

/** The brand's palette variables (colours only) from the generated tokens.css. */
function palette(): string {
  const css = brandFile('tokens.css').toString('utf8');
  const vars = css.match(/--(?:teal|amber|gray|success|warning|danger|info)-\d+:\s*#[0-9a-fA-F]{3,8};|--white:\s*#[0-9a-fA-F]{3,8};/g) ?? [];
  if (vars.length < 20) throw new Error('The brand palette was not found in @qademy/brand/tokens.css');
  return `:root {\n  ${vars.join('\n  ')}\n}\n`;
}

/** The inside of an SVG file: everything between its root tags, without the <title>. */
const svgInner = (svg: string) => svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<title>[\s\S]*?<\/title>/, '');

/** A 300 × 170 tile with the brand logo, faint and slightly turned, for the background of text panes. */
function watermark(logo: string, opacity: number): string {
  // The logo is 279 × 64; at half size it is centred in the tile.
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="170" viewBox="0 0 300 170">' +
    `<g opacity="${opacity}" transform="rotate(-12 150 85) translate(80.25 69) scale(.5)">${svgInner(logo)}</g></svg>`
  );
}

export interface BrandFile {
  body: string | Buffer;
  contentType: string;
}

const SVG = 'image/svg+xml';
let cssCache: string | undefined;

/** The brand's version of a file the player asks for, or undefined when the package's own file should be served. */
export function brandFileFor(path: string): BrandFile | undefined {
  if (path === 'qademy-brand.css') {
    cssCache ??= `/* Qademy brand for the course player. Served by the API; see apps/api/src/modules/learning/player-brand.ts */\n${palette()}${OVERRIDES}`;
    return { body: cssCache, contentType: 'text/css; charset=utf-8' };
  }
  if (LOGOS[path]) return { body: brandFile(LOGOS[path]), contentType: SVG };
  if (path === 'img/watermark.svg') return { body: watermark(brandFile('logos/qademy-logo.svg').toString('utf8'), 0.05), contentType: SVG };
  if (path === 'img/watermark-dark.svg') return { body: watermark(brandFile('logos/qademy-logo-reversed.svg').toString('utf8'), 0.07), contentType: SVG };
  if (path === '_brand/fonts.css') return { body: brandFile('fonts.css'), contentType: 'text/css; charset=utf-8' };
  const font = /^_brand\/fonts\/([A-Za-z-]+\.woff2)$/.exec(path)?.[1];
  if (font && FONTS.has(font)) return { body: brandFile(`fonts/${font}`), contentType: 'font/woff2' };
  return undefined;
}

/** The tags index.html gets after the package's own stylesheet: brand fonts, then the brand layer. */
export const BRAND_LINKS = '<link rel="stylesheet" href="_brand/fonts.css">\n<link rel="stylesheet" href="qademy-brand.css">';
