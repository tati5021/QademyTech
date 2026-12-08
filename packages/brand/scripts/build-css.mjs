// Generates the brand CSS from tokens.json. Run: npm run build -w @qademy/brand
//   fonts.css     @font-face rules for the self-hosted brand fonts
//   tokens.css    CSS custom properties (--teal-600, --primary, --space-4 ...) + .type-<style> classes
//   tailwind.css  Tailwind v4 @theme: bg-primary, text-h1, font-display, rounded-lg, shadow-md ...
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tokens = JSON.parse(readFileSync(join(root, 'tokens.json'), 'utf8'));
const header = '/* Qademy brand: GENERATED from tokens.json by scripts/build-css.mjs. Do not edit by hand. */\n';

// ---- resolve color aliases like "{gray-900}" to their hex values
const theme = tokens.color.themes[0].id;
const rawColor = Object.fromEntries(
  tokens.color.tokens.map((t) => [t.name, typeof t.value === 'string' ? t.value : t.value[theme]]),
);
const resolve = (v, depth = 0) => {
  const m = /^\{(.+)\}$/.exec(v);
  if (!m) return v;
  if (depth > 16 || !(m[1] in rawColor)) throw new Error(`Bad color alias ${v}`);
  return resolve(rawColor[m[1]], depth + 1);
};
const colors = Object.entries(rawColor).map(([name, v]) => [name, resolve(v)]);
const isAlias = (name) => /^\{/.test(rawColor[name]);

const styles = tokens.type.groups.flatMap((g) => g.styles.map((s) => ({ family: g.family, ...s })));
const px = (v) => (typeof v === 'number' ? `${v}px` : v);

// ---- fonts.css
const fontsCss =
  header +
  tokens.type.fonts
    .map(
      (f) => `@font-face {
  font-family: '${f.family}';
  src: url('./${f.file}') format('woff2');
  font-weight: ${f.weight};
  font-style: ${f.style ?? 'normal'};
  font-display: swap;
}`,
    )
    .join('\n\n') +
  '\n';

// ---- tokens.css
const lines = [];
lines.push(':root {');
for (const [name, value] of colors) lines.push(`  --${name}: ${isAlias(name) ? `var(--${rawColor[name].slice(1, -1)})` : value};`);
for (const [k, stack] of Object.entries(tokens.type.families)) lines.push(`  --font-${k}: ${stack};`);
for (const fam of ['spacing', 'radius', 'shadow', 'layout'])
  for (const t of tokens[fam]?.tokens ?? []) lines.push(`  --${t.name}: ${px(t.value)};`);
lines.push('}', '');
for (const s of styles) {
  lines.push(`.type-${s.name} {`);
  lines.push(`  font-family: var(--font-${s.family});`);
  lines.push(`  font-size: ${px(s.fontSize)};`);
  lines.push(`  line-height: ${px(s.lineHeight)};`);
  lines.push(`  font-weight: ${s.fontWeight};`);
  if (s.letterSpacing) lines.push(`  letter-spacing: ${s.letterSpacing};`);
  if (s.name === 'overline') lines.push('  text-transform: uppercase;');
  lines.push('}');
}
const tokensCss = header + lines.join('\n') + '\n';

// ---- tailwind.css (Tailwind v4). Spacing needs no mapping: Tailwind's 4px step already
// matches the space-N scale (p-4 = space-4 = 16px).
const tw = [];
tw.push('@theme {');
tw.push('  /* Only brand colors: the default Tailwind palette is switched off. */');
tw.push('  --color-*: initial;');
tw.push('  --color-black: #000000;');
for (const [name, value] of colors) tw.push(`  --color-${name}: ${value};`);
tw.push('');
for (const [k, stack] of Object.entries(tokens.type.families)) tw.push(`  --font-${k}: ${stack};`);
tw.push('');
for (const s of styles) {
  tw.push(`  --text-${s.name}: ${px(s.fontSize)};`);
  tw.push(`  --text-${s.name}--line-height: ${px(s.lineHeight)};`);
  tw.push(`  --text-${s.name}--font-weight: ${s.fontWeight};`);
  if (s.letterSpacing) tw.push(`  --text-${s.name}--letter-spacing: ${s.letterSpacing};`);
}
tw.push('');
for (const t of tokens.radius.tokens) if (t.name !== 'radius-full') tw.push(`  --${t.name}: ${px(t.value)};`);
for (const t of tokens.shadow.tokens) tw.push(`  --${t.name}: ${t.value};`);
const layout = Object.fromEntries(tokens.layout.tokens.map((t) => [t.name, px(t.value)]));
tw.push(`  --container-page: ${layout['container-max']};`);
tw.push('}');
const tailwindCss = header + tw.join('\n') + '\n';

writeFileSync(join(root, 'fonts.css'), fontsCss);
writeFileSync(join(root, 'tokens.css'), tokensCss);
writeFileSync(join(root, 'tailwind.css'), tailwindCss);
console.log(`brand css: ${colors.length} colors, ${styles.length} type styles`);
