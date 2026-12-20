# Qademy

**Learn skills that move you forward.**

Qademy is an online learning marketplace: instructors publish video courses, and learners find, buy, finish and get certified on them. The brand should feel like a **trusted, modern classroom**: calm and credible enough for someone paying for a course, and warm enough that learning feels within reach.

The layout follows the conventions learners already know from large course marketplaces: a white canvas, dense course grids, bold titles, star ratings and clear prices. The identity on top of that is Qademy's own: deep teal, a warm amber accent, and Plus Jakarta Sans headings.

---

## 1. Brand personality

| We are | We are not |
| --- | --- |
| Clear: one idea per sentence, one primary action per screen | Clever at the expense of clarity |
| Encouraging: progress, not perfection | Pushy or salesy ("LAST CHANCE!!!") |
| Credible: real numbers, real instructors | Corporate or cold |
| Practical: outcomes and skills | Academic or jargon-heavy |

### Voice and writing

- **Sentence case everywhere**: buttons, headings, menus. "Add to cart", not "Add To Cart" or "ADD TO CART".
- **Speak to the learner as "you"**; Qademy is "we" only in policy and support text.
- **Lead with the outcome**: "Build dashboards your team will use" beats "Comprehensive Power BI course".
- **Numbers are specific**: "4.7 (12,480 ratings)", "38 hours", "Updated 11/2026".
- **Prices** use the learner's currency symbol, no decimals when whole: `₹499`, `$12.99`.
- Calls to action are verbs: *Enroll now*, *Continue learning*, *Start course*, *Get certificate*.
- Never use emoji in UI text.

---

## 2. Logo

The mark is a **Q** in a teal tile. The amber tail cuts through the ring like a rising line, a quiet nod to progress. The wordmark is lowercase *qademy*, set in Plus Jakarta Sans ExtraBold and converted to outlines.

| File | Use |
| --- | --- |
| `logos/qademy-logo.svg` | Default lockup on white and light backgrounds (site header, emails, certificates) |
| `logos/qademy-logo-reversed.svg` | On `bg-inverse` / `gray-900` and photos with a dark overlay (footer, video player) |
| `logos/qademy-mark.svg` | App icon, favicon, avatars, small spaces |
| `logos/qademy-wordmark.svg` | Rare: when the mark already appears nearby |

**Rules**
- Header height: lockup **32px tall** on desktop, 28px on mobile. Minimum lockup height 20px; minimum mark size 16px.
- Clear space around the logo: at least **half the mark's height** on every side.
- Don't recolor, stretch, rotate, add effects, or set the wordmark in live text as a substitute.
- On teal backgrounds use the reversed lockup; the tile keeps its teal-600 fill and stays visible thanks to its amber tail and white ring.

---

## 3. Color

Qademy is **neutral-first**: about 90% of any screen is white and gray, so teal and amber carry meaning when they appear.

| Role | Token | Hex | Where |
| --- | --- | --- | --- |
| Brand / primary | `teal-600` | `#0D6B63` | Primary buttons, links, logo tile, active tab underline |
| Primary hover | `teal-700` | `#0A5852` | Hover and pressed |
| Accent | `amber-400` | `#F5B331` | Logo tail, highlight shapes, promo ribbons: **never text on white** |
| Rating stars | `amber-500` | `#C77F00` | Stars only |
| Text | `gray-900` | `#16191D` | Headings and body |
| Secondary text | `gray-600` | `#5B616B` | Instructor names, meta, helper text |
| Borders | `gray-200` / `gray-400` | `#E1E4E8` / `#8A919B` | Card borders / form controls |
| Page | `white`, `gray-50` | `#FFFFFF`, `#F7F8F9` | Page and alternating sections |
| Dark band | `gray-900` | `#16191D` | Footer, dark hero, player chrome |

Status colors (`success-600`, `warning-700`, `danger-600`, `info-600`, each with a `-50` tint) are for system feedback only, never decoration.

**Use semantic tokens in product code** (`primary`, `text`, `text-secondary`, `border`, `bg-subtle`...) so a future dark theme or rebrand changes one file.

**Accessibility (checked):** every text pairing in `tokens.json` usage notes meets **WCAG AA 4.5:1**; icons and control borders meet **3:1**. White on `teal-600` is 6.4:1; `gray-600` on white is 6.2:1. Teal-500 and amber-400 are non-text colors.

---

## 4. Typography

Two families, both open source (SIL OFL) and self-hosted from `fonts/` (variable, Latin + ₹ € subset):

- **Plus Jakarta Sans** (`--font-display`): headings, course titles, the wordmark. Geometric, friendly, confident at heavy weights.
- **Inter** (`--font-sans`): everything else: body, UI, forms, numbers. Built for screens and very readable at 12–16px.

| Style | Size / line | Weight | Use |
| --- | --- | --- | --- |
| `display-xl` | 56 / 64 | 800 | Home hero only |
| `display` | 44 / 52 | 800 | Landing heroes |
| `h1` | 36 / 44 | 700 | Page title (course title) |
| `h2` | 28 / 36 | 700 | Section titles |
| `h3` | 22 / 30 | 700 | Sub-sections, modals |
| `h4` | 18 / 26 | 700 | Card groups, sidebars |
| `card-title` | 16 / 22 | 700 | Course card title (2-line clamp) |
| `body-lg` | 18 / 28 | 400 | Lead paragraph, course subtitle |
| `body` | 16 / 24 | 400 | Default |
| `body-sm` | 14 / 20 | 400 | Meta, tables |
| `label` | 14 / 20 | 600 | Form labels, tabs, nav |
| `button` | 15 / 20 | 700 | Buttons |
| `price` | 20 / 24 | 700 | Prices |
| `caption` | 12 / 16 | 500 | Rating counts, timestamps |
| `overline` | 12 / 16 | 700, +0.08em, uppercase | Eyebrows (max 3 words) |

Headings use negative tracking (−0.01 to −0.02em) at 28px and up. Below 768px, step the top three styles down one size (`display-xl` 36, `display` 32, `h1` 28). Body text never goes below 14px; paragraphs stay under ~72 characters wide.

---

## 5. Layout and spacing

- **4px grid.** Spacing tokens `space-1`…`space-24` (4 → 96px). In Tailwind these are the default steps (`p-4` = `space-4` = 16px).
- Content max width **1280px** (`container-max`), gutters 24px desktop / 16px mobile.
- Course grids: cards **280px** wide with **24px** gaps; 4–5 per row on desktop, horizontal scroll carousels on mobile.
- Section rhythm: 48px between page sections, 32px between a heading and its content.
- Header 72px tall, white with a `border` bottom hairline; gains `shadow-sm` once the page scrolls.
- Radii: `radius-sm` 4 (badges), `radius-md` 8 (buttons, inputs, thumbnails), `radius-lg` 12 (cards, modals), `radius-full` (avatars, pills).
- Elevation is rare: cards are flat with a border; `shadow-md` only on hover/dropdowns, `shadow-lg` on modals.

---

## 6. Components (patterns)

The reference styles live in `components.css` (`.q-btn`, `.q-badge`, `.q-rating`, `.q-card`, `.q-input`, `.q-progress`).

- **Buttons**: *Primary* teal fill for the one main action per view (Enroll now, Add to cart). *Secondary*: white with a 1px gray-900 border (Wishlist, Preview course). *Ghost*: teal text for tertiary actions. Height 44px (36 small, 52 large), `radius-md`, bold 15px.
- **Course card**: 16:9 thumbnail (`radius-md`, 1px border) → title (`card-title`, 2 lines) → instructor (`body-sm`, secondary) → rating row → price row (current bold, list price struck through) → optional badge. The whole card is one link; hover lifts the thumbnail with `shadow-md` and underlines the title.
- **Rating**: amber-600 bold number, five amber-500 stars (half stars allowed), gray count in parentheses.
- **Badges**: *Bestseller* (amber-100 / amber-900), *New* (teal-50 / teal-800), *Neutral* (gray-100 / gray-700). One badge per card.
- **Inputs**: 44px tall, 1px `border-strong`, `radius-md`, 2px teal focus ring; label above, hint or error below. Errors use danger-600 text and border, plus a message; never color alone.
- **Progress**: 6px teal-100 track with teal-500 fill, plus a "45% complete" label.

---

## 7. Imagery and iconography

- **Course thumbnails**: real people working or bright, flat illustrations of the subject. Avoid stock-photo handshakes and text-heavy thumbnails. Always 16:9, at least 480×270.
- **Illustration** uses the brand palette (teal tints, amber accents, gray-900 lines) with flat shapes and no gradients.
- **Icons**: [Lucide](https://lucide.dev) outline icons, 1.75px stroke, 16/20/24px, `currentColor`. Filled icons only for stars and active states.
- **Certificates**: white, teal-600 logo tile, gray-900 type, amber-400 seal accent.

---

## 8. Motion

Quick and quiet: 150ms ease for color/hover, 200ms ease-out for menus and popovers, 250ms for modals. No bouncing, no parallax. Respect `prefers-reduced-motion`.

---

## 9. Using the brand in the website

Package: `packages/brand` (`@qademy/brand`). `tokens.json` is the single source of truth; the CSS is generated from it.

```
tokens.json        all design tokens (edit this)
fonts.css          @font-face for the two self-hosted fonts
tokens.css         CSS variables (--primary, --teal-600, --space-4 ...) + .type-<style> classes
tailwind.css       Tailwind v4 @theme: bg-primary, text-text-secondary, text-h1, font-display, shadow-md ...
components.css     reference component styles (.q-btn, .q-card ...)
logos/  fonts/     SVG logos; variable woff2 fonts + OFL licenses
fonts/pdf/         Noto fonts for invoices, statements and certificates in every course language (OFL)
scripts/           build-css.mjs (tokens → CSS), build_assets.py (fonts + logo outlines), build_pdf_cjk_font.py (Chinese and Japanese for PDFs)
```

In `apps/web/src/app/globals.css`:

```css
@import 'tailwindcss';
@import '@qademy/brand/fonts.css';
@import '@qademy/brand/tokens.css';
@import '@qademy/brand/tailwind.css';
```

Then e.g. `<h1 className="font-display text-h1">`, `<button className="bg-primary hover:bg-primary-hover text-on-primary rounded-md">`. The default Tailwind palette is switched off, so only brand colors are available.

After editing `tokens.json`, run `npm run build -w @qademy/brand` and commit the regenerated CSS.
